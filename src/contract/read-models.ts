import type {
  ApplicationStatus, InventoryLevel, VerificationStatus, FreshnessStatus, ListingKind, SourceType, RaceEventKind,
  Cause, CharitySize, Currency, ShortfallPolicy, FitReason, EditionStatus, ReportReason, ReportStatus, InquiryStatus,
  Outcome, ListingSignal, ImportStatus, ExtractionStatus, OutreachStatus, PartnershipStatus, CharityVerification,
  EmailCategory, AlertFrequency, Role, GuideTopic,
} from "./enums";
import type { Iso, IsoDate, Minor } from "./ids";

export type Page<T> = { items: T[]; nextCursor?: string; totalEstimate?: number };

export type ListingSummary = {
  id: string;
  slug: string;
  race: { seriesSlug: string; name: string; year: number; eventSlug: string; eventKind: RaceEventKind; city: string; region?: string; countryCode: string; startAt: Iso; timezone: string };
  charity: { slug: string; name: string; size: CharitySize; causes: Cause[] };
  listingKind: ListingKind;
  applicationStatus: ApplicationStatus;
  inventoryLevel: InventoryLevel;
  money: { currency: Currency; minimumMinor?: Minor; registrationFeeMinor?: Minor; fundraisingIsLiability?: boolean };
  deadlineAt?: Iso;
  capabilities: { coaching: boolean; experienceRequired: boolean };
  trust: { verificationStatus: VerificationStatus; freshnessStatus: FreshnessStatus; label: string; lastConfirmedAt?: Iso };
  isDemo: boolean;
};

export type EvidenceView = { field: string; sourceType: SourceType; sourceUrl?: string; assertedBy?: string; observedAt: Iso; expiresAt?: Iso };

export type ListingDetail = ListingSummary & {
  charityMission: string;
  perks: string[];
  commitments: string[];
  policies: { shortfall?: ShortfallPolicy; refund?: string; transfer?: string; deferral?: string };
  constraints: { minimumAge?: number; residency?: string[]; trainingGeography?: string[] };
  application: { applyUrl?: string; applyAllowed: boolean; blockedReason?: string };
  evidence: EvidenceView[];
  communitySignals: { contacted: number; looksOpen: number; looksClosed: number };
  alternatives: { label: string; url?: string }[]; // registration alternatives (informational)
};

export type CountersView = { confirmedAcceptingCount: number; unknownPartnerCount: number; demoCount: number; charityCount: number; raceCount: number; soonestDeadlineAt?: Iso };

export type RaceIndexItem = { seriesSlug: string; name: string; city: string; countryCode: string; editions: { year: number; status: EditionStatus; startAt: Iso; eventSlugs: string[]; events: { eventId: string; slug: string; kind: RaceEventKind }[] }[]; confirmedAcceptingCount: number; unknownPartnerCount: number };
export type RacePageView = {
  seriesSlug: string; name: string; year: number; eventSlug: string; eventKind: RaceEventKind; city: string; countryCode: string;
  startAt: Iso; timezone: string; officialUrl?: string;
  lottery: { opensAt?: Iso; closesAt?: Iso; resultsAt?: Iso };
  confirmedAcceptingCount: number; unknownPartnerCount: number;
  minimumRange?: { currency: Currency; lowMinor: Minor; highMinor: Minor };
  otherEvents: { eventSlug: string; eventKind: RaceEventKind }[];
  otherEditions: { year: number; status: EditionStatus }[];
  listings: ListingSummary[];
  faq: { q: string; a: string }[];
  alternativeWays: { label: string; note: string }[];
  isDemo: boolean;
};
export type CharityCard = { slug: string; name: string; size: CharitySize; causes: Cause[]; identityVerified: boolean; officialPartnerVerified: boolean; openListingCount: number; isDemo: boolean };
export type CharityPageView = CharityCard & { mission: string; website?: string; listings: ListingSummary[]; pastResults?: { year: number; raisedMinor: Minor; currency: Currency; label: string }[] };

export type FitResult = { listing: ListingSummary; score: number; reasons: FitReason[]; explanation: string[] };
export type PlannerOutput = { weeklyTargetMinor: Minor; weeks: number; currency: Currency; asks: { week: number; action: string; targetMinor: Minor }[]; templates: { channel: "email" | "text" | "social"; subject?: string; body: string }[]; progressPage: { slug: string; headline: string; goalMinor: Minor; raisedMinor: Minor; isMock: true } };
export type CostExposure = { currency: Currency; minimumMinor?: Minor; registrationFeeMinor?: Minor; travelMinor?: Minor; bestCaseMinor?: Minor; worstCaseMinor?: Minor; unknowns: string[] };
export type AfterLotteryView = { headline: string; steps: { title: string; body: string }[]; closingSoon: ListingSummary[]; counters: CountersView };

export type AlertPrefs = { id: string; email: string; query: Record<string, unknown>; frequency: AlertFrequency; confirmedAt?: Iso; quietHours?: { startHour: number; endHour: number }; timezone: string; history: { sentAt: Iso; category: EmailCategory; reason: string }[] };
export type SavedPreset = { id: string; name: string; query: Record<string, unknown>; createdAt: Iso };
export type MyDataExport = { generatedAt: Iso; alerts: AlertPrefs[]; savedListingIds: string[]; presets: SavedPreset[]; outcomes: { listingId: string; outcome: Outcome; at: Iso }[] };

export type ReportView = { id: string; listingId: string; listingSlug: string; reason: ReportReason; status: ReportStatus; details?: string; createdAt: Iso; resolutionNote?: string };
export type InquiryView = { id: string; listingId: string; listingSlug: string; runnerName: string; runnerEmail: string; message: string; status: InquiryStatus; createdAt: Iso };
export type MessageTemplate = { id: string; name: string; body: string };
export type CharityAnalytics = { views: number; saves: number; outboundClicks: number; inquiries: number; outcomesReported: number; filledCount: number; conversion: number; byListing: { listingId: string; slug: string; views: number; clicks: number }[] };
export type EmbedConfig = { charitySlug: string; theme: "light" | "dark"; maxItems: number; snippet: string };
export type MemberView = { userId: string; email: string; role: Role; invitedAt?: Iso; acceptedAt?: Iso };
export type MyCharity = CharityCard & { verification: CharityVerification; partnership: PartnershipStatus; members: MemberView[] };

export type ImportRow = { rowNumber: number; listing: Record<string, unknown>; errors: string[]; warnings: string[] };
export type ImportView = { id: string; status: ImportStatus; rows: ImportRow[]; createdAt: Iso };
export type ExtractionField = { field: string; value: string; excerpt: string; confidence: number };
export type ExtractionView = { id: string; sourceUrl: string; status: ExtractionStatus; fields: ExtractionField[]; sourceHash: string; method: "deterministic" | "llm"; createdAt: Iso };

export type AdminCharityRow = CharityCard & { id: string; verification: CharityVerification; partnership: PartnershipStatus; ownerEmail?: string; createdAt: Iso };
export type AdminListingRow = ListingSummary & { hidden: boolean; disputed: boolean; softDeleted: boolean; reportCount: number; decisionTrace: string[] };
export type DuplicateView = { id: string; a: ListingSummary; b: ListingSummary; similarity: number; reasons: string[] };
export type EvidenceConflictView = { id: string; listingId: string; field: string; values: { value: string; sourceType: SourceType; observedAt: Iso }[] };
export type FreshnessAuditRow = { listingId: string; slug: string; charityName: string; lastConfirmedAt?: Iso; freshness: FreshnessStatus; daysSince?: number };
export type AuditEntry = { id: string; at: Iso; actor: string; action: string; target: string; detail?: string };
export type EmailPreview = { template: string; category: EmailCategory; subject: string; text: string; html: string };
export type OutreachView = { id: string; charityName: string; contactEmail?: string; status: OutreachStatus; draft?: string; notes?: string; updatedAt: Iso };
export type SourceView = { id: string; domain: string; allowed: boolean; robotsOk?: boolean; lastCheckedAt?: Iso; lastHash?: string; changed?: boolean };
export type TriageItem = { id: string; kind: "changed_minimum" | "missing_deadline" | "currency_conflict" | "duplicate" | "source_inaccessible" | "source_changed"; listingId?: string; detail: string };
export type KpiView = {
  verifiedCoveragePct: number; medianConfirmationAgeDays: number; outboundCtrPct: number; reportRatePct: number;
  alertOptInCount: number; unsubscribeCount: number; charityResponseHours: number; accuracyAuditPct?: number;
  liveModeGuardrail: { requiredListings: number; haveListings: number; requiredEditions: number; haveEditions: number; auditPassPct: number; auditRequiredPct: number; medianAgeDays: number; maxMedianAgeDays: number; pass: boolean };
};
export type OrganizerClaimView = { id: string; seriesSlug: string; contactEmail: string; status: string; createdAt: Iso };
export type HealthView = { status: "ok" | "degraded"; mode: "demo" | "live"; adapter: "fixture" | "supabase"; commit?: string; time: Iso };
export type GuideView = { slug: string; topic: GuideTopic; title: string; description: string; updatedAt: IsoDate; sections: { heading: string; body: string }[]; faq: { q: string; a: string }[] };
export type FeedItem = { listing: ListingSummary; updatedAt: Iso };
