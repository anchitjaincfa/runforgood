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
  // no grants on private schema to anon/authenticated/public
  for (const m of joined.matchAll(/grant\s+[^;]*?runforgood_private[^;]*?\s+to\s+([^;]+);/g)) {
    if (/\b(anon|authenticated|public)\b/.test(m[1])) errors.push(`grant on runforgood_private to ${m[1].trim()}`);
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
