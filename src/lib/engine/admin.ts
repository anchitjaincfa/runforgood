import type {
  DuplicateView, EvidenceConflictView, FreshnessAuditRow, Iso, KpiView, TriageItem,
} from "@/contract";
import type { ListingRow } from "@/contract/models";
import { toListingSummary, visibleListings } from "./builders";
import { ctxOf, datasetClock, type DatasetIndex } from "./dataset";
import { daysBetween } from "./money-time";
import { deriveFreshness, isConfirmedVerification } from "./trust";

export const KPI_CONSTANTS = { auditPassPct: 92, requiredListings: 25, requiredEditions: 3, auditRequiredPct: 90, maxMedianAgeDays: 14 } as const;

function bigrams(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
/** Dice coefficient on character bigrams, 0..1. */
export function slugSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const x = bigrams(a), y = bigrams(b);
  if (!x.length || !y.length) return 0;
  const counts = new Map<string, number>();
  for (const g of y) counts.set(g, (counts.get(g) ?? 0) + 1);
  let inter = 0;
  for (const g of x) {
    const n = counts.get(g) ?? 0;
    if (n > 0) { inter++; counts.set(g, n - 1); }
  }
  return (2 * inter) / (x.length + y.length);
}

export function findDuplicates(idx: DatasetIndex): DuplicateView[] {
  const now = datasetClock(idx);
  const rows = idx.ds.listings.filter((l) => !l.softDeletedAt).sort((a, b) => (a.id < b.id ? -1 : 1));
  const info = rows.map((l) => ({ l, c: ctxOf(idx, l) }));
  const out: DuplicateView[] = [];
  for (let i = 0; i < info.length; i++) {
    for (let j = i + 1; j < info.length; j++) {
      const a = info[i], b = info[j];
      const sameEvent = a.l.eventId === b.l.eventId;
      const sameCharityEvent = sameEvent && a.c.charity.id === b.c.charity.id;
      const slugSim = slugSimilarity(a.l.slug, b.l.slug);
      const sameMin = a.l.minimumMinor !== undefined && a.l.minimumMinor === b.l.minimumMinor;
      const sameDeadline = !!a.l.deadlineAt && !!b.l.deadlineAt && Math.abs(Date.parse(a.l.deadlineAt) - Date.parse(b.l.deadlineAt)) <= 86_400_000;
      const reasons: string[] = [];
      if (sameCharityEvent) reasons.push("Same charity and same race event");
      if (slugSim >= 0.9) reasons.push(`Near-identical slug (${Math.round(slugSim * 100)}% similar)`);
      if (sameEvent && sameMin && sameDeadline) reasons.push("Same event, same minimum and deadline within a day");
      if (!reasons.length) continue;
      const similarity = Math.min(1, Math.round((0.5 * (sameCharityEvent ? 1 : 0) + 0.2 * slugSim + 0.15 * (sameMin ? 1 : 0) + 0.15 * (sameDeadline ? 1 : 0)) * 100) / 100 + (sameCharityEvent ? 0 : 0.3));
      out.push({ id: `dup-${a.l.id}-${b.l.id}`, a: toListingSummary(idx, a.l, now), b: toListingSummary(idx, b.l, now), similarity, reasons });
    }
  }
  return out.sort((x, y) => y.similarity - x.similarity || (x.id < y.id ? -1 : 1));
}

export function detectEvidenceConflicts(idx: DatasetIndex): EvidenceConflictView[] {
  const groups = new Map<string, typeof idx.ds.evidence>();
  for (const e of idx.ds.evidence) {
    const k = `${e.listingId}\u0000${e.field}`;
    const g = groups.get(k);
    if (g) g.push(e); else groups.set(k, [e]);
  }
  const out: EvidenceConflictView[] = [];
  for (const [, g] of groups) {
    const hashes = new Set(g.map((e) => e.valueHash));
    const types = new Set(g.map((e) => e.sourceType));
    if (hashes.size < 2 || types.size < 2) continue;
    // Only count rows from different source types that actually disagree.
    const seen = new Set<string>();
    const values: EvidenceConflictView["values"] = [];
    for (const e of [...g].sort((a, b) => (a.observedAt < b.observedAt ? 1 : -1))) {
      const k = `${e.sourceType}|${e.valueHash}`;
      if (seen.has(k)) continue;
      seen.add(k);
      values.push({ value: e.valueHash, sourceType: e.sourceType, observedAt: e.observedAt });
    }
    out.push({ id: `conflict-${g[0].listingId}-${g[0].field}`, listingId: g[0].listingId, field: g[0].field, values });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function buildTriage(idx: DatasetIndex, now: Iso): TriageItem[] {
  const out: TriageItem[] = [];
  for (const l of idx.ds.listings) {
    if (l.softDeletedAt) continue;
    const c = ctxOf(idx, l);
    const open = l.applicationStatus === "accepting" || l.applicationStatus === "waitlist";
    const roster = l.listingKind === "official_roster_only";
    if (!roster && open && !l.deadlineAt) out.push({ id: `missing_deadline:${l.id}`, kind: "missing_deadline", listingId: l.id, detail: `${l.slug} is open but has no deadline.` });
    if (l.currency !== c.event.currency) out.push({ id: `currency_conflict:${l.id}`, kind: "currency_conflict", listingId: l.id, detail: `${l.slug} uses ${l.currency} but its event uses ${c.event.currency}.` });
    if (!roster && open && !l.applyUrl) out.push({ id: `source_inaccessible:${l.id}`, kind: "source_inaccessible", listingId: l.id, detail: `${l.slug} has no application link on file.` });
  }
  for (const cf of detectEvidenceConflicts(idx)) {
    if (/minimum/i.test(cf.field)) out.push({ id: `changed_minimum:${cf.listingId}`, kind: "changed_minimum", listingId: cf.listingId, detail: `Sources disagree on the ${cf.field} (${cf.values.length} different values).` });
  }
  // same source URL + field observed with a different value later => the source page changed
  const bySrc = new Map<string, Set<string>>();
  for (const e of idx.ds.evidence) {
    if (!e.sourceUrl) continue;
    const k = `${e.listingId}\u0000${e.field}\u0000${e.sourceUrl}`;
    const s = bySrc.get(k) ?? new Set<string>();
    s.add(e.valueHash);
    bySrc.set(k, s);
  }
  for (const [k, s] of bySrc) {
    if (s.size > 1) {
      const [listingId, field] = k.split("\u0000");
      out.push({ id: `source_changed:${listingId}:${field}`, kind: "source_changed", listingId, detail: `The source page for ${field} changed between observations.` });
    }
  }
  for (const d of findDuplicates(idx)) out.push({ id: `duplicate:${d.id}`, kind: "duplicate", listingId: d.a.id, detail: `Possible duplicate of ${d.b.slug}: ${d.reasons.join("; ")}.` });
  void now;
  return out.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : 1));
}

export function freshnessAudit(idx: DatasetIndex, now: Iso): FreshnessAuditRow[] {
  return idx.ds.listings
    .filter((l) => !l.softDeletedAt)
    .map((l) => {
      const c = ctxOf(idx, l);
      return {
        listingId: l.id, slug: l.slug, charityName: c.charity.name,
        ...(l.lastConfirmedAt ? { lastConfirmedAt: l.lastConfirmedAt, daysSince: Math.max(0, daysBetween(l.lastConfirmedAt, now)) } : {}),
        freshness: deriveFreshness(l, now),
      } as FreshnessAuditRow;
    })
    .sort((a, b) => (b.daysSince ?? Infinity) - (a.daysSince ?? Infinity) || (a.listingId < b.listingId ? -1 : 1));
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Engine-computable KPIs only. Event-derived metrics (CTR, report rate, alert counts, charity response hours) are
 * not knowable from the dataset: they are 0 here and overlaid by the repo from its event log.
 */
export function computeKpis(idx: DatasetIndex, now: Iso): KpiView {
  const vis = visibleListings(idx, now);
  const verified: ListingRow[] = vis.filter((l) => l.listingKind !== "official_roster_only" && isConfirmedVerification(l));
  const ages = verified.filter((l) => l.lastConfirmedAt).map((l) => Math.max(0, daysBetween(l.lastConfirmedAt as string, now)));
  const medianAge = median(ages);
  const editions = new Set(verified.map((l) => ctxOf(idx, l).edition.id));
  const K = KPI_CONSTANTS;
  const pass = verified.length >= K.requiredListings && editions.size >= K.requiredEditions && K.auditPassPct >= K.auditRequiredPct && medianAge <= K.maxMedianAgeDays;
  return {
    verifiedCoveragePct: vis.length ? Math.round((verified.length / vis.length) * 1000) / 10 : 0,
    medianConfirmationAgeDays: medianAge,
    outboundCtrPct: 0, reportRatePct: 0, alertOptInCount: 0, unsubscribeCount: 0, charityResponseHours: 0,
    accuracyAuditPct: K.auditPassPct,
    liveModeGuardrail: {
      requiredListings: K.requiredListings, haveListings: verified.length, requiredEditions: K.requiredEditions, haveEditions: editions.size,
      auditPassPct: K.auditPassPct, auditRequiredPct: K.auditRequiredPct, medianAgeDays: medianAge, maxMedianAgeDays: K.maxMedianAgeDays, pass,
    },
  };
}
