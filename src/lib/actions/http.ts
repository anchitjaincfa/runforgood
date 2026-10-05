import "server-only";
import { NextResponse } from "next/server";
import { OPERATIONS, type OperationName } from "@/contract/operations";
import type { Ctx } from "@/contract/repo";
import type { Runtime } from "@/contract/env";
import { HTTP_STATUS, fail, type ApiErr, type ApiResult } from "@/contract/result";
import { buildDataset } from "@/fixtures";
import { getRuntime } from "@/lib/env";
import { call, callWith, getRepo } from "@/lib/repos";
import { fixtureLimiter } from "@/lib/server/limiter";

/** Shared HTTP layer for every /api/v1 route handler. Data access goes ONLY through call()/callWith(). */
export const MAX_BODY_BYTES = 64 * 1024;
export const DEMO_NOTICE = "Demo data — not for production use";
/** ONLY for static documents such as /api/v1/openapi.json. */
export const CACHE_PUBLIC = "public, s-maxage=60, stale-while-revalidate=300";
/** Every /api/v1 op response (reads included) depends on the per-session preview overlay => never shared-cacheable. */
export const CACHE_NONE = "private, no-store";

/** Reads that carry no per-session data and are safe to cache at the CDN and expose with CORS. */
export const PUBLIC_READ_OPS: ReadonlySet<string> = new Set([
  "searchListings", "getListing", "getClosingSoon", "getCounters", "listRaces", "getRacePage", "listCharities", "getCharityPage",
  "getAfterLottery", "getGuide", "listGuides", "getHealth",
]);

export type RespondOpts = {
  write?: boolean;
  publicRead?: boolean;
  cache?: string;
  notice?: string;
  /** status used when the result is ok (e.g. 202 for events). */
  status?: number;
  /** status used when the result is an error (e.g. 413/415); defaults to HTTP_STATUS[code]. */
  errorStatus?: number;
  transform?: (data: unknown) => unknown;
  /** injected runtime (tests); defaults to getRuntime(). */
  runtime?: Runtime;
};

export function statusOf(r: ApiResult<unknown>): number {
  return r.ok ? 200 : (HTTP_STATUS[r.error.code] ?? 500);
}

/** Seconds to wait, parsed from the limiter message ("Try again in 42s."); defaults to 60. */
export function retryAfterSeconds(err: ApiErr["error"]): number {
  const m = /(\d+)\s*s\b/.exec(err.message);
  const n = m ? Number(m[1]) : 60;
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : 60;
}

export function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

/** Wrap an ApiResult into a NextResponse JSON envelope with the standard headers. */
export function respond(result: ApiResult<unknown>, opts: RespondOpts = {}): NextResponse {
  const requestId = result.ok ? (result.meta?.requestId ?? "") : result.error.requestId;
  const headers: Record<string, string> = { "x-content-type-options": "nosniff" };
  if (requestId) headers["x-request-id"] = requestId;
  const publicRead = !!opts.publicRead && !opts.write;
  headers["Cache-Control"] = result.ok ? (opts.cache ?? CACHE_NONE) : CACHE_NONE;
  if (publicRead) Object.assign(headers, corsHeaders());
  if (!result.ok && result.error.code === "RATE_LIMITED") headers["Retry-After"] = String(retryAfterSeconds(result.error));

  let body: unknown = result;
  let status = statusOf(result);
  if (result.ok) {
    if (opts.status) status = opts.status;
    const data = opts.transform ? opts.transform(result.data) : result.data;
    body = { ...result, data, meta: { ...(result.meta ?? {}), ...(opts.notice ? { notice: opts.notice } : {}) } };
  } else if (opts.errorStatus) {
    status = opts.errorStatus;
  }
  return NextResponse.json(body, { status, headers });
}

export function optionsResponse(publicRead: boolean, methods = "GET, OPTIONS"): NextResponse {
  const headers: Record<string, string> = { Allow: methods, "Cache-Control": CACHE_NONE };
  if (publicRead) Object.assign(headers, corsHeaders());
  return new NextResponse(null, { status: 204, headers });
}

export function isOperationName(name: string): name is OperationName {
  return Object.prototype.hasOwnProperty.call(OPERATIONS, name);
}

const isDemoRow = (x: unknown): boolean => !!x && typeof x === "object" && (x as { isDemo?: unknown }).isDemo === true;

/** Live mode: demo rows must never be served by the public listings API. Pure; returns the (possibly rewritten) result. */
export function stripDemoForLive(op: string, result: ApiResult<unknown>): ApiResult<unknown> {
  if (!result.ok) return result;
  const d = result.data as unknown;
  switch (op) {
    case "searchListings":
      if (d && typeof d === "object" && Array.isArray((d as { items?: unknown }).items)) {
        return { ...result, data: { ...(d as object), items: (d as { items: unknown[] }).items.filter((i) => !isDemoRow(i)) } };
      }
      return result;
    case "getClosingSoon": case "getFeedListings": case "getEmbedListings":
      return Array.isArray(d) ? { ...result, data: d.filter((i) => !isDemoRow(i) && !isDemoRow((i as { listing?: unknown } | null)?.listing)) } : result;
    case "getListing": case "getRacePage": case "getCharityPage":
      return isDemoRow(d) ? fail("NOT_FOUND", "Not found") : result;
    default:
      return result;
  }
}

/** The single dispatch + response path. ctxOverride switches to callWith() (service / test callers). */
export async function handle<K extends OperationName>(op: K, input: unknown, ctxOverride?: Ctx, opts: RespondOpts = {}): Promise<NextResponse> {
  const meta = OPERATIONS[op];
  let result: ApiResult<unknown>;
  try {
    result = ctxOverride
      ? await callWith({ repo: getRepo(), limiter: fixtureLimiter, runtime: getRuntime() }, ctxOverride, op, input)
      : await call(op, input);
  } catch {
    result = fail("INTERNAL", "Something went wrong");
  }
  const runtime = opts.runtime ?? getRuntime();
  if (runtime.mode === "live") result = stripDemoForLive(op, result);
  const demo = runtime.mode === "demo";
  return respond(result, {
    write: meta?.kind === "write",
    publicRead: PUBLIC_READ_OPS.has(op),
    notice: demo ? DEMO_NOTICE : undefined,
    ...opts,
  });
}

export type BodyResult = { ok: true; value: Record<string, unknown> } | { ok: false; response: NextResponse };

async function readCapped(req: Request, max: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(buf);
}

const bad = (message: string, errorStatus: number, fieldErrors?: Record<string, string[]>): BodyResult => ({
  ok: false,
  response: respond(fail("VALIDATION", message, fieldErrors ? { fieldErrors } : undefined), { errorStatus }),
});

/** Content-type check, 64KB cap, JSON parse. Never throws; malformed input => VALIDATION envelope. Empty body => {}. */
export async function readJsonBody(req: Request, max: number = MAX_BODY_BYTES): Promise<BodyResult> {
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!ct.startsWith("application/json")) return bad("Content-Type must be application/json", 415);
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > max) return bad(`Body too large (max ${max} bytes)`, 413);
  let text: string | null;
  try {
    text = await readCapped(req, max);
  } catch {
    return bad("Could not read request body", 400);
  }
  if (text === null) return bad(`Body too large (max ${max} bytes)`, 413);
  if (text.trim() === "") return { ok: true, value: {} };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return bad("Malformed JSON body", 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return bad("Body must be a JSON object", 400);
  return { ok: true, value: parsed as Record<string, unknown> };
}

/** POST helper: read body, optionally reshape it, dispatch. */
export async function handlePost(req: Request, op: OperationName, build?: (body: Record<string, unknown>) => unknown, opts: RespondOpts = {}): Promise<NextResponse> {
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  return handle(op, build ? build(body.value) : body.value, undefined, opts);
}

let slugIndex: Map<string, string> | undefined;
/** Accepts a listing id OR slug and returns the slug getListing expects (unknown values pass through). */
export function resolveListingSlug(idOrSlug: string): string {
  if (!slugIndex) {
    slugIndex = new Map();
    for (const l of buildDataset().listings) { slugIndex.set(l.id, l.slug); slugIndex.set(l.slug, l.slug); }
  }
  return slugIndex.get(idOrSlug) ?? idOrSlug;
}

/** URLSearchParams -> plain object; repeated keys become arrays. */
export function searchParamsToInput(sp: URLSearchParams): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(sp.keys())) {
    const all = sp.getAll(key);
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}

/** Coerce "12" / "true" / "false" strings (GET query values) so numeric/boolean command fields validate. */
export function coerceScalars(input: Record<string, unknown>): Record<string, unknown> {
  const c = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(c);
    if (typeof v !== "string") return v;
    if (v === "true") return true;
    if (v === "false") return false;
    if (/^-?\d{1,15}$/.test(v)) return Number(v);
    return v;
  };
  return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, c(v)]));
}
