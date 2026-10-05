#!/usr/bin/env node
// Usage: BASE_URL=https://... EXPECT_SHA=<sha> node scripts/verify-deploy.mjs
// Asserts /api/v1/health is ok and (when EXPECT_SHA is set) that the runtime commit matches its prefix. No dependencies.
const base = (process.env.BASE_URL || "https://runforgood-app.vercel.app").replace(/\/$/, "");
const expectSha = (process.env.EXPECT_SHA || "").trim();
const res = await fetch(`${base}/api/v1/health`, { headers: { accept: "application/json" } });
const body = await res.json();
if (!res.ok || !body.ok) { console.error(`health failed: HTTP ${res.status}`); process.exit(1); }
const commit = body.data?.commit ?? "";
console.log(`status=${body.data?.status} mode=${body.data?.mode} adapter=${body.data?.adapter} commit=${commit || "(none)"}`);
if (expectSha) {
  if (!commit) { console.error("runtime reports no commit; cannot verify EXPECT_SHA"); process.exit(1); }
  const n = Math.min(expectSha.length, commit.length, 7);
  if (expectSha.slice(0, n) !== commit.slice(0, n)) { console.error(`commit mismatch: deployed ${commit}, expected ${expectSha}`); process.exit(1); }
}
console.log("deploy verified");
