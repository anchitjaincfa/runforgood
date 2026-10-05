import "server-only";
import type { z } from "zod";
import { OPERATIONS, type OperationMap, type OperationName } from "@/contract/operations";
import type { Ctx, Repo } from "@/contract/repo";
import { fail, ok, type ApiResult } from "@/contract/result";
import type { AnalyticsEventName } from "@/contract/analytics";
import type { Runtime } from "@/contract/env";
import { getRuntime } from "@/lib/env";
import { buildDataset } from "@/fixtures";
import { getCtx } from "@/lib/server/ctx";
import { track } from "@/lib/server/analytics";
import { fixtureLimiter, type Limiter } from "@/lib/server/limiter";
import { rateLimited } from "@/lib/server/errors";
import { FixtureRepo } from "./fixture-repo";
import { COMMAND_SCHEMAS } from "./schemas";

export { COMMAND_SCHEMAS } from "./schemas";
export { confirmTokenFor, alertTokenFor } from "./tokens";

/** Fixture adapter unless runtime.adapter === "supabase" (supabase repo arrives in a later wave; until then ALWAYS fixture). */
export function getRepo(): Repo {
  return FixtureRepo;
}

const TIGHT_OPS: ReadonlySet<OperationName> = new Set<OperationName>(["createInquiry", "reportListing", "createAlert"]);
const WINDOW_SECONDS = 600;
const AGGREGATE_CAPACITY = 60;

export type CallDeps = { repo: Repo; limiter: Limiter; runtime: Runtime };

let slugById: Map<string, string> | undefined;
const slugOf = (id: unknown): string => {
  slugById ??= new Map(buildDataset().listings.map((l) => [l.id, l.slug]));
  const s = typeof id === "string" ? slugById.get(id) ?? id : "unknown";
  return s.slice(0, 120);
};

/** Builds the (non-PII) analytics props for OPERATIONS[op].event. Returns undefined => skip. Never includes email/token/message/url. */
function eventProps(event: AnalyticsEventName, input: Record<string, unknown>, data: unknown): Record<string, unknown> {
  const d = (data ?? {}) as Record<string, unknown>;
  switch (event) {
    case "board_viewed": return { ...(input.view ? { view: input.view } : {}), ...(d.items ? { results: (d.items as unknown[]).length } : {}) };
    case "listing_viewed": return { listingSlug: slugOf(input.slug) };
    case "race_viewed": return { raceSlug: String(input.seriesSlug ?? "").slice(0, 80) };
    case "charity_viewed": return { charitySlug: String(input.slug ?? "").slice(0, 80) };
    case "compare_used": return { count: Array.isArray(input.ids) ? input.ids.length : 0 };
    case "finder_completed": return { results: Array.isArray(data) ? data.length : 0 };
    case "planner_used": return { weeks: Number(input.weeksAvailable ?? 0) };
    case "cost_calculated": return input.listingId ? { listingSlug: slugOf(input.listingId) } : {};
    case "listing_saved": case "outbound_clicked": case "inquiry_submitted": return { listingSlug: slugOf(input.listingId) };
    case "alert_requested": return { frequency: input.frequency };
    case "outcome_reported": return { outcome: input.outcome };
    case "signal_posted": return { signal: input.signal };
    case "report_submitted": return { reason: input.reason };
    case "listing_confirmed": return { status: input.status };
    case "preview_mutation_simulated": return { operation: String(input.__op ?? "") };
    default: return {};
  }
}

function fieldErrorsOf(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/** The pipeline with injectable dependencies (used by call() and by tests). */
export async function callWith<K extends OperationName>(deps: CallDeps, ctx: Ctx, op: K, input: unknown): Promise<ApiResult<OperationMap[K]["output"]>> {
  type Out = OperationMap[K]["output"];
  const meta = OPERATIONS[op];
  if (!meta) return fail("NOT_FOUND", "Unknown operation");

  // 1) authorisation
  if (!meta.roles.includes(ctx.role)) {
    return ctx.role === "anon" ? fail("UNAUTHENTICATED", "Sign in to continue") : fail("FORBIDDEN", "You do not have access to this action");
  }
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;

  // honeypot: bots fill the hidden `hp` field; answer as if it worked, do nothing
  if (typeof raw.hp === "string" && raw.hp.length > 0) {
    return ok({ id: "hp-ignored", confirmationSent: true } as unknown as Out, { simulated: true });
  }

  // 2) validation
  let parsed: unknown = raw;
  const schema = COMMAND_SCHEMAS[op];
  if (schema) {
    const r = schema.safeParse(input ?? {});
    if (!r.success) return fail("VALIDATION", "Some fields need attention", { fieldErrors: fieldErrorsOf(r.error) });
    parsed = r.data;
  }

  // 3) rate limit (writes only; service callers are exempt)
  if (meta.kind === "write" && ctx.role !== "service") {
    const tight = TIGHT_OPS.has(op);
    // Per-client bucket (server-derived key; rotating the client-controlled rf_sid cannot reset it) ...
    const rl = await deps.limiter.consume(ctx.clientKey ?? ctx.sessionId, op, tight ? 5 : 20, WINDOW_SECONDS);
    if (!rl.allowed) return rateLimited(rl.retryAfterSeconds);
    // ... plus an aggregate bucket across all write ops for the same client.
    if (ctx.clientKey) {
      const agg = await deps.limiter.consume(ctx.clientKey, "write:aggregate", AGGREGATE_CAPACITY, WINDOW_SECONDS);
      if (!agg.allowed) return rateLimited(agg.retryAfterSeconds);
    }
  }

  // 4) dispatch
  let result: ApiResult<Out>;
  try {
    const fn = deps.repo[op] as unknown as (c: Ctx, i: unknown) => Promise<ApiResult<Out>>;
    result = await fn.call(deps.repo, ctx, parsed);
  } catch {
    return fail("INTERNAL", "Something went wrong");
  }
  if (!result.ok) return result;

  // 5) preview: writes are simulated unless the runtime can persist
  let out = result;
  if (meta.kind === "write" && !deps.runtime.writeCapable) {
    out = ok(result.data, { requestId: result.meta?.requestId, nextCursor: result.meta?.nextCursor, simulated: true });
    await track(ctx, "preview_mutation_simulated", { operation: op });
  }

  // 6) analytics
  if (meta.event) await track(ctx, meta.event, eventProps(meta.event as AnalyticsEventName, parsed as Record<string, unknown>, result.data));
  return out;
}

/** THE single entry for pages / server actions / API routes. */
export async function call<K extends OperationName>(op: K, input: unknown): Promise<ApiResult<OperationMap[K]["output"]>> {
  const ctx = await getCtx();
  return callWith({ repo: getRepo(), limiter: fixtureLimiter, runtime: getRuntime() }, ctx, op, input);
}
