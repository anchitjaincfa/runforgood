// Raw domain rows (what Supabase stores and fixtures hold). UI NEVER consumes these; UI consumes read-models.
import type {
  ApplicationStatus, InventoryLevel, VerificationStatus, ListingKind, SourceType, RaceEventKind, Cause, CharitySize,
  Currency, ShortfallPolicy, EditionStatus, PartnershipStatus, CharityVerification,
} from "./enums";
import type { Iso } from "./ids";

export type RaceSeriesRow = { id: string; slug: string; name: string; officialUrl?: string; city: string; region?: string; countryCode: string; blurb: string; isDemo: boolean };
export type RaceEditionRow = { id: string; seriesId: string; year: number; startAt: Iso; timezone: string; status: EditionStatus; lotteryOpensAt?: Iso; lotteryClosesAt?: Iso; lotteryResultsAt?: Iso };
export type RaceEventRow = { id: string; editionId: string; slug: string; kind: RaceEventKind; distanceM: number; startAt: Iso; currency: Currency };
export type CharityRow = {
  id: string; slug: string; name: string; mission: string; causes: Cause[]; size: CharitySize; website?: string;
  identityVerified: boolean; officialPartnerVerified: boolean; verification: CharityVerification; isDemo: boolean;
  city?: string; countryCode?: string;
};
export type CharityProgramRow = { id: string; charityId: string; editionId: string; officialProgramUrl?: string; partnershipStatus: PartnershipStatus };
export type ListingRow = {
  id: string; slug: string; programId: string; eventId: string; listingKind: ListingKind;
  minimumMinor?: number; currency: Currency; registrationFeeMinor?: number; fundraisingIsLiability?: boolean; shortfallPolicy: ShortfallPolicy;
  deadlineAt?: Iso; applyUrl?: string; applicationStatus: ApplicationStatus; inventoryLevel: InventoryLevel;
  verificationStatus: VerificationStatus; lastConfirmedAt?: Iso; perks: string[]; commitments: string[];
  coaching: boolean; experienceRequired: boolean; refund?: string; transfer?: string; deferral?: string;
  minimumAge?: number; residency: string[]; trainingGeography: string[];
  hidden: boolean; disputed: boolean; softDeletedAt?: Iso; isDemo: boolean; createdAt: Iso;
};
export type EvidenceRow = { id: string; listingId: string; field: string; valueHash: string; sourceType: SourceType; sourceUrl?: string; assertedBy?: string; observedAt: Iso; expiresAt?: Iso };

export type FixtureDataset = {
  series: RaceSeriesRow[]; editions: RaceEditionRow[]; events: RaceEventRow[]; charities: CharityRow[];
  programs: CharityProgramRow[]; listings: ListingRow[]; evidence: EvidenceRow[];
};
