// Migration linter (integrator-owned). Enforces docs/AUTHZ.md hard rules on SQL files. Tripwire-tested in tests/contract/migration-lint.test.ts.
import fs from "node:fs";
import path from "node:path";

const strip = (sql) => sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
const norm = (s) => s.replace(/"/g, "").toLowerCase();

export function lintSql(files) {
  const errors = [];
  const stats = { tables: 0, views: 0, definerFns: 0 };
  const all = files.map((f) => ({ name: f.name, sql: norm(strip(f.sql)) }));
  const joined = all.map((f) => f.sql).join("\n;\n");

  // tables in our schemas need RLS enabled
  // schema-wide loops: `for r in select ... where nspname = 'runforgood_x' ... execute format('alter table runforgood_x.%I enable row level security'` cover every table in that schema
  const loopSchemas = new Set();
  for (const m of joined.matchAll(/nspname\s*=\s*'(runforgood_\w+)'[\s\S]{0,600}?alter\s+table\s+\1\.%i\s+enable\s+row\s+level\s+security/g)) loopSchemas.add(m[1]);
  const tableRe = /create\s+table\s+(?:if\s+not\s+exists\s+)?(runforgood_\w+\.\w+)/g;
  for (const m of joined.matchAll(tableRe)) {
    stats.tables++;
    const t = m[1];
    const esc = t.replace(".", "\\.");
    if (!loopSchemas.has(t.split(".")[0]) && !new RegExp(`alter\\s+table\\s+(?:only\\s+)?${esc}\\s+enable\\s+row\\s+level\\s+security`).test(joined)) errors.push(`RLS not enabled on ${t}`);
  }
  // views in runforgood_api must be security_invoker
  const viewRe = /create\s+(?:or\s+replace\s+)?view\s+(runforgood_\w+\.\w+)\s*(with\s*\(([^)]*)\))?/g;
  for (const m of joined.matchAll(viewRe)) {
    stats.views++;
    if (!/security_invoker\s*=\s*(true|on)/.test(m[3] ?? "")) errors.push(`view ${m[1]} is not security_invoker=true`);
  }
  // SECURITY DEFINER functions need a fixed search_path
  const fnRe = /create\s+(?:or\s+replace\s+)?function\s+(runforgood_\w+\.\w+)\s*\(([\s\S]*?)\$\w*\$/g;
  for (const m of joined.matchAll(fnRe)) {
    const header = m[0];
    if (/security\s+definer/.test(header)) {
      stats.definerFns++;
      if (!/set\s+search_path\s*(=|to)/.test(header)) errors.push(`SECURITY DEFINER ${m[1]} lacks SET search_path`);
    }
  }
  // grants on the private schema: anon may only SELECT allowlisted catalog tables; authenticated may never get ALL/TRUNCATE/schema-wide table grants; nobody via PUBLIC
  const ANON_SELECT_OK = new Set(["race_series", "race_edition", "race_event", "charity", "charity_program", "listing", "listing_evidence"]);
  for (const st of joined.split(";")) {
    const m = st.match(/^\s*grant\s+([\s\S]*?)\s+on\s+([\s\S]*?)\s+to\s+([\s\S]+)$/);
    if (!m) continue;
    const [, privs, obj, roles] = m;
    if (!/runforgood_private/.test(obj)) continue;
    if (/^\s*(function|sequence)\b/.test(obj) || /^\s*schema\b/.test(obj)) { if (/\bpublic\b/.test(roles)) errors.push(`grant on runforgood_private to public: ${obj.trim()}`); continue; }
    const rl = roles.split(",").map((r) => r.trim());
    const names = [...obj.matchAll(/runforgood_private\.(\w+)/g)].map((x) => x[1]);
    const allTables = /all\s+tables\s+in\s+schema/.test(obj);
    if (rl.includes("public")) errors.push(`grant on runforgood_private to public: ${obj.trim()}`);
    if (rl.includes("anon")) {
      const selectOnly = /^\s*select\b/.test(privs) && !/\b(insert|update|delete|truncate|references|trigger|all)\b/.test(privs.replace(/\([^)]*\)/g, ""));
      if (allTables || !selectOnly || names.length === 0 || names.some((n) => !ANON_SELECT_OK.has(n))) errors.push(`grant on runforgood_private to anon: ${privs.trim()} on ${obj.trim()}`);
    }
    if (rl.includes("authenticated")) {
      const bare = privs.replace(/\([^)]*\)/g, "");
      if (allTables || /\b(all|truncate|references|trigger)\b/.test(bare)) errors.push(`grant on runforgood_private to authenticated: ${privs.trim()} on ${obj.trim()}`);
    }
  }
  // audit_log must not be update/delete-able
  for (const m of joined.matchAll(/grant\s+([^;]*?)\s+on\s+(?:table\s+)?runforgood_private\.audit_log\s+to\s+([^;]+);/g)) {
    if (/\b(update|delete|all)\b/.test(m[1])) errors.push(`audit_log grant includes ${m[1].trim()} to ${m[2].trim()}`);
  }
  return { errors, stats };
}

export function lintDirs(dirs) {
  const files = [];
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) if (f.endsWith(".sql")) files.push({ name: path.join(d, f), sql: fs.readFileSync(path.join(d, f), "utf8") });
  }
  return { files, ...lintSql(files) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ["supabase/proposals", "supabase/migrations"];
  const { files, errors, stats } = lintDirs(dirs);
  if (files.length === 0) { console.log("migration-lint: no SQL files yet (ok)"); process.exit(0); }
  // tripwire: a linter that matched nothing proves nothing
  if (stats.tables === 0) { console.error("migration-lint TRIPWIRE: SQL present but zero tables matched"); process.exit(1); }
  console.log(`migration-lint: ${files.length} files, ${stats.tables} tables, ${stats.views} views, ${stats.definerFns} definer fns`);
  if (errors.length) { for (const e of errors) console.error("  ✗ " + e); process.exit(1); }
  console.log("migration-lint: ok");
}
