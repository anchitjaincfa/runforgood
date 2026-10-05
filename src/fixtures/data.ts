// Deterministic fixture dataset. ALL charities are fictional ("Demo Charity …") and all rows is_demo=true.
// Real-race facts are limited to name/city/month; exact dates are illustrative ("verify on official site").
import type { FixtureDataset, CharityRow, ListingRow, RaceEditionRow, RaceEventRow, RaceSeriesRow, CharityProgramRow, EvidenceRow } from "../contract/models";
import type { Cause, Currency, ListingKind, ApplicationStatus, InventoryLevel, VerificationStatus } from "../contract/enums";

export const FIXTURE_NOW = "2026-10-05T12:00:00.000Z";
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const NOW = Date.parse(FIXTURE_NOW);
const ago = (d: number) => iso(NOW - d * DAY);
const ahead = (d: number) => iso(NOW + d * DAY);

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

type SeriesSpec = { slug: string; name: string; city: string; region?: string; countryCode: string; currency: Currency; tz: string; url: string; months: Record<number, string> };
// months: year -> ISO start
const SERIES: SeriesSpec[] = [
  { slug: "nyc-marathon", name: "New York City Marathon", city: "New York", region: "NY", countryCode: "US", currency: "USD", tz: "America/New_York", url: "https://www.nyrr.org", months: { 2026: "2026-11-01T14:00:00.000Z", 2027: "2027-11-07T14:00:00.000Z" } },
  { slug: "chicago-marathon", name: "Chicago Marathon", city: "Chicago", region: "IL", countryCode: "US", currency: "USD", tz: "America/Chicago", url: "https://www.chicagomarathon.com", months: { 2026: "2026-10-11T13:30:00.000Z", 2027: "2027-10-10T13:30:00.000Z" } },
  { slug: "boston-marathon", name: "Boston Marathon", city: "Boston", region: "MA", countryCode: "US", currency: "USD", tz: "America/New_York", url: "https://www.baa.org", months: { 2026: "2026-04-20T14:00:00.000Z", 2027: "2027-04-19T14:00:00.000Z" } },
  { slug: "london-marathon", name: "London Marathon", city: "London", countryCode: "GB", currency: "GBP", tz: "Europe/London", url: "https://www.londonmarathonevents.co.uk", months: { 2026: "2026-04-26T09:00:00.000Z", 2027: "2027-04-25T09:00:00.000Z" } },
  { slug: "berlin-marathon", name: "Berlin Marathon", city: "Berlin", countryCode: "DE", currency: "EUR", tz: "Europe/Berlin", url: "https://www.bmw-berlin-marathon.com", months: { 2026: "2026-09-27T07:15:00.000Z", 2027: "2027-09-26T07:15:00.000Z" } },
  { slug: "toronto-waterfront-marathon", name: "Toronto Waterfront Marathon", city: "Toronto", region: "ON", countryCode: "CA", currency: "CAD", tz: "America/Toronto", url: "https://www.torontowaterfrontmarathon.com", months: { 2026: "2026-10-18T12:00:00.000Z", 2027: "2027-10-17T12:00:00.000Z" } },
  { slug: "sydney-marathon", name: "Sydney Marathon", city: "Sydney", region: "NSW", countryCode: "AU", currency: "AUD", tz: "Australia/Sydney", url: "https://www.sydneymarathon.com", months: { 2026: "2026-08-30T20:00:00.000Z", 2027: "2027-08-29T20:00:00.000Z" } },
  { slug: "nyc-half", name: "NYC Half", city: "New York", region: "NY", countryCode: "US", currency: "USD", tz: "America/New_York", url: "https://www.nyrr.org", months: { 2027: "2027-03-21T12:00:00.000Z" } },
];

const GREEK = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho", "Sigma"];
const CAUSES: Cause[] = ["health", "youth", "education", "environment", "animals", "housing", "hunger", "disability", "veterans", "arts", "research", "community"];

export function buildDataset(): FixtureDataset {
  const r = rng(42);
  const series: RaceSeriesRow[] = []; const editions: RaceEditionRow[] = []; const events: RaceEventRow[] = [];
  for (const s of SERIES) {
    series.push({ id: `rs-${s.slug}`, slug: s.slug, name: s.name, officialUrl: s.url, city: s.city, region: s.region, countryCode: s.countryCode, blurb: `${s.name} in ${s.city}. Illustrative demo entry — month shown, confirm exact date and charity programme on the official site.`, isDemo: true });
    for (const [y, start] of Object.entries(s.months)) {
      const year = Number(y); const startMs = Date.parse(start);
      const status = startMs < NOW ? "past" : year === 2026 ? "current" : "upcoming";
      const edId = `ed-${s.slug}-${year}`;
      editions.push({ id: edId, seriesId: `rs-${s.slug}`, year, startAt: start, timezone: s.tz, status, lotteryOpensAt: iso(startMs - 330 * DAY), lotteryClosesAt: iso(startMs - 300 * DAY), lotteryResultsAt: iso(startMs - 270 * DAY) });
      const kinds = s.slug === "nyc-half" ? ["half"] : year === 2027 && s.slug === "nyc-marathon" ? ["marathon", "wheelchair"] : ["marathon", ...(r() > 0.6 ? ["half"] : [])];
      for (const k of kinds) events.push({ id: `ev-${s.slug}-${year}-${k}`, editionId: edId, slug: k, kind: k as RaceEventKindT, distanceM: k === "marathon" || k === "wheelchair" ? 42195 : 21097, startAt: start, currency: s.currency });
    }
  }
  const charities: CharityRow[] = GREEK.map((g, i) => ({
    id: `ch-${String(i + 1).padStart(2, "0")}`, slug: `demo-charity-${g.toLowerCase()}`, name: `Demo Charity ${g}`,
    mission: `Fictional demo organization #${i + 1} supporting ${CAUSES[i % CAUSES.length]} causes. Not a real charity.`,
    causes: [CAUSES[i % CAUSES.length], CAUSES[(i + 5) % CAUSES.length]], size: i % 3 === 0 ? "small" : i % 3 === 1 ? "medium" : "large",
    website: `https://demo-charity-${g.toLowerCase()}.example`, identityVerified: i % 4 !== 3, officialPartnerVerified: i % 4 === 0 || i % 4 === 1,
    verification: i % 4 === 3 ? "pending" : i % 4 === 2 ? "email_domain_match" : "admin_verified", isDemo: true,
    city: SERIES[i % SERIES.length].city, countryCode: SERIES[i % SERIES.length].countryCode,
  }));
  const programs: CharityProgramRow[] = []; const listings: ListingRow[] = []; const evidence: EvidenceRow[] = [];

  const kindsPool: ListingKind[] = ["guaranteed_entry", "application_required", "application_required", "interest_form", "official_roster_only"];
  const appPool: ApplicationStatus[] = ["accepting", "accepting", "accepting", "waitlist", "paused", "closed", "filled"];
  const invPool: InventoryLevel[] = ["available", "limited", "unknown", "unknown"];
  let n = 0;
  for (const ev of events) {
    const ed = editions.find((e) => e.id === ev.editionId)!; const sr = SERIES.find((s) => `rs-${s.slug}` === ed.seriesId)!;
    const count = ev.kind === "marathon" ? 6 : 2;
    for (let c = 0; c < count; c++) {
      const ch = charities[(n * 7 + c * 3) % charities.length];
      const pid = `pg-${ch.id}-${ed.id}`;
      if (!programs.some((p) => p.id === pid)) programs.push({ id: pid, charityId: ch.id, editionId: ed.id, officialProgramUrl: `${ch.website}/run-${ed.year}`, partnershipStatus: ch.officialPartnerVerified ? "official_partner_verified" : "claimed" });
      const kind = kindsPool[Math.floor(r() * kindsPool.length)];
      const roster = kind === "official_roster_only";
      const past = ed.status === "past";
      const app: ApplicationStatus = past ? "closed" : roster ? "paused" : appPool[Math.floor(r() * appPool.length)];
      const inv: InventoryLevel = roster ? "unknown" : past ? "unavailable" : invPool[Math.floor(r() * invPool.length)];
      const confirmedAgo = roster ? undefined : [2, 6, 11, 18, 27, 44][Math.floor(r() * 6)];
      const ver: VerificationStatus = roster ? "source_verified" : confirmedAgo !== undefined && ch.verification === "admin_verified" ? "charity_confirmed" : "unverified";
      const minMajor = [1000, 1500, 2000, 2500, 3000, 3500, 5000][Math.floor(r() * 7)];
      const id = `ls-${String(++n).padStart(3, "0")}`;
      listings.push({
        id, slug: `${sr.slug}-${ed.year}-${ev.slug}-${ch.slug.replace("demo-charity-", "")}`, programId: pid, eventId: ev.id, listingKind: kind,
        minimumMinor: roster ? undefined : minMajor * 100, currency: ev.currency, registrationFeeMinor: roster || r() > 0.5 ? undefined : 15000, fundraisingIsLiability: roster ? undefined : r() > 0.4,
        shortfallPolicy: roster ? "unknown" : r() > 0.5 ? "charged_to_card" : "unknown",
        deadlineAt: roster ? undefined : iso(Date.parse(ed.startAt) - [30, 45, 60, 90][Math.floor(r() * 4)] * DAY), applyUrl: roster ? undefined : `${ch.website}/apply`,
        applicationStatus: app, inventoryLevel: inv, verificationStatus: ver, lastConfirmedAt: confirmedAgo !== undefined ? ago(confirmedAgo) : undefined,
        perks: ["Team jersey", "Training plan", "Fundraising page"].slice(0, 1 + Math.floor(r() * 3)), commitments: ["Fundraise the minimum", "Attend one team event"].slice(0, 1 + Math.floor(r() * 2)),
        coaching: r() > 0.5, experienceRequired: r() > 0.7, refund: "Demo policy: confirm with charity", transfer: undefined, deferral: undefined,
        residency: [], trainingGeography: [], hidden: false, disputed: false, isDemo: true, createdAt: ago(60),
      });
      evidence.push({ id: `evd-${id}-min`, listingId: id, field: "minimum", valueHash: `h${n}`, sourceType: "demo_seed", observedAt: ago(5) });
    }
  }
  // ---- GOLDEN SCENARIOS (fixed ids; each exercises one engine/UI branch) ----
  const base = (over: Partial<ListingRow> & Pick<ListingRow, "id" | "slug">): ListingRow => {
    const ev = events.find((e) => e.id === "ev-nyc-marathon-2026-marathon")!; const ch = charities[0]; const pid = `pg-${ch.id}-${ev.editionId}`;
    if (!programs.some((p) => p.id === pid)) programs.push({ id: pid, charityId: ch.id, editionId: ev.editionId, officialProgramUrl: `${ch.website}/run-2026`, partnershipStatus: "official_partner_verified" });
    return { programId: pid, eventId: ev.id, listingKind: "application_required", minimumMinor: 250000, currency: "USD", fundraisingIsLiability: true, shortfallPolicy: "charged_to_card", deadlineAt: ahead(20), applyUrl: `${ch.website}/apply`, applicationStatus: "accepting", inventoryLevel: "available", verificationStatus: "charity_confirmed", lastConfirmedAt: ago(3), perks: ["Team jersey"], commitments: ["Fundraise the minimum"], coaching: true, experienceRequired: false, residency: [], trainingGeography: [], hidden: false, disputed: false, isDemo: true, createdAt: ago(40), ...over };
  };
  listings.push(
    base({ id: "gold-fresh-confirmed", slug: "gold-fresh-confirmed" }),
    base({ id: "gold-aging-limited", slug: "gold-aging-limited", inventoryLevel: "limited", lastConfirmedAt: ago(20) }),
    base({ id: "gold-stale-hidden", slug: "gold-stale-hidden", lastConfirmedAt: ago(45), verificationStatus: "unverified" }),
    base({ id: "gold-roster-unknown", slug: "gold-roster-unknown", listingKind: "official_roster_only", minimumMinor: undefined, applyUrl: undefined, applicationStatus: "paused", inventoryLevel: "unknown", verificationStatus: "source_verified", lastConfirmedAt: undefined, deadlineAt: undefined, fundraisingIsLiability: undefined, shortfallPolicy: "unknown" }),
    base({ id: "gold-disputed", slug: "gold-disputed", verificationStatus: "disputed", disputed: true }),
    base({ id: "gold-expired", slug: "gold-expired", deadlineAt: ago(2) }),
    base({ id: "gold-guaranteed-waitlist", slug: "gold-guaranteed-waitlist", listingKind: "guaranteed_entry", applicationStatus: "waitlist", inventoryLevel: "unavailable" }),
    base({ id: "gold-dst-boundary", slug: "gold-dst-boundary", deadlineAt: "2026-11-01T05:30:00.000Z" }),
  );
  // multi-currency pair: same charity in GBP and USD editions
  const lon = events.find((e) => e.id === "ev-london-marathon-2027-marathon")!; const ch2 = charities[1]; const pidL = `pg-${ch2.id}-${lon.editionId}`;
  if (!programs.some((p) => p.id === pidL)) programs.push({ id: pidL, charityId: ch2.id, editionId: lon.editionId, officialProgramUrl: `${ch2.website}/london`, partnershipStatus: "official_partner_verified" });
  listings.push(
    base({ id: "gold-currency-usd", slug: "gold-currency-usd", programId: `pg-${ch2.id}-ed-nyc-marathon-2026` }),
    base({ id: "gold-currency-gbp", slug: "gold-currency-gbp", programId: pidL, eventId: lon.id, currency: "GBP", minimumMinor: 200000 }),
  );
  if (!programs.some((p) => p.id === `pg-${ch2.id}-ed-nyc-marathon-2026`)) programs.push({ id: `pg-${ch2.id}-ed-nyc-marathon-2026`, charityId: ch2.id, editionId: "ed-nyc-marathon-2026", officialProgramUrl: `${ch2.website}/nyc`, partnershipStatus: "official_partner_verified" });
  return { series, editions, events, charities, programs, listings, evidence };
}
type RaceEventKindT = import("../contract/enums").RaceEventKind;

/** Ids the contract test and downstream agents rely on. */
export const GOLDEN = {
  freshConfirmed: "gold-fresh-confirmed", agingLimited: "gold-aging-limited", staleHidden: "gold-stale-hidden", rosterUnknown: "gold-roster-unknown",
  disputed: "gold-disputed", expired: "gold-expired", guaranteedWaitlist: "gold-guaranteed-waitlist", dstBoundary: "gold-dst-boundary",
  currencyUsd: "gold-currency-usd", currencyGbp: "gold-currency-gbp",
} as const;
