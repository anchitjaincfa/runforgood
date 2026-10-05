import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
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
});
