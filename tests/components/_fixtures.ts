import type { ListingDetail, ListingSummary } from "@/contract/read-models";

export const SUMMARY: ListingSummary = {
  id: "lst_1", slug: "demo-charity-a-boston-2027",
  race: { seriesSlug: "boston", name: "Boston Marathon", year: 2027, eventSlug: "marathon", eventKind: "marathon", city: "Boston", region: "MA", countryCode: "US", startAt: "2027-04-19T14:00:00Z", timezone: "America/New_York" },
  charity: { slug: "demo-charity-a", name: "Demo Charity A", size: "medium", causes: ["health"] },
  listingKind: "application_required", applicationStatus: "accepting", inventoryLevel: "limited",
  money: { currency: "USD", minimumMinor: 250000, registrationFeeMinor: 20000, fundraisingIsLiability: true },
  deadlineAt: "2026-11-03T22:00:00Z",
  capabilities: { coaching: true, experienceRequired: false },
  trust: { verificationStatus: "charity_confirmed", freshnessStatus: "fresh", label: "Demo · Confirmed by charity · 3d ago", lastConfirmedAt: "2026-10-01T00:00:00Z" },
  isDemo: true,
};
export const UNKNOWN_SUMMARY: ListingSummary = {
  ...SUMMARY, id: "lst_2", slug: "demo-charity-b", listingKind: "official_roster_only", applicationStatus: "closed", inventoryLevel: "unknown",
  money: { currency: "GBP" }, deadlineAt: undefined,
  trust: { verificationStatus: "unverified", freshnessStatus: "aging", label: "Partner listed; current applications unknown" }, isDemo: false,
};
export const DETAIL: ListingDetail = {
  ...SUMMARY, charityMission: "Fictional mission", perks: [], commitments: [],
  policies: { shortfall: "charged_to_card", refund: "No refunds" },
  constraints: { minimumAge: 18 },
  application: { applyUrl: "https://example.org/apply", applyAllowed: true },
  evidence: [{ field: "minimum", sourceType: "charity_confirmed", sourceUrl: "https://example.org/src", observedAt: "2026-10-01T00:00:00Z" }],
  communitySignals: { contacted: 3, looksOpen: 2, looksClosed: 1 }, alternatives: [],
};
export const BLOCKED_DETAIL: ListingDetail = {
  ...DETAIL, application: { applyUrl: "https://example.org/apply", applyAllowed: false, blockedReason: "Applications closed on the charity's site." },
};
