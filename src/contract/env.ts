// Environment identity guard. Pure function so it is unit-testable. FAIL CLOSED: any disagreement => fixture adapter, no writes.
export type RuntimeEnv = {
  VERCEL_ENV?: string; VERCEL_GIT_COMMIT_SHA?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string; SUPABASE_PROJECT_REF?: string; SUPABASE_SERVICE_ROLE_KEY?: string; SUPABASE_ANON_KEY?: string;
  RFG_EXPECTED_SUPABASE_REF?: string; RFG_ENABLE_LIVE_WRITES?: string; RFG_LIVE_MODE?: string;
  RESEND_API_KEY?: string; CRON_SECRET?: string; LLM_API_KEY?: string;
};
export type Runtime = {
  adapter: "fixture" | "supabase";
  writeCapable: boolean; // persistent writes allowed
  mode: "demo" | "live"; // demo banner + noindex + demo data. live requires guardrail pass AND flag
  mail: "sink" | "resend";
  cronEnabled: boolean;
  llm: boolean;
  reasons: string[]; // why we fell closed (for /api/v1/health + admin)
};
/** Flip to true ONLY when a real SupabaseRepo exists. Until then the runtime never selects supabase/live. */
export const SUPABASE_REPO_IMPLEMENTED = false;
export function resolveRuntime(env: RuntimeEnv): Runtime {
  const reasons: string[] = [];
  const isProd = env.VERCEL_ENV === "production";
  const hasSupabase = !!env.NEXT_PUBLIC_SUPABASE_URL && !!env.SUPABASE_SERVICE_ROLE_KEY;
  const refMatches = !!env.SUPABASE_PROJECT_REF && env.SUPABASE_PROJECT_REF === env.RFG_EXPECTED_SUPABASE_REF && !!env.NEXT_PUBLIC_SUPABASE_URL?.includes(env.SUPABASE_PROJECT_REF);
  if (!isProd) reasons.push("not-production");
  if (!hasSupabase) reasons.push("supabase-credentials-missing");
  if (hasSupabase && !refMatches) reasons.push("supabase-ref-mismatch");
  if (env.RFG_ENABLE_LIVE_WRITES !== "1") reasons.push("live-writes-flag-off");
  if (!SUPABASE_REPO_IMPLEMENTED) reasons.push("supabase-repo-not-implemented");
  const writeCapable = reasons.length === 0;
  // Reads may use Supabase in any env where credentials+ref match (production reads seeded demo data); previews stay on fixtures.
  const adapter: "fixture" | "supabase" = SUPABASE_REPO_IMPLEMENTED && isProd && hasSupabase && refMatches ? "supabase" : "fixture";
  return {
    adapter, writeCapable,
    mode: env.RFG_LIVE_MODE === "1" && writeCapable ? "live" : "demo",
    mail: env.RESEND_API_KEY && writeCapable ? "resend" : "sink",
    cronEnabled: isProd && !!env.CRON_SECRET,
    llm: !!env.LLM_API_KEY, reasons,
  };
}
