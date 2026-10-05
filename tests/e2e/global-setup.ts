// Fails the whole run early if the deployed commit is not the one we were asked to verify.
// EXPECT_SHA is passed by .github/workflows/e2e.yml (empty on manual dispatch => check skipped).
export default async function globalSetup(): Promise<void> {
  const base = (process.env.BASE_URL || "https://runforgood-app.vercel.app").replace(/\/$/, "");
  const expect = (process.env.EXPECT_SHA || "").trim();
  let last = "";
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(`${base}/api/v1/health`, { headers: { accept: "application/json" } });
      const body = (await res.json()) as { ok?: boolean; data?: { status?: string; commit?: string; mode?: string } };
      if (!res.ok || !body.ok) throw new Error(`health returned ${res.status}`);
      const commit = body.data?.commit ?? "";
      console.log(`[verify-deploy] ${base} status=${body.data?.status} mode=${body.data?.mode} commit=${commit || "(none)"} expect=${expect || "(any)"}`);
      if (!expect || !commit) return;
      const n = Math.min(expect.length, commit.length, 7);
      if (expect.slice(0, n) === commit.slice(0, n)) return;
      last = `deployed commit ${commit} does not match EXPECT_SHA ${expect}`;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 10_000)); // a fresh deploy may still be propagating
  }
  throw new Error(`[verify-deploy] ${last}`);
}
