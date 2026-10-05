// CANONICAL ROUTES. Components must import builders from here — no hand-typed paths.
import type { ListingQueryInput } from "./query";

export const ROUTES = {
  home: () => "/",
  spots: () => "/spots",
  spot: (listingSlug: string) => `/spots/${listingSlug}`,
  compare: (ids?: string[]) => (ids?.length ? `/compare?${ids.map((i) => `id=${encodeURIComponent(i)}`).join("&")}` : "/compare"),
  spotFinder: () => "/spot-finder",
  fundraisingPlanner: (listingSlug?: string) => (listingSlug ? `/fundraising-planner?listing=${listingSlug}` : "/fundraising-planner"),
  races: () => "/races",
  race: (seriesSlug: string, year: number, eventSlug: string) => `/races/${seriesSlug}/${year}/${eventSlug}`,
  charities: () => "/charities",
  charity: (slug: string) => `/charities/${slug}`,
  afterTheLottery: () => "/after-the-lottery",
  guides: () => "/guides",
  guide: (slug: string) => `/guides/${slug}`,
  alertConfirm: (token: string) => `/alerts/confirm/${token}`,
  alertManage: (token: string) => `/alerts/manage/${token}`,
  saved: () => "/saved",
  methodology: () => "/methodology",
  terms: () => "/terms",
  privacy: () => "/privacy",
  report: (listingSlug?: string) => (listingSlug ? `/report?listing=${listingSlug}` : "/report"),
  embed: (charitySlug: string) => `/embed/${charitySlug}`,
  charityClaim: () => "/charity/claim",
  confirmListing: (token: string) => `/charity/confirm/${token}`,
  dash: {
    listings: () => "/dashboard/charity/listings",
    listing: (id: string) => `/dashboard/charity/listings/${id}`,
    newListing: () => "/dashboard/charity/listings/new",
    inquiries: () => "/dashboard/charity/inquiries",
    analytics: () => "/dashboard/charity/analytics",
    embed: () => "/dashboard/charity/embed",
    import: () => "/dashboard/charity/import",
  },
  admin: {
    root: () => "/admin",
    charities: () => "/admin/charities", listings: () => "/admin/listings", reports: () => "/admin/reports", races: () => "/admin/races",
    duplicates: () => "/admin/duplicates", freshness: () => "/admin/freshness", audit: () => "/admin/audit", emails: () => "/admin/emails",
    outreach: () => "/admin/outreach", kpis: () => "/admin/kpis", triage: () => "/admin/triage", sources: () => "/admin/sources", conflicts: () => "/admin/conflicts",
  },
  organizerClaim: () => "/organizer/claim",
  signIn: () => "/sign-in",
  api: {
    listings: () => "/api/v1/listings", listing: (id: string) => `/api/v1/listings/${id}`, alerts: () => "/api/v1/alerts", reports: () => "/api/v1/reports",
    outcomes: () => "/api/v1/outcomes", health: () => "/api/v1/health", events: () => "/api/v1/events", confirmations: (token: string) => `/api/v1/charity-confirmations/${token}`,
    op: (name: string) => `/api/v1/op/${name}`,
  },
  feeds: { xml: () => "/feeds/spots.xml", ics: () => "/feeds/spots.ics" },
  sitemap: () => "/sitemap.xml", robots: () => "/robots.txt",
} as const;

/** Next.js route patterns that MUST exist as app routes (tripwire test checks the matrix against this). */
export const ROUTE_PATTERNS = [
  "/", "/spots", "/spots/[listingSlug]", "/compare", "/spot-finder", "/fundraising-planner", "/races", "/races/[seriesSlug]/[year]/[eventSlug]",
  "/charities", "/charities/[charitySlug]", "/after-the-lottery", "/guides", "/guides/[slug]", "/alerts/confirm/[token]", "/alerts/manage/[token]",
  "/saved", "/methodology", "/terms", "/privacy", "/report", "/embed/[charitySlug]", "/charity/claim", "/charity/confirm/[token]",
  "/dashboard/charity/listings", "/dashboard/charity/listings/[listingId]", "/dashboard/charity/listings/new", "/dashboard/charity/inquiries",
  "/dashboard/charity/analytics", "/dashboard/charity/embed", "/dashboard/charity/import",
  "/admin", "/admin/charities", "/admin/listings", "/admin/reports", "/admin/races", "/admin/duplicates", "/admin/freshness", "/admin/audit",
  "/admin/emails", "/admin/outreach", "/admin/kpis", "/admin/triage", "/admin/sources", "/admin/conflicts", "/organizer/claim", "/sign-in",
  "/api/v1/listings", "/api/v1/listings/[listingId]", "/api/v1/alerts", "/api/v1/reports", "/api/v1/outcomes", "/api/v1/health", "/api/v1/events",
  "/api/v1/charity-confirmations/[token]", "/api/v1/op/[name]", "/feeds/spots.xml", "/feeds/spots.ics", "/sitemap.xml", "/robots.txt",
] as const;

export type ListingsHrefInput = ListingQueryInput;
