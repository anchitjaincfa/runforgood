import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { FixtureDataset, ListingRow } from "@/contract/models";
import { FIXTURE_NOW } from "@/fixtures";

export type Overlay = {
  v: 1; exp: number; saved: string[];
  presets: { id: string; name: string; query: Record<string, unknown> }[];
  confirmations: Record<string, { status: string; at: string }>;
  listingPatches: Record<string, Partial<{ applicationStatus: string; inventoryLevel: string; lastConfirmedAt: string; deadlineAt: string }>>;
  reports: { id: string; listingId: string; reason: string; at: string }[];
  inquiries: { id: string; listingId: string; at: string }[];
  claims: { id: string; name: string; at: string }[];
  adminDecisions: Record<string, string>;
  alerts: { id: string; confirmed: boolean }[];
  signals: { listingId: string; signal: string }[];
  outcomes: { listingId: string; outcome: string }[];
};

export const OVERLAY_COOKIE = "rf_preview";
export const OVERLAY_TTL_MS = 30 * 60 * 1000;
export const OVERLAY_MAX_BYTES = 3500;
const DEMO_SECRET = "run-for-good-demo-overlay-secret-not-for-production";

const secret = () => process.env.RFG_PREVIEW_SECRET || DEMO_SECRET;
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function emptyOverlay(nowMs: number = Date.now()): Overlay {
  return { v: 1, exp: nowMs + OVERLAY_TTL_MS, saved: [], presets: [], confirmations: {}, listingPatches: {}, reports: [], inquiries: [], claims: [], adminDecisions: {}, alerts: [], signals: [], outcomes: [] };
}

function sign(payload: string, key: string): string {
  return b64u(createHmac("sha256", key).update(payload).digest());
}

type Collection = { size(): number; dropOldest(): void };
function collections(o: Overlay): Collection[] {
  const arr = <T,>(a: T[]): Collection => ({ size: () => a.length, dropOldest: () => void a.shift() });
  const rec = <T,>(r: Record<string, T>): Collection => ({ size: () => Object.keys(r).length, dropOldest: () => { const k = Object.keys(r)[0]; if (k !== undefined) delete r[k]; } });
  return [arr(o.saved), arr(o.presets), rec(o.confirmations), rec(o.listingPatches), arr(o.reports), arr(o.inquiries), arr(o.claims), rec(o.adminDecisions), arr(o.alerts), arr(o.signals), arr(o.outcomes)];
}

/** Serialise + sign. Evicts oldest entries (from the largest collections first) until the cookie value is <= OVERLAY_MAX_BYTES. Mutates a copy. */
export function encodeOverlay(input: Overlay, key: string = secret()): string {
  const o: Overlay = JSON.parse(JSON.stringify(input));
  const build = () => { const p = b64u(JSON.stringify(o)); return `${p}.${sign(p, key)}`; };
  let out = build();
  const cols = collections(o);
  while (out.length > OVERLAY_MAX_BYTES) {
    let best: Collection | undefined;
    let bestSize = 0;
    for (const c of cols) { if (c.size() > bestSize) { best = c; bestSize = c.size(); } }
    if (!best) break;
    best.dropOldest();
    out = build();
  }
  return out;
}

/** Verify + parse. Any tamper / malformed / expired value yields an EMPTY overlay (never throws). */
export function decodeOverlay(value: string | undefined, nowMs: number = Date.now(), key: string = secret()): Overlay {
  const empty = () => emptyOverlay(nowMs);
  if (!value || value.length > OVERLAY_MAX_BYTES + 200) return empty();
  const dot = value.indexOf(".");
  if (dot < 1) return empty();
  const payload = value.slice(0, dot);
  const mac = value.slice(dot + 1);
  const expected = sign(payload, key);
  const a = Buffer.from(mac); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return empty();
  try {
    const o = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Overlay;
    if (!o || o.v !== 1 || typeof o.exp !== "number" || o.exp < nowMs) return empty();
    const base = empty();
    return { ...base, ...o, exp: o.exp };
  } catch {
    return empty();
  }
}

export async function readOverlay(): Promise<Overlay> {
  try {
    const jar = await cookies();
    return decodeOverlay(jar.get(OVERLAY_COOKIE)?.value);
  } catch {
    return emptyOverlay();
  }
}

/** Only effective in route handlers / server actions. In render phase cookies() is read-only: swallowed. */
export async function writeOverlay(o: Overlay): Promise<void> {
  try {
    const jar = await cookies();
    const fresh: Overlay = { ...o, exp: Date.now() + OVERLAY_TTL_MS };
    jar.set(OVERLAY_COOKIE, encodeOverlay(fresh), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: OVERLAY_TTL_MS / 1000 });
  } catch {
    /* read-only cookie store (render phase) */
  }
}

/** Decisions key scheme in Overlay.adminDecisions: `listing:<id>` -> ModerationAction, `charity:<id>` -> "<verification>:<identity 0|1><partner 0|1>",
 * `report:<id>` -> ReportStatus, `dup:<id>` / `conflict:<id>` -> decision, `oc:<id>` -> approved|rejected. */
export function applyOverlay(ds: FixtureDataset, o: Overlay): FixtureDataset {
  const patchIds = Object.keys(o.listingPatches);
  const decisionKeys = Object.keys(o.adminDecisions);
  if (patchIds.length === 0 && decisionKeys.length === 0) return ds;
  const listings = ds.listings.map((l): ListingRow => {
    const p = o.listingPatches[l.id];
    const d = o.adminDecisions[`listing:${l.id}`];
    if (!p && !d) return l;
    let n: ListingRow = { ...l };
    if (p) {
      if (p.applicationStatus) n.applicationStatus = p.applicationStatus as ListingRow["applicationStatus"];
      if (p.inventoryLevel) n.inventoryLevel = p.inventoryLevel as ListingRow["inventoryLevel"];
      if (p.deadlineAt) n.deadlineAt = p.deadlineAt;
      if (p.lastConfirmedAt) {
        n.lastConfirmedAt = p.lastConfirmedAt;
        if (n.verificationStatus === "unverified" || n.verificationStatus === "source_verified") n.verificationStatus = "charity_confirmed";
      }
    }
    if (d === "hide") n.hidden = true;
    else if (d === "unhide") n.hidden = false;
    else if (d === "mark_disputed") { n.disputed = true; n.verificationStatus = "disputed"; }
    else if (d === "clear_dispute") { n.disputed = false; if (n.verificationStatus === "disputed") n.verificationStatus = "unverified"; }
    else if (d === "soft_delete") n.softDeletedAt = FIXTURE_NOW;
    else if (d === "restore") n = { ...n, softDeletedAt: undefined };
    return n;
  });
  const charities = ds.charities.map((c) => {
    const d = o.adminDecisions[`charity:${c.id}`];
    if (!d) return c;
    const [verification, flags = "00"] = d.split(":");
    return { ...c, verification: verification as typeof c.verification, identityVerified: flags[0] === "1", officialPartnerVerified: flags[1] === "1" };
  });
  return { ...ds, listings, charities };
}
