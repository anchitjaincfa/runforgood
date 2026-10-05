# Server API (W3 implements; W5–W11 consume) — FROZEN
Files under `src/lib/repos/**` and `src/lib/server/**`. All start with `import "server-only"`.
```ts
// src/lib/server/ctx.ts
export async function getCtx(): Promise<Ctx>; // reads cookies(): rf_sid (anonymous session id; creates one in memory if absent, route handlers/actions set it), rf_demo_role (anon|runner|charity_owner|charity_member|moderator|admin; default anon; honoured ONLY when runtime.mode==="demo"). charityIds = ["ch-01"] for charity roles. now = FIXTURE_NOW in fixture adapter, new Date().toISOString() in supabase adapter. mode from getRuntime().
export function demoRoles(): Role[];
// src/lib/repos/index.ts
export function getRepo(): Repo; // fixture adapter unless runtime.adapter==="supabase" (supabase repo arrives in a later wave; until then ALWAYS fixture)
export async function call<K extends OperationName>(op: K, input: unknown): Promise<ApiResult<OperationMap[K]["output"]>>; // THE single entry for pages/actions/API: 1) auth check against OPERATIONS[op].roles (UNAUTHENTICATED if anon but needs login, FORBIDDEN otherwise) 2) zod-validate input with the matching command schema when one exists (VALIDATION + fieldErrors) 3) rate limit writes via limiter 4) dispatch to repo 5) if op.kind==="write" && !runtime.writeCapable => run the overlay path (below) and return ok(data,{simulated:true}) 6) record analytics event if OPERATIONS[op].event
export const COMMAND_SCHEMAS: Partial<Record<OperationName, z.ZodTypeAny>>; // op -> zod schema (maps commands.ts; ops with Void input have none)
// src/lib/server/limiter.ts
export interface Limiter { consume(key: string, action: string, capacity: number, refillSeconds: number, cost?: number): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }>; }
export const fixtureLimiter: Limiter; // in-memory per instance (preview only)
// src/lib/server/overlay.ts — bounded ephemeral state for preview journeys
export type Overlay = { v: 1; exp: number; saved: string[]; presets: {id:string;name:string;query:Record<string,unknown>}[]; confirmations: Record<string,{status:string;at:string}>; listingPatches: Record<string, Partial<{applicationStatus:string;inventoryLevel:string;lastConfirmedAt:string;deadlineAt:string}>>; reports: {id:string;listingId:string;reason:string;at:string}[]; inquiries: {id:string;listingId:string;at:string}[]; claims: {id:string;name:string;at:string}[]; adminDecisions: Record<string,string>; alerts: {id:string;confirmed:boolean}[]; signals: {listingId:string;signal:string}[]; outcomes: {listingId:string;outcome:string}[] };
export async function readOverlay(): Promise<Overlay>; // HMAC-SHA256 signed cookie `rf_preview` (secret env RFG_PREVIEW_SECRET, fallback a fixed demo string), TTL 30min, <=3.5KB after serialisation (evict oldest), tamper => empty overlay
export async function writeOverlay(o: Overlay): Promise<void>; // only in route handlers/server actions; no-op swallow if cookies() is read-only (render phase)
export function applyOverlay(ds: FixtureDataset, o: Overlay): FixtureDataset; // pure: patches listings (status/lastConfirmed/deadline) so confirm -> badge changes
// src/lib/server/safe-fetch.ts — the ONLY server-side outbound fetch
export async function safeFetch(url: string, opts?: { allowDomains?: string[] }): Promise<{ ok: true; status: number; contentType: string; text: string; finalUrl: string } | { ok: false; reason: "not_https"|"bad_port"|"blocked_ip"|"not_allowed_domain"|"redirect_limit"|"timeout"|"too_large"|"bad_content_type"|"dns"|"robots"|"preview_mode" }>; // HTTPS only, :443 only, DNS resolve + reject loopback/private/link-local/CGNAT/metadata (IPv4+IPv6) and re-check every redirect (max 3), 10s timeout, 1MB cap, content-type text/html|text/plain|application/json, no cookies, UA "RunForGoodBot/1.0", respects robots.txt; in preview/demo mode returns {ok:false, reason:"preview_mode"} unless the url host ends with ".example" in which case it returns a canned fixture page
export function isBlockedIp(ip: string): boolean; // exported for tests
// src/lib/server/analytics.ts
export async function track(ctx: Ctx, name: AnalyticsEventName, props: unknown): Promise<void>; // validates against ANALYTICS_EVENTS strict; unknown => dropped (never throws); fixture mode keeps counts in memory
```
`call()` is the ONLY thing pages, server actions and `/api/v1/op/[name]` use. `FixtureRepo` implements every `OperationName` (compile-enforced by the `Repo` type) using the engine over `applyOverlay(buildDataset(), overlay)`; reads reflect overlay; writes in preview return the data AND persist into overlay for the listed journeys (confirm, claim, save/preset, report, inquiry, alert, admin decisions, signals, outcomes) — everything else is simulated-only.
