import "server-only";
import { z } from "zod";
import * as C from "@/contract/commands";
import { listingQuerySchema } from "@/contract/query";
import type { OperationName } from "@/contract/operations";

/** getEmbedListings has no command schema in the contract; the embed route is public, so validate here. */
const embedListingsSchema = z.object({ charitySlug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/), maxItems: z.number().int().min(1).max(12).default(6) });

/** op -> zod schema. Ops with Void input are intentionally absent. */
export const COMMAND_SCHEMAS: Partial<Record<OperationName, z.ZodTypeAny>> = {
  searchListings: listingQuerySchema, getListing: C.getListingCommand, compareListings: C.compareCommand, getClosingSoon: C.limitCommand,
  getRacePage: C.racePageCommand, listCharities: C.listCharitiesCommand, getCharityPage: C.slugCommand, getGuide: C.guideCommand, getEmbedListings: embedListingsSchema,
  spotFinder: C.spotFinderCommand, planFundraising: C.plannerCommand, calcCost: C.costCommand,
  createAlert: C.createAlertCommand, confirmAlert: C.confirmAlertCommand, getAlertPrefs: C.tokenCommand, updateAlertPrefs: C.updateAlertPrefsCommand,
  unsubscribeAlert: C.tokenCommand, exportMyData: C.tokenCommand, deleteMyData: C.tokenCommand,
  saveListing: C.saveListingCommand, unsaveListing: C.saveListingCommand, savePreset: C.savePresetCommand, deletePreset: C.deleteByIdCommand,
  reportListing: C.reportListingCommand, recordOutbound: C.recordOutboundCommand, reportOutcome: C.reportOutcomeCommand, postSignal: C.postSignalCommand, createInquiry: C.createInquiryCommand,
  confirmListingByToken: C.confirmListingCommand, claimCharity: C.claimCharityCommand,
  listMyListings: C.statusFilterCommand, getMyListing: C.deleteByIdCommand, createListing: C.createListingCommand, updateListing: C.updateListingCommand,
  setListingStatus: C.setListingStatusCommand, deleteListing: C.deleteByIdCommand, inviteMember: C.inviteMemberCommand, listInquiries: C.statusFilterCommand,
  updateInquiryStatus: C.updateInquiryStatusCommand, saveTemplate: C.saveTemplateCommand, saveEmbedConfig: C.saveEmbedConfigCommand,
  stageImport: C.stageImportCommand, getImport: C.importIdCommand, commitImport: C.importIdCommand, extractFromUrl: C.extractFromUrlCommand, reviewExtraction: C.reviewExtractionCommand,
  adminListCharities: C.statusFilterCommand, adminVerifyCharity: C.adminVerifyCharityCommand, adminListReports: C.statusFilterCommand, adminResolveReport: C.adminResolveReportCommand,
  adminListListings: C.statusFilterCommand, adminModerateListing: C.adminModerateListingCommand, adminUpsertRace: C.adminUpsertRaceCommand,
  adminResolveDuplicate: C.adminResolveDuplicateCommand, adminResolveConflict: C.adminResolveConflictCommand, adminListAudit: C.statusFilterCommand,
  adminPreviewEmail: C.adminPreviewEmailCommand, adminUpsertOutreach: C.adminUpsertOutreachCommand, adminUpsertSource: C.adminUpsertSourceCommand,
  organizerClaim: C.organizerClaimCommand, adminDecideOrganizerClaim: C.adminDecideOrganizerClaimCommand, recordEvent: C.recordEventCommand,
};
