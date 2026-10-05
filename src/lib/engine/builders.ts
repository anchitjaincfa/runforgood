import type {
  CharityCard, CharityPageView, CountersView, EvidenceView, Iso, ListingDetail, ListingSummary, RaceIndexItem, RacePageView,
} from "@/contract";
import type { ListingRow } from "@/contract/models";
import { ctxOf, type DatasetIndex } from "./dataset";
import { deriveFreshness, isConfirmedAccepting, isPublicVisible, isUnknownPartner, trustLabel } from "./trust";

const opt = <K extends string, V>(k: K, v: V | undefined): { [P in K]?: V } =>
  (v === undefined ? {} : { [k]: v }) as { [P in K]?: V };

export function toListingSummary(idx: DatasetIndex, l: ListingRow, now: Iso): ListingSummary {
  const { charity, event, edition, series } = ctxOf(idx, l);
  const freshness = deriveFreshness(l, now);
  return {
    id: l.id,
    slug: l.slug,
    race: {
      seriesSlug: series.slug, name: series.name, year: edition.year, eventSlug: event.slug, eventKind: event.kind,
      city: series.city, ...opt("region", series.region), countryCode: series.countryCode, startAt: event.startAt, timezone: edition.timezone,
    },
    charity: { slug: charity.slug, name: charity.name, size: charity.size, causes: [...charity.causes] },
    listingKind: l.listingKind,
    applicationStatus: l.applicationStatus,
    inventoryLevel: l.inventoryLevel,
    money: {
      currency: l.currency, ...opt("minimumMinor", l.minimumMinor), ...opt("registrationFeeMinor", l.registrationFeeMinor),
      ...opt("fundraisingIsLiability", l.fundraisingIsLiability),
    },
    ...opt("deadlineAt", l.deadlineAt),
    capabilities: { coaching: l.coaching, experienceRequired: l.experienceRequired },
    trust: {
      verificationStatus: l.verificationStatus, freshnessStatus: freshness, label: trustLabel(l, freshness, now),
      ...opt("lastConfirmedAt", l.lastConfirmedAt),
    },
    isDemo: l.isDemo,
  };
}

export const REGISTRATION_ALTERNATIVES: { label: string }[] = [
  { label: "Time-qualifying entry (check the race's official qualifying standards)" },
  { label: "Official guaranteed-entry programmes (see the race's own site)" },
  { label: "Authorised tour operators or travel packages, where the race offers them" },
  { label: "Public ballot or lottery (see the official site for dates)" },
];

export function toListingDetail(
  idx: DatasetIndex, l: ListingRow, now: Iso, signals?: { contacted: number; looksOpen: number; looksClosed: number },
): ListingDetail {
  const base = toListingSummary(idx, l, now);
  const { charity } = ctxOf(idx, l);
  const expired = base.trust.freshnessStatus === "expired";
  let blockedReason: string | undefined;
  if (l.listingKind === "official_roster_only") blockedReason = "Partner listed; current applications unknown";
  else if (l.disputed || l.verificationStatus === "disputed") blockedReason = "Under review";
  else if (expired) blockedReason = "Deadline passed";
  else if (l.applicationStatus !== "accepting" && l.applicationStatus !== "waitlist") blockedReason = "Applications closed";
  else if (!l.applyUrl) blockedReason = "No current application link";
  const applyAllowed = blockedReason === undefined;
  const evidence: EvidenceView[] = idx.ds.evidence
    .filter((e) => e.listingId === l.id)
    .sort((a, b) => (a.observedAt < b.observedAt ? 1 : a.observedAt > b.observedAt ? -1 : a.id < b.id ? -1 : 1))
    .map((e) => ({
      field: e.field, sourceType: e.sourceType, ...opt("sourceUrl", e.sourceUrl), ...opt("assertedBy", e.assertedBy),
      observedAt: e.observedAt, ...opt("expiresAt", e.expiresAt),
    }));
  return {
    ...base,
    charityMission: charity.mission,
    perks: [...l.perks],
    commitments: [...l.commitments],
    policies: { shortfall: l.shortfallPolicy, ...opt("refund", l.refund), ...opt("transfer", l.transfer), ...opt("deferral", l.deferral) },
    constraints: { ...opt("minimumAge", l.minimumAge), residency: [...l.residency], trainingGeography: [...l.trainingGeography] },
    application: {
      ...(applyAllowed && l.applyUrl ? { applyUrl: l.applyUrl } : {}),
      applyAllowed,
      ...opt("blockedReason", blockedReason),
    },
    evidence,
    communitySignals: signals ? { ...signals } : { contacted: 0, looksOpen: 0, looksClosed: 0 },
    alternatives: REGISTRATION_ALTERNATIVES.map((a) => ({ ...a })),
  };
}

const cmpOpt = (a?: string, b?: string) => (a === b ? 0 : a === undefined ? 1 : b === undefined ? -1 : a < b ? -1 : 1);
export const byDeadlineThenId = (a: ListingRow, b: ListingRow) => cmpOpt(a.deadlineAt, b.deadlineAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function visibleListings(idx: DatasetIndex, now: Iso, includeStale = false): ListingRow[] {
  return idx.ds.listings.filter((l) => isPublicVisible(l, now, includeStale));
}

export function computeCounters(idx: DatasetIndex, now: Iso): CountersView {
  const vis = visibleListings(idx, now);
  const charities = new Set<string>();
  const races = new Set<string>();
  let confirmed = 0, unknown = 0, demo = 0;
  let soonest: string | undefined;
  for (const l of vis) {
    const c = ctxOf(idx, l);
    charities.add(c.charity.id);
    races.add(c.series.id);
    if (isConfirmedAccepting(l, now)) confirmed++;
    if (isUnknownPartner(l)) unknown++;
    if (l.isDemo) demo++;
    if (
      l.deadlineAt && l.listingKind !== "official_roster_only" && Date.parse(l.deadlineAt) >= Date.parse(now) &&
      (l.applicationStatus === "accepting" || l.applicationStatus === "waitlist") && (!soonest || l.deadlineAt < soonest)
    ) soonest = l.deadlineAt;
  }
  return {
    confirmedAcceptingCount: confirmed, unknownPartnerCount: unknown, demoCount: demo,
    charityCount: charities.size, raceCount: races.size, ...opt("soonestDeadlineAt", soonest),
  };
}

export function closingSoon(idx: DatasetIndex, now: Iso, limit: number): ListingSummary[] {
  return visibleListings(idx, now)
    .filter((l) =>
      l.listingKind !== "official_roster_only" && !!l.deadlineAt && Date.parse(l.deadlineAt) >= Date.parse(now) &&
      (l.applicationStatus === "accepting" || l.applicationStatus === "waitlist"))
    .sort(byDeadlineThenId)
    .slice(0, Math.max(0, limit))
    .map((l) => toListingSummary(idx, l, now));
}

function countsFor(rows: ListingRow[], now: Iso) {
  return { confirmedAcceptingCount: rows.filter((l) => isConfirmedAccepting(l, now)).length, unknownPartnerCount: rows.filter(isUnknownPartner).length };
}

export function racePageView(
  idx: DatasetIndex, input: { seriesSlug: string; year: number; eventSlug: string }, now: Iso,
): RacePageView | undefined {
  const series = idx.seriesBySlug.get(input.seriesSlug);
  if (!series) return undefined;
  const edition = idx.ds.editions.find((e) => e.seriesId === series.id && e.year === input.year);
  if (!edition) return undefined;
  const event = idx.ds.events.find((e) => e.editionId === edition.id && e.slug === input.eventSlug);
  if (!event) return undefined;
  const rows = visibleListings(idx, now).filter((l) => l.eventId === event.id).sort(byDeadlineThenId);
  const mins = rows.map((l) => l.minimumMinor).filter((m): m is number => m !== undefined);
  const counts = countsFor(rows, now);
  return {
    seriesSlug: series.slug, name: series.name, year: edition.year, eventSlug: event.slug, eventKind: event.kind, city: series.city,
    countryCode: series.countryCode, startAt: event.startAt, timezone: edition.timezone, ...opt("officialUrl", series.officialUrl),
    lottery: { ...opt("opensAt", edition.lotteryOpensAt), ...opt("closesAt", edition.lotteryClosesAt), ...opt("resultsAt", edition.lotteryResultsAt) },
    ...counts,
    ...(mins.length ? { minimumRange: { currency: event.currency, lowMinor: Math.min(...mins), highMinor: Math.max(...mins) } } : {}),
    otherEvents: idx.ds.events.filter((e) => e.editionId === edition.id && e.id !== event.id).map((e) => ({ eventSlug: e.slug, eventKind: e.kind })),
    otherEditions: idx.ds.editions.filter((e) => e.seriesId === series.id && e.id !== edition.id).sort((a, b) => a.year - b.year).map((e) => ({ year: e.year, status: e.status })),
    listings: rows.map((l) => toListingSummary(idx, l, now)),
    faq: [
      { q: "What is a charity spot?", a: "A place in the race held by a charity partner. Runners usually commit to a fundraising minimum; check each listing for the exact terms." },
      { q: "How current is this information?", a: "Each listing shows who last confirmed it and when. Anything not confirmed recently is labelled or hidden by default." },
      { q: "Where do I apply?", a: "Use the charity's own application link on the listing. Run for Good does not take applications." },
    ],
    alternativeWays: [
      { label: "Time qualifying", note: "Meet the race's published qualifying standard. Check the official site for current standards." },
      { label: "Public ballot", note: "Many races run a lottery; see the official site for dates." },
      { label: "Tour operators", note: "Some races sell entries through authorised travel packages." },
    ],
    isDemo: series.isDemo,
  };
}

export function raceIndex(idx: DatasetIndex, now: Iso): RaceIndexItem[] {
  const vis = visibleListings(idx, now);
  return [...idx.ds.series]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((s) => {
      const eds = idx.ds.editions.filter((e) => e.seriesId === s.id).sort((a, b) => a.year - b.year);
      const edIds = new Set(eds.map((e) => e.id));
      const rows = vis.filter((l) => edIds.has(ctxOf(idx, l).edition.id));
      return {
        seriesSlug: s.slug, name: s.name, city: s.city, countryCode: s.countryCode,
        editions: eds.map((e) => ({ year: e.year, status: e.status, startAt: e.startAt, eventSlugs: idx.ds.events.filter((ev) => ev.editionId === e.id).map((ev) => ev.slug) })),
        ...countsFor(rows, now),
      };
    });
}

function openCount(idx: DatasetIndex, charityId: string, now: Iso): number {
  return visibleListings(idx, now).filter((l) =>
    ctxOf(idx, l).charity.id === charityId && l.listingKind !== "official_roster_only" &&
    (l.applicationStatus === "accepting" || l.applicationStatus === "waitlist")).length;
}

export function charityCard(idx: DatasetIndex, charityId: string, now: Iso): CharityCard {
  const c = idx.charityById.get(charityId);
  if (!c) throw new Error(`Unknown charity ${charityId}`);
  return {
    slug: c.slug, name: c.name, size: c.size, causes: [...c.causes], identityVerified: c.identityVerified,
    officialPartnerVerified: c.officialPartnerVerified, openListingCount: openCount(idx, c.id, now), isDemo: c.isDemo,
  };
}

export function charityPageView(idx: DatasetIndex, slug: string, now: Iso): CharityPageView | undefined {
  const c = idx.charityBySlug.get(slug);
  if (!c) return undefined;
  const rows = visibleListings(idx, now).filter((l) => ctxOf(idx, l).charity.id === c.id).sort(byDeadlineThenId);
  return {
    ...charityCard(idx, c.id, now), mission: c.mission, ...opt("website", c.website),
    listings: rows.map((l) => toListingSummary(idx, l, now)),
  };
}
