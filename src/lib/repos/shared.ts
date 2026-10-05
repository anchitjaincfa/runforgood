import "server-only";
import type { Ctx } from "@/contract/repo";
import type { FixtureDataset, ListingRow } from "@/contract/models";
import type { AdminListingRow, Page, ReportView } from "@/contract/read-models";
import { buildDataset } from "@/fixtures";
import * as E from "@/lib/engine";
import { applyOverlay, readOverlay, writeOverlay, type Overlay } from "@/lib/server/overlay";

const DAY = 86_400_000;
export const daysAgo = (now: string, d: number): string => new Date(Date.parse(now) - d * DAY).toISOString();

let baseDs: FixtureDataset | undefined;
export const baseDataset = (): FixtureDataset => (baseDs ??= buildDataset());

let cached: { key: string; idx: E.DatasetIndex } | undefined;

export type State = { idx: E.DatasetIndex; ds: FixtureDataset; overlay: Overlay; now: string };

/** Fixture dataset with the session's signed overlay applied, indexed by the engine (index cached per distinct patch set). */
export async function loadState(ctx: Ctx): Promise<State> {
  const overlay = await readOverlay();
  const key = JSON.stringify([overlay.listingPatches, overlay.adminDecisions]);
  if (!cached || cached.key !== key) {
    cached = { key, idx: E.indexDataset(applyOverlay(baseDataset(), overlay)) };
  }
  return { idx: cached.idx, ds: cached.idx.ds, overlay, now: ctx.now };
}

/** Read-modify-write the overlay cookie (effective in route handlers / server actions; swallowed in render). */
export async function mutate(fn: (o: Overlay) => void): Promise<Overlay> {
  const o = await readOverlay();
  fn(o);
  await writeOverlay(o);
  return o;
}

export function pushBounded<T>(arr: T[], v: T, max = 60): void {
  arr.push(v);
  while (arr.length > max) arr.shift();
}

export const encodeCursor = (n: number): string => Buffer.from(String(n)).toString("base64url");
export function decodeCursor(c?: string): number {
  if (!c) return 0;
  const n = Number(Buffer.from(c, "base64url").toString("utf8"));
  return Number.isInteger(n) && n >= 0 ? n : 0;
}
export function toPage<T>(items: T[], cursor: string | undefined, limit: number): Page<T> {
  const start = decodeCursor(cursor);
  const slice = items.slice(start, start + limit);
  const next = start + limit < items.length ? encodeCursor(start + limit) : undefined;
  return { items: slice, ...(next ? { nextCursor: next } : {}), totalEstimate: items.length };
}

export const findListing = (st: State, idOrSlug: string): ListingRow | undefined =>
  st.idx.listingById.get(idOrSlug) ?? st.ds.listings.find((l) => l.slug === idOrSlug);

/** Public-visible (incl. stale) listing, else undefined. */
export function findPublicListing(st: State, idOrSlug: string): ListingRow | undefined {
  const l = findListing(st, idOrSlug);
  return l && E.isPublicVisible(l, st.now, true) ? l : undefined;
}

export const charityIdOfListing = (ds: FixtureDataset, l: ListingRow): string | undefined => ds.programs.find((p) => p.id === l.programId)?.charityId;

/** Charity workspace ownership: charity roles own ctx.charityIds; admin (staff override) may act on any charity. */
export function ownsListing(ctx: Ctx, ds: FixtureDataset, l: ListingRow): boolean {
  if (ctx.role === "admin") return true;
  const cid = charityIdOfListing(ds, l);
  return !!cid && ctx.charityIds.includes(cid);
}
/** The charity the workspace acts on (admin without membership defaults to ch-01 in the demo). */
export const actingCharityId = (ctx: Ctx): string => ctx.charityIds[0] ?? "ch-01";

export function compactQuery(q: Record<string, unknown> | undefined): Record<string, unknown> {
  const defaults: Record<string, unknown> = { sort: "deadline_asc", view: "cards", limit: 20 };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(q ?? {})) {
    if (v === undefined || v === false || v === "" || (Array.isArray(v) && v.length === 0) || defaults[k] === v) continue;
    out[k] = v;
  }
  return out;
}

export function signalsFor(o: Overlay, listingId: string): { contacted: number; looksOpen: number; looksClosed: number } {
  const s = o.signals.filter((x) => x.listingId === listingId);
  return { contacted: s.filter((x) => x.signal === "contacted").length, looksOpen: s.filter((x) => x.signal === "looks_open").length, looksClosed: s.filter((x) => x.signal === "looks_closed").length };
}

type Rep = { id: string; listingId: string; reason: string; at: string; seed?: boolean };
/** Seed reports (always present in the demo) + this session's reports. */
export function allReports(st: State): Rep[] {
  const seeds: Rep[] = [
    { id: "rp-seed-1", listingId: "gold-aging-limited", reason: "stale", at: daysAgo(st.now, 4), seed: true },
    { id: "rp-seed-2", listingId: "gold-fresh-confirmed", reason: "wrong_deadline", at: daysAgo(st.now, 2), seed: true },
    { id: "rp-seed-3", listingId: "gold-roster-unknown", reason: "not_a_real_partner", at: daysAgo(st.now, 1), seed: true },
  ];
  return [...seeds, ...st.overlay.reports];
}
export function reportViews(st: State): ReportView[] {
  return allReports(st).map((r) => {
    const l = st.idx.listingById.get(r.listingId);
    const status = (st.overlay.adminDecisions[`report:${r.id}`] ?? "open") as ReportView["status"];
    return { id: r.id, listingId: r.listingId, listingSlug: l?.slug ?? r.listingId, reason: r.reason as ReportView["reason"], status, createdAt: r.at };
  });
}

export function toAdminRow(st: State, l: ListingRow): AdminListingRow {
  const trace: string[] = [`verification: ${l.verificationStatus}`];
  const d = st.overlay.adminDecisions[`listing:${l.id}`];
  if (d) trace.push(`moderation: ${d}`);
  const c = st.overlay.confirmations[l.id];
  if (c) trace.push(`charity confirmation: ${c.status} at ${c.at}`);
  return {
    ...E.toListingSummary(st.idx, l, st.now), hidden: l.hidden, disputed: l.disputed, softDeleted: !!l.softDeletedAt,
    reportCount: allReports(st).filter((r) => r.listingId === l.id).length, decisionTrace: trace,
  };
}
