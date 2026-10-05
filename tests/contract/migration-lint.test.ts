import { describe, expect, it } from "vitest";
import { lintSql } from "../../scripts/lint-migrations.mjs";

const good = `
create table runforgood_private.thing (id uuid);
alter table runforgood_private.thing enable row level security;
create view runforgood_api.v_x with (security_invoker = true) as select 1;
create function runforgood_api.f() returns int language sql security definer set search_path = '' as $$ select 1 $$;
grant select on runforgood_private.thing to service_role;
grant insert on runforgood_private.audit_log to service_role;
`;
const run = (sql: string) => lintSql([{ name: "t.sql", sql }]) as { errors: string[]; stats: { tables: number; views: number; definerFns: number } };

describe("migration linter (baseline passes, then each mutation fails with the exact diagnostic)", () => {
  it("baseline is clean and actually matched things", () => { const r = run(good); expect(r.errors).toEqual([]); expect(r.stats.tables).toBe(1); expect(r.stats.views).toBe(1); expect(r.stats.definerFns).toBe(1); });
  it("flags missing RLS", () => { expect(run(good.replace("alter table runforgood_private.thing enable row level security;", "")).errors.join()).toMatch(/RLS not enabled on runforgood_private.thing/); });
  it("flags non-invoker view", () => { expect(run(good.replace("with (security_invoker = true) ", "")).errors.join()).toMatch(/not security_invoker/); });
  it("flags definer without search_path", () => { expect(run(good.replace(" set search_path = ''", "")).errors.join()).toMatch(/lacks SET search_path/); });
  it("flags anon grant on private", () => { expect(run(good + "\ngrant select on runforgood_private.thing to anon;").errors.join()).toMatch(/grant on runforgood_private to anon/); });
  it("flags audit_log update grant", () => { expect(run(good + "\ngrant update on runforgood_private.audit_log to service_role;").errors.join()).toMatch(/audit_log grant includes update/); });
  it("comments do not hide violations", () => { expect(run(good.replace("alter table runforgood_private.thing enable row level security;", "-- alter table runforgood_private.thing enable row level security;")).errors.length).toBe(1); });
  const loop = (schema: string, target: string) => `
create table runforgood_private.thing (id uuid);
do $$ declare r record; begin
  for r in select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = '${schema}' loop
    execute pg_catalog.format('alter table ${target}.%I enable row level security', r.relname);
  end loop; end $$;`;
  it("schema-wide RLS loop covers its schema", () => { expect(run(loop("runforgood_private", "runforgood_private")).errors).toEqual([]); });
  it("a loop over a DIFFERENT schema does not cover the table (negative control)", () => { expect(run(loop("runforgood_api", "runforgood_api")).errors.join()).toMatch(/RLS not enabled on runforgood_private.thing/); });
  it("anon select on allowlisted catalog table (column-limited) is fine", () => { expect(run(good + "\ngrant select (id, slug) on runforgood_private.listing to anon;\ngrant usage on schema runforgood_private to anon, authenticated;").errors).toEqual([]); });
  it("anon insert on a catalog table fails", () => { expect(run(good + "\ngrant insert on runforgood_private.listing to anon;").errors.join()).toMatch(/grant on runforgood_private to anon/); });
  it("anon select on a NON-catalog table fails", () => { expect(run(good + "\ngrant select on runforgood_private.inquiry to anon;").errors.join()).toMatch(/grant on runforgood_private to anon/); });
  it("authenticated ALL / schema-wide table grants fail", () => {
    expect(run(good + "\ngrant all on runforgood_private.listing to authenticated;").errors.join()).toMatch(/to authenticated/);
    expect(run(good + "\ngrant select on all tables in schema runforgood_private to authenticated;").errors.join()).toMatch(/to authenticated/);
  });
  it("authenticated column-limited insert/update passes; public grants fail", () => {
    expect(run(good + "\ngrant update (mission) on runforgood_private.charity to authenticated;").errors).toEqual([]);
    expect(run(good + "\ngrant select on runforgood_private.listing to public;").errors.join()).toMatch(/to public/);
  });
});
