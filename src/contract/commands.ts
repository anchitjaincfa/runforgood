import { z } from "zod";
import { E } from "./enums";
import { listingQuerySchema } from "./query";

const money = z.number().int().nonnegative();
const slug = z.string().min(1).max(120).regex(/^[a-z0-9-]+$/);
const token = z.string().min(16).max(200);
const email = z.email().max(200);
export const POLICY_VERSION = "2026-10-05";
const consent = z.object({ policyVersion: z.string(), acceptedAt: z.iso.datetime() });

export const createAlertCommand = z.object({ email, query: listingQuerySchema.partial(), frequency: E.alertFrequency.schema, timezone: z.string().default("UTC"), consent, hp: z.string().max(0).optional() });
export const confirmAlertCommand = z.object({ token });
export const tokenCommand = z.object({ token });
export const updateAlertPrefsCommand = z.object({ token, frequency: E.alertFrequency.schema.optional(), query: listingQuerySchema.partial().optional(), quietHours: z.object({ startHour: z.number().int().min(0).max(23), endHour: z.number().int().min(0).max(23) }).optional(), timezone: z.string().optional() });

export const saveListingCommand = z.object({ listingId: z.string() });
export const savePresetCommand = z.object({ name: z.string().min(1).max(60), query: listingQuerySchema.partial() });
export const deleteByIdCommand = z.object({ id: z.string() });

export const reportListingCommand = z.object({ listingId: z.string(), reason: E.reportReason.schema, details: z.string().max(1000).optional(), reporterEmail: email.optional(), hp: z.string().max(0).optional() });
export const recordOutboundCommand = z.object({ listingId: z.string() });
export const reportOutcomeCommand = z.object({ listingId: z.string(), outcome: E.outcome.schema, note: z.string().max(300).optional() });
export const postSignalCommand = z.object({ listingId: z.string(), signal: E.listingSignal.schema });
export const createInquiryCommand = z.object({ listingId: z.string(), runnerName: z.string().min(1).max(80), runnerEmail: email, message: z.string().min(1).max(1000), consentShare: z.literal(true), hp: z.string().max(0).optional() });

export const confirmListingCommand = z.object({ token, status: E.listingStatusAction.schema, inventoryLevel: E.inventoryLevel.schema.optional(), deadlineAt: z.iso.datetime().optional() });

export const claimCharityCommand = z.object({ charityName: z.string().min(2).max(120), website: z.url(), contactEmail: email, einLike: z.string().regex(/^\d{2}-?\d{7}$/).optional(), mission: z.string().max(600).optional(), causes: z.array(E.cause.schema).max(4).default([]), size: E.charitySize.schema.default("small") });

export const listingInput = z.object({
  eventId: z.string(), listingKind: E.listingKind.schema,
  minimumMinor: money.optional(), currency: E.currency.schema, registrationFeeMinor: money.optional(),
  fundraisingIsLiability: z.boolean().optional(), shortfallPolicy: E.shortfallPolicy.schema.default("unknown"),
  deadlineAt: z.iso.datetime().optional(), applyUrl: z.url().optional(),
  applicationStatus: E.applicationStatus.schema, inventoryLevel: E.inventoryLevel.schema.default("unknown"),
  perks: z.array(z.string().max(120)).max(12).default([]), commitments: z.array(z.string().max(160)).max(12).default([]),
  coaching: z.boolean().default(false), experienceRequired: z.boolean().default(false),
  refund: z.string().max(300).optional(), transfer: z.string().max(300).optional(), deferral: z.string().max(300).optional(),
  minimumAge: z.number().int().min(0).max(100).optional(), residency: z.array(z.string()).default([]), trainingGeography: z.array(z.string()).default([]),
});
export const createListingCommand = listingInput;
export const updateListingCommand = z.object({ id: z.string(), patch: listingInput.partial() });
export const setListingStatusCommand = z.object({ id: z.string(), action: E.listingStatusAction.schema, deadlineAt: z.iso.datetime().optional() });

export const inviteMemberCommand = z.object({ email, role: z.enum(["charity_member", "charity_owner"]) });
export const updateInquiryStatusCommand = z.object({ id: z.string(), status: E.inquiryStatus.schema });
export const saveTemplateCommand = z.object({ id: z.string().optional(), name: z.string().min(1).max(60), body: z.string().min(1).max(1500) });
export const saveEmbedConfigCommand = z.object({ theme: z.enum(["light", "dark"]), maxItems: z.number().int().min(1).max(12) });
export const stageImportCommand = z.object({ csv: z.string().min(1).max(200_000) });
export const extractFromUrlCommand = z.object({ url: z.url() });
export const reviewExtractionCommand = z.object({ id: z.string(), decision: z.enum(["approve", "reject"]), edits: z.record(z.string(), z.string()).optional(), eventId: z.string().optional() });

export const adminVerifyCharityCommand = z.object({ charityId: z.string(), identityVerified: z.boolean(), officialPartnerVerified: z.boolean(), verification: E.charityVerification.schema, note: z.string().max(300).optional() });
export const adminResolveReportCommand = z.object({ id: z.string(), status: E.reportStatus.schema, note: z.string().max(500).optional() });
export const adminModerateListingCommand = z.object({ id: z.string(), action: E.moderationAction.schema, note: z.string().max(300).optional() });
export const adminUpsertRaceCommand = z.object({
  series: z.object({ slug, name: z.string().min(1), officialUrl: z.url().optional(), city: z.string(), countryCode: z.string().length(2) }),
  edition: z.object({ year: z.number().int().min(2000).max(2100), startAt: z.iso.datetime(), timezone: z.string(), lotteryOpensAt: z.iso.datetime().optional(), lotteryClosesAt: z.iso.datetime().optional(), lotteryResultsAt: z.iso.datetime().optional() }),
  events: z.array(z.object({ slug, kind: E.raceEventKind.schema, distanceM: z.number().int().positive(), currency: E.currency.schema })).min(1),
});
export const adminResolveDuplicateCommand = z.object({ id: z.string(), decision: E.dedupeDecision.schema });
export const adminResolveConflictCommand = z.object({ id: z.string(), chosenValue: z.string(), note: z.string().optional() });
export const adminUpsertOutreachCommand = z.object({ id: z.string().optional(), charityName: z.string().min(1), contactEmail: email.optional(), status: E.outreachStatus.schema, draft: z.string().max(2000).optional(), notes: z.string().max(1000).optional() });
export const adminUpsertSourceCommand = z.object({ domain: z.string().min(3).max(120), allowed: z.boolean() });
export const adminPreviewEmailCommand = z.object({ template: z.string() });
export const organizerClaimCommand = z.object({ seriesSlug: slug, contactEmail: email, role: z.string().max(80), note: z.string().max(500).optional() });
export const adminDecideOrganizerClaimCommand = z.object({ id: z.string(), status: z.enum(["approved", "rejected"]) });

export const spotFinderCommand = z.object({
  budgetMinor: money.optional(), currency: E.currency.schema.default("USD"), home: z.string().max(80).optional(),
  causes: z.array(E.cause.schema).default([]), beginner: z.boolean().default(false), wantsCoaching: z.boolean().default(false),
  maxDeadlineDays: z.number().int().min(1).max(365).optional(), race: z.array(z.string()).default([]),
});
export const plannerCommand = z.object({ listingId: z.string(), weeksAvailable: z.number().int().min(1).max(52), networkSize: z.number().int().min(1).max(2000).default(50), avgGiftMinor: money.default(5000) });
export const costCommand = z.object({ listingId: z.string(), travelMinor: money.optional(), raisedSoFarMinor: money.optional() });
export const compareCommand = z.object({ ids: z.array(z.string()).min(2).max(4) });
export const recordEventCommand = z.object({ name: z.string(), sessionId: z.string().max(64), props: z.record(z.string(), z.union([z.string().max(80), z.number(), z.boolean()])).default({}) });
export const getListingCommand = z.object({ slug });
export const slugCommand = z.object({ slug });
export const racePageCommand = z.object({ seriesSlug: slug, year: z.number().int(), eventSlug: slug });
export const limitCommand = z.object({ limit: z.number().int().min(1).max(50).default(10) });
export const statusFilterCommand = z.object({ status: z.string().optional(), cursor: z.string().optional(), limit: z.number().int().min(1).max(50).default(20) });
export const importIdCommand = z.object({ id: z.string() });
export const guideCommand = z.object({ slug });
export const listCharitiesCommand = z.object({ q: z.string().max(80).optional(), cursor: z.string().optional(), limit: z.number().int().min(1).max(50).default(20) });
export const decideClaimCommand = adminDecideOrganizerClaimCommand;
