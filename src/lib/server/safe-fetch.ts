import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { getRuntime } from "@/lib/env";

export type SafeFetchFailReason = "not_https" | "bad_port" | "blocked_ip" | "not_allowed_domain" | "redirect_limit" | "timeout" | "too_large" | "bad_content_type" | "dns" | "robots" | "preview_mode";
export type SafeFetchResult =
  | { ok: true; status: number; contentType: string; text: string; finalUrl: string }
  | { ok: false; reason: SafeFetchFailReason };

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 1_000_000;
const UA = "RunForGoodBot/1.0";
const ALLOWED_TYPES = ["text/html", "text/plain", "application/json"];

// ---------- IP classification ----------
function v4Blocked(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function parseV4(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

/** Parse an IPv6 literal to 8 hextets (supports "::" and an embedded dotted IPv4 tail). */
function parseV6(input: string): number[] | null {
  let ip = input;
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  const dbl = ip.split("::");
  if (dbl.length > 2) return null;
  const toGroups = (s: string): number[] | null => {
    if (s === "") return [];
    const out: number[] = [];
    const parts = s.split(":");
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i === parts.length - 1 && part.includes(".")) {
        const v4 = parseV4(part);
        if (!v4) return null;
        out.push(v4[0] * 256 + v4[1], v4[2] * 256 + v4[3]);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(part)) return null;
        out.push(parseInt(part, 16));
      }
    }
    return out;
  };
  const head = toGroups(dbl[0]);
  if (!head) return null;
  if (dbl.length === 1) return head.length === 8 ? head : null;
  const tail = toGroups(dbl[1]);
  if (!tail) return null;
  const fill = 8 - head.length - tail.length;
  if (fill < 1) return null;
  return [...head, ...new Array<number>(fill).fill(0), ...tail];
}

/** true => must NOT be fetched. Unparseable input is treated as blocked (fail closed). */
export function isBlockedIp(ip: string): boolean {
  const kind = isIP(ip.startsWith("[") ? ip.slice(1, -1) : ip);
  if (kind === 4) {
    const p = parseV4(ip);
    return !p || v4Blocked(p[0], p[1], p[2]);
  }
  if (kind === 6 || ip.includes(":")) {
    const w = parseV6(ip);
    if (!w) return true;
    const [w0, w1, w2, w3, w4, w5, w6, w7] = w;
    if (w.every((x) => x === 0)) return true; // ::
    if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0 && w6 === 0 && w7 === 1) return true; // ::1
    const embedded = (hi: number, lo: number) => v4Blocked(hi >> 8, hi & 255, lo >> 8);
    // ::ffff:a.b.c.d (IPv4-mapped) and ::a.b.c.d (IPv4-compatible): test the IPv4 part recursively
    if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && (w5 === 0xffff || w5 === 0)) return embedded(w6, w7);
    // 64:ff9b::/96 NAT64
    if (w0 === 0x64 && w1 === 0xff9b && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0) return embedded(w6, w7);
    if (w0 === 0x2002) return embedded(w1, w2); // 6to4 embeds IPv4
    if (w0 === 0xfd00 && w1 === 0x0ec2 && w7 === 0x0254) return true; // AWS IPv6 metadata (also inside fc00::/7)
    if ((w0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((w0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((w0 & 0xff00) === 0xff00) return true; // multicast
    return false;
  }
  return true;
}

// ---------- DI seam ----------
export type Pin = { address: string; family: 4 | 6 };
export type TransportInit = { headers: Record<string, string>; signal: AbortSignal };
/** Connects to the ALREADY-VALIDATED address `pin` (never re-resolving the hostname). */
export type PinnedTransport = (url: URL, pin: Pin, init: TransportInit) => Promise<Response>;

export type SafeFetchDeps = {
  resolve: (host: string) => Promise<string[]>;
  /** Test-only override that bypasses pinning (kept so existing seams still work). Production uses `transport`. */
  fetchImpl?: typeof fetch;
  /** Default: node:https request with a lookup pinned to the validated IP. */
  transport: PinnedTransport;
  /** true => preview/demo behaviour (no network). Defaults to getRuntime().mode === "demo". */
  isDemo: () => boolean;
};

/** A dns.lookup-compatible function that ignores the hostname and always answers with the validated address. Supports `opts.all`. */
export function pinnedLookup(pin: Pin) {
  return (_host: string, opts: unknown, cb?: unknown): void => {
    const callback = (typeof opts === "function" ? opts : cb) as (err: Error | null, address: string | { address: string; family: number }[], family?: number) => void;
    const all = typeof opts === "object" && opts !== null && (opts as { all?: boolean }).all === true;
    if (all) callback(null, [{ address: pin.address, family: pin.family }]);
    else callback(null, pin.address, pin.family);
  };
}

/** Default transport: TLS to the pinned IP with SNI + Host = the original hostname, so certificate validation still binds to the name. */
export const httpsPinnedTransport: PinnedTransport = (url, pin, init) =>
  new Promise<Response>((resolve, reject) => {
    const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
    const req = httpsRequest(
      {
        protocol: "https:", hostname: host, port: 443, path: url.pathname + url.search, method: "GET",
        headers: { ...init.headers, host: url.host },
        ...(isIP(host) ? {} : { servername: host }),
        lookup: pinnedLookup(pin) as never,
        signal: init.signal,
      },
      (res) => {
        const headers = new Headers();
        for (const [k, v] of Object.entries(res.headers)) {
          if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
          else if (v !== undefined) headers.set(k, v);
        }
        const status = res.statusCode ?? 502;
        const nullBody = status === 204 || status === 205 || status === 304;
        if (nullBody) res.resume();
        resolve(new Response(nullBody ? null : (Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>), { status, headers }));
      },
    );
    req.on("error", reject);
    req.end();
  });

const defaultResolve = async (host: string): Promise<string[]> => (await lookup(host, { all: true })).map((r) => r.address);

const CANNED_HTML = `<!doctype html><html><head><title>Demo Charity — Run for Good fixture page</title></head><body>
<h1>Demo Charity charity running programme (fixture)</h1>
<p>Fictional demo page. Runners must raise a minimum of $2,500 to secure a charity place. Applications close on 2026-11-30.</p>
<p><a href="https://demo-charity.example/apply">Apply now</a></p></body></html>`;

function hostMatches(host: string, domains: string[]): boolean {
  const h = host.toLowerCase();
  return domains.some((d) => { const x = d.toLowerCase(); return h === x || h.endsWith("." + x); });
}

/** Very small robots.txt matcher: honours Disallow for `*` or RunForGoodBot groups. */
export function robotsDisallows(robotsTxt: string, path: string): boolean {
  let applies = false;
  let groupHasAgent = false;
  const rules: string[] = [];
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!groupHasAgent) applies = false;
      groupHasAgent = true;
      const a = val.toLowerCase();
      if (a === "*" || a === "runforgoodbot") applies = true;
    } else {
      groupHasAgent = false;
      if (applies && key === "disallow" && val) rules.push(val);
    }
  }
  return rules.some((r) => path.startsWith(r.replace(/\*$/, "")));
}

export function createSafeFetch(overrides: Partial<SafeFetchDeps> = {}) {
  const deps: SafeFetchDeps = {
    resolve: overrides.resolve ?? defaultResolve,
    ...(overrides.fetchImpl ? { fetchImpl: overrides.fetchImpl } : {}),
    transport: overrides.transport ?? httpsPinnedTransport,
    isDemo: overrides.isDemo ?? (() => getRuntime().mode === "demo"),
  };

  return async function safeFetch(url: string, opts?: { allowDomains?: string[] }): Promise<SafeFetchResult> {
    let first: URL;
    try { first = new URL(url); } catch { return { ok: false, reason: "not_https" }; }

    if (deps.isDemo()) {
      if (first.hostname.endsWith(".example") && first.protocol === "https:") {
        return { ok: true, status: 200, contentType: "text/html", text: CANNED_HTML, finalUrl: first.toString() };
      }
      return { ok: false, reason: "preview_mode" };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    // DNS-rebinding defence: we resolve ONCE, validate every address, then CONNECT TO THAT VALIDATED ADDRESS (pinned lookup, SNI/Host = original
    // hostname). The hostname is never resolved again for the connection. HTTPS only, :443 only, every redirect re-validated and re-pinned.
    const validate = async (u: URL): Promise<{ bad: SafeFetchFailReason } | { pin: Pin }> => {
      if (u.protocol !== "https:") return { bad: "not_https" };
      if (u.port !== "" && u.port !== "443") return { bad: "bad_port" };
      if (opts?.allowDomains && !hostMatches(u.hostname, opts.allowDomains)) return { bad: "not_allowed_domain" };
      const host = u.hostname.startsWith("[") ? u.hostname.slice(1, -1) : u.hostname;
      let ips: string[];
      if (isIP(host)) ips = [host];
      else {
        try { ips = await deps.resolve(host); } catch { return { bad: "dns" }; }
        if (!ips.length) return { bad: "dns" };
      }
      if (ips.some(isBlockedIp)) return { bad: "blocked_ip" };
      const address = ips[0];
      return { pin: { address, family: isIP(address) === 6 ? 6 : 4 } };
    };
    const headers = { "user-agent": UA, accept: "text/html,text/plain,application/json" };
    const baseInit = { method: "GET", redirect: "manual" as const, credentials: "omit" as const, headers, signal: controller.signal };
    const get = (u: URL, pin: Pin): Promise<Response> =>
      deps.fetchImpl ? deps.fetchImpl(u.toString(), baseInit) : deps.transport(u, pin, { headers, signal: controller.signal });

    try {
      let current = first;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const v = await validate(current);
        if ("bad" in v) return { ok: false, reason: v.bad };
        const pin = v.pin;

        // robots.txt (fail-open on fetch problems, fail-closed on explicit Disallow)
        try {
          const robotsUrl = new URL("/robots.txt", current);
          const rr = await get(robotsUrl, pin);
          if (rr.status === 200) {
            const txt = (await rr.text()).slice(0, 100_000);
            if (robotsDisallows(txt, current.pathname + current.search)) return { ok: false, reason: "robots" };
          }
        } catch (e) {
          if (controller.signal.aborted) throw e;
        }

        const res = await get(current, pin);
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get("location");
          if (!loc) return { ok: false, reason: "redirect_limit" };
          if (hop === MAX_REDIRECTS) return { ok: false, reason: "redirect_limit" };
          try { current = new URL(loc, current); } catch { return { ok: false, reason: "not_https" }; }
          continue;
        }
        const contentType = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
        if (!ALLOWED_TYPES.includes(contentType)) return { ok: false, reason: "bad_content_type" };
        const declared = Number(res.headers.get("content-length") ?? 0);
        if (declared > MAX_BYTES) return { ok: false, reason: "too_large" };
        const text = await readCapped(res);
        if (text === null) return { ok: false, reason: "too_large" };
        return { ok: true, status: res.status, contentType, text, finalUrl: current.toString() };
      }
      return { ok: false, reason: "redirect_limit" };
    } catch (e) {
      if (controller.signal.aborted || (e instanceof Error && e.name === "AbortError")) return { ok: false, reason: "timeout" };
      return { ok: false, reason: "dns" };
    } finally {
      clearTimeout(timer);
    }
  };
}

async function readCapped(res: Response): Promise<string | null> {
  if (!res.body) {
    const t = await res.text();
    return t.length > MAX_BYTES ? null : t;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) { await reader.cancel().catch(() => undefined); return null; }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export const safeFetch = createSafeFetch();
