// FROZEN CONTRACT (W0). Do not edit outside W0. Request changes via docs/requests/<ws>.jsonl
import { z } from "zod";

function en<const T extends readonly [string, ...string[]]>(v: T) {
  return { values: v, schema: z.enum(v) };
}

export const APPLICATION_STATUS = ["accepting", "waitlist", "paused", "closed", "filled"] as const;
export const INVENTORY_LEVEL = ["available", "limited", "unavailable", "unknown"] as const;
export const VERIFICATION_STATUS = ["unverified", "source_verified", "charity_confirmed", "admin_verified", "disputed"] as const;
export const FRESHNESS_STATUS = ["fresh", "aging", "stale", "expired"] as const; // DERIVED, never stored
export const LISTING_KIND = ["guaranteed_entry", "application_required", "interest_form", "official_roster_only"] as const;
export const SOURCE_TYPE = ["official_roster", "charity_confirmed", "admin_verified", "community_report", "demo_seed"] as const;
export const OUTCOME = ["outbound_clicked", "runner_reported_applied", "charity_acknowledged", "accepted", "rejected", "waitlisted", "withdrawn", "unknown"] as const;
export const RACE_EVENT_KIND = ["marathon", "half", "10k", "5k", "wheelchair", "virtual"] as const;
export const CAUSE = ["health", "youth", "education", "environment", "animals", "housing", "hunger", "disability", "veterans", "arts", "research", "community"] as const;
export const CHARITY_SIZE = ["small", "medium", "large"] as const;
export const CURRENCY = ["USD", "GBP", "EUR", "CAD", "AUD"] as const;
export const SHORTFALL_POLICY = ["charged_to_card", "none", "unknown"] as const;
export const ALERT_FREQUENCY = ["daily", "weekly"] as const;
export const ROLE = ["anon", "runner", "charity_member", "charity_owner", "moderator", "admin", "service"] as const;
export const REPORT_REASON = ["stale", "wrong_minimum", "wrong_deadline", "already_full", "not_a_real_partner", "scam_or_unsafe", "duplicate", "other"] as const;
export const REPORT_STATUS = ["open", "investigating", "resolved", "dismissed"] as const;
export const INQUIRY_STATUS = ["new", "contacted", "accepted", "declined", "withdrawn"] as const;
export const EDITION_STATUS = ["past", "current", "upcoming"] as const;
export const PARTNERSHIP_STATUS = ["unknown", "claimed", "official_partner_verified", "not_a_partner"] as const;
export const CHARITY_VERIFICATION = ["pending", "email_domain_match", "admin_verified", "rejected"] as const;
export const EMAIL_CATEGORY = ["transactional", "service", "subscription", "marketing", "manual_outreach"] as const;
export const SORT_KEY = ["deadline_asc", "minimum_asc", "freshness_desc", "availability"] as const;
export const VIEW_MODE = ["table", "cards"] as const;
export const LISTING_SIGNAL = ["contacted", "looks_open", "looks_closed"] as const;
export const FIT_REASON = ["WITHIN_BUDGET", "OVER_BUDGET", "DEADLINE_OK", "DEADLINE_RISK", "DEADLINE_PASSED", "GEOGRAPHY_MATCH", "GEOGRAPHY_MISMATCH", "LIABILITY_UNKNOWN", "LIABILITY_NONE", "COACHING_MATCH", "BEGINNER_OK", "EXPERIENCE_REQUIRED", "CAUSE_MATCH", "APPLICATIONS_UNKNOWN", "VERIFIED_RECENTLY", "STALE_DATA"] as const;
export const IMPORT_STATUS = ["staged", "reviewed", "committed", "rejected"] as const;
export const EXTRACTION_STATUS = ["pending_review", "approved", "rejected", "failed"] as const;
export const OUTREACH_STATUS = ["not_contacted", "drafted", "contacted", "replied", "listed", "declined"] as const;
export const MODERATION_ACTION = ["hide", "unhide", "mark_disputed", "clear_dispute", "soft_delete", "restore"] as const;
export const GUIDE_TOPIC = ["how-charity-spots-work", "fundraising-minimums", "after-the-lottery", "race-guide", "glossary", "faq"] as const;
export const LISTING_STATUS_ACTION = ["still_accepting", "filled", "closed", "paused"] as const;
export const DEDUPE_DECISION = ["merge", "keep_both", "dismiss"] as const;
export const ORGANIZER_CLAIM_STATUS = ["pending", "approved", "rejected"] as const;
export const EVENT_LOG_LEVEL = ["info", "warn", "error"] as const;

export const E = {
  applicationStatus: en(APPLICATION_STATUS), inventoryLevel: en(INVENTORY_LEVEL),
  verificationStatus: en(VERIFICATION_STATUS), freshnessStatus: en(FRESHNESS_STATUS),
  listingKind: en(LISTING_KIND), sourceType: en(SOURCE_TYPE), outcome: en(OUTCOME),
  raceEventKind: en(RACE_EVENT_KIND), cause: en(CAUSE), charitySize: en(CHARITY_SIZE),
  currency: en(CURRENCY), shortfallPolicy: en(SHORTFALL_POLICY), alertFrequency: en(ALERT_FREQUENCY),
  role: en(ROLE), reportReason: en(REPORT_REASON), reportStatus: en(REPORT_STATUS),
  inquiryStatus: en(INQUIRY_STATUS), editionStatus: en(EDITION_STATUS),
  partnershipStatus: en(PARTNERSHIP_STATUS), charityVerification: en(CHARITY_VERIFICATION),
  emailCategory: en(EMAIL_CATEGORY), sortKey: en(SORT_KEY), viewMode: en(VIEW_MODE),
  listingSignal: en(LISTING_SIGNAL), fitReason: en(FIT_REASON), importStatus: en(IMPORT_STATUS),
  extractionStatus: en(EXTRACTION_STATUS), outreachStatus: en(OUTREACH_STATUS),
  moderationAction: en(MODERATION_ACTION), guideTopic: en(GUIDE_TOPIC),
  listingStatusAction: en(LISTING_STATUS_ACTION), dedupeDecision: en(DEDUPE_DECISION),
  organizerClaimStatus: en(ORGANIZER_CLAIM_STATUS),
} as const;

export type ApplicationStatus = (typeof APPLICATION_STATUS)[number];
export type InventoryLevel = (typeof INVENTORY_LEVEL)[number];
export type VerificationStatus = (typeof VERIFICATION_STATUS)[number];
export type FreshnessStatus = (typeof FRESHNESS_STATUS)[number];
export type ListingKind = (typeof LISTING_KIND)[number];
export type SourceType = (typeof SOURCE_TYPE)[number];
export type Outcome = (typeof OUTCOME)[number];
export type RaceEventKind = (typeof RACE_EVENT_KIND)[number];
export type Cause = (typeof CAUSE)[number];
export type CharitySize = (typeof CHARITY_SIZE)[number];
export type Currency = (typeof CURRENCY)[number];
export type ShortfallPolicy = (typeof SHORTFALL_POLICY)[number];
export type AlertFrequency = (typeof ALERT_FREQUENCY)[number];
export type Role = (typeof ROLE)[number];
export type ReportReason = (typeof REPORT_REASON)[number];
export type ReportStatus = (typeof REPORT_STATUS)[number];
export type InquiryStatus = (typeof INQUIRY_STATUS)[number];
export type EditionStatus = (typeof EDITION_STATUS)[number];
export type PartnershipStatus = (typeof PARTNERSHIP_STATUS)[number];
export type CharityVerification = (typeof CHARITY_VERIFICATION)[number];
export type EmailCategory = (typeof EMAIL_CATEGORY)[number];
export type SortKey = (typeof SORT_KEY)[number];
export type ViewMode = (typeof VIEW_MODE)[number];
export type ListingSignal = (typeof LISTING_SIGNAL)[number];
export type FitReason = (typeof FIT_REASON)[number];
export type ImportStatus = (typeof IMPORT_STATUS)[number];
export type ExtractionStatus = (typeof EXTRACTION_STATUS)[number];
export type OutreachStatus = (typeof OUTREACH_STATUS)[number];
export type ModerationAction = (typeof MODERATION_ACTION)[number];
export type GuideTopic = (typeof GUIDE_TOPIC)[number];
export type ListingStatusAction = (typeof LISTING_STATUS_ACTION)[number];
export type DedupeDecision = (typeof DEDUPE_DECISION)[number];
export type OrganizerClaimStatus = (typeof ORGANIZER_CLAIM_STATUS)[number];
