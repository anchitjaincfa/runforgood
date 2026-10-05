import "server-only";
import { ANALYTICS_EVENTS, type AnalyticsEventName } from "@/contract/analytics";
import type { Ctx } from "@/contract/repo";

const counts = new Map<string, number>();

/** Validates against the strict allowlist; unknown event or bad props are dropped. Never throws. Never receives PII (props are validated strict). */
export async function track(ctx: Ctx, name: AnalyticsEventName | string, props: unknown): Promise<void> {
  try {
    void ctx; // fixture mode: session id is deliberately NOT stored with counters
    const schema = (ANALYTICS_EVENTS as Record<string, { safeParse: (v: unknown) => { success: boolean } }>)[name];
    if (!schema || !Object.prototype.hasOwnProperty.call(ANALYTICS_EVENTS, name)) return;
    if (!schema.safeParse(props ?? {}).success) return;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  } catch {
    /* never throw */
  }
}

/** In-memory counters (per server instance) for admin KPI reads. */
export function analyticsCounts(): Record<string, number> {
  return Object.fromEntries(counts);
}
export function resetAnalytics(): void { counts.clear(); }
