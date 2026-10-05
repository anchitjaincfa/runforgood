// OPERATION INVENTORY (single source). Every feature maps to operations here. Repo interface is DERIVED from OperationMap,
// so adding a repo method without an entry (or vice versa) is a compile error.
import type { z } from "zod";
import type * as C from "./commands";
import type * as R from "./read-models";
import type { ListingQuery } from "./query";
import type { Role } from "./enums";

type O<S extends z.ZodTypeAny> = z.output<S>;
type Void = Record<string, never>;

export type OperationMap = {
  // ---- public reads
  searchListings: { input: ListingQuery; output: R.Page<R.ListingSummary> };
  getListing: { input: O<typeof C.getListingCommand>; output: R.ListingDetail };
  compareListings: { input: O<typeof C.compareCommand>; output: R.ListingDetail[] };
  getClosingSoon: { input: O<typeof C.limitCommand>; output: R.ListingSummary[] };
  getCounters: { input: Void; output: R.CountersView };
  listRaces: { input: Void; output: R.RaceIndexItem[] };
  getRacePage: { input: O<typeof C.racePageCommand>; output: R.RacePageView };
  listCharities: { input: O<typeof C.listCharitiesCommand>; output: R.Page<R.CharityCard> };
  getCharityPage: { input: O<typeof C.slugCommand>; output: R.CharityPageView };
  getAfterLottery: { input: Void; output: R.AfterLotteryView };
  getGuide: { input: O<typeof C.guideCommand>; output: R.GuideView };
  listGuides: { input: Void; output: R.GuideView[] };
  getFeedListings: { input: Void; output: R.FeedItem[] }; // NON-DEMO only
  getEmbedListings: { input: { charitySlug: string; maxItems: number }; output: R.ListingSummary[] }; // NON-DEMO + demo flagged
  // ---- runner guidance
  spotFinder: { input: O<typeof C.spotFinderCommand>; output: R.FitResult[] };
  planFundraising: { input: O<typeof C.plannerCommand>; output: R.PlannerOutput };
  calcCost: { input: O<typeof C.costCommand>; output: R.CostExposure };
  // ---- runner mutations / alerts / saved
  createAlert: { input: O<typeof C.createAlertCommand>; output: { id: string; confirmationSent: boolean } };
  confirmAlert: { input: O<typeof C.confirmAlertCommand>; output: { id: string } };
  getAlertPrefs: { input: O<typeof C.tokenCommand>; output: R.AlertPrefs };
  updateAlertPrefs: { input: O<typeof C.updateAlertPrefsCommand>; output: R.AlertPrefs };
  unsubscribeAlert: { input: O<typeof C.tokenCommand>; output: { unsubscribed: true } };
  exportMyData: { input: O<typeof C.tokenCommand>; output: R.MyDataExport };
  deleteMyData: { input: O<typeof C.tokenCommand>; output: { deleted: true } };
  saveListing: { input: O<typeof C.saveListingCommand>; output: { saved: true } };
  unsaveListing: { input: O<typeof C.saveListingCommand>; output: { saved: false } };
  listSavedListings: { input: Void; output: R.ListingSummary[] };
  savePreset: { input: O<typeof C.savePresetCommand>; output: R.SavedPreset };
  deletePreset: { input: O<typeof C.deleteByIdCommand>; output: { deleted: true } };
  listPresets: { input: Void; output: R.SavedPreset[] };
  reportListing: { input: O<typeof C.reportListingCommand>; output: { id: string } };
  recordOutbound: { input: O<typeof C.recordOutboundCommand>; output: { applyUrl: string } };
  reportOutcome: { input: O<typeof C.reportOutcomeCommand>; output: { recorded: true } };
  postSignal: { input: O<typeof C.postSignalCommand>; output: { recorded: true } };
  createInquiry: { input: O<typeof C.createInquiryCommand>; output: { id: string } };
  // ---- charity workspace
  confirmListingByToken: { input: O<typeof C.confirmListingCommand>; output: { listingId: string; applicationStatus: string } };
  claimCharity: { input: O<typeof C.claimCharityCommand>; output: { charityId: string; verification: string } };
  getMyCharity: { input: Void; output: R.MyCharity };
  listMyListings: { input: O<typeof C.statusFilterCommand>; output: R.Page<R.AdminListingRow> };
  getMyListing: { input: O<typeof C.deleteByIdCommand>; output: R.ListingDetail };
  createListing: { input: O<typeof C.createListingCommand>; output: { id: string; slug: string } };
  updateListing: { input: O<typeof C.updateListingCommand>; output: { id: string } };
  setListingStatus: { input: O<typeof C.setListingStatusCommand>; output: { id: string; applicationStatus: string } };
  deleteListing: { input: O<typeof C.deleteByIdCommand>; output: { deleted: true } };
  inviteMember: { input: O<typeof C.inviteMemberCommand>; output: { invited: true } };
  listInquiries: { input: O<typeof C.statusFilterCommand>; output: R.Page<R.InquiryView> };
  updateInquiryStatus: { input: O<typeof C.updateInquiryStatusCommand>; output: { id: string } };
  listTemplates: { input: Void; output: R.MessageTemplate[] };
  saveTemplate: { input: O<typeof C.saveTemplateCommand>; output: R.MessageTemplate };
  getCharityAnalytics: { input: Void; output: R.CharityAnalytics };
  getEmbedConfig: { input: Void; output: R.EmbedConfig };
  saveEmbedConfig: { input: O<typeof C.saveEmbedConfigCommand>; output: R.EmbedConfig };
  stageImport: { input: O<typeof C.stageImportCommand>; output: R.ImportView };
  getImport: { input: O<typeof C.importIdCommand>; output: R.ImportView };
  commitImport: { input: O<typeof C.importIdCommand>; output: { created: number } };
  extractFromUrl: { input: O<typeof C.extractFromUrlCommand>; output: R.ExtractionView };
  reviewExtraction: { input: O<typeof C.reviewExtractionCommand>; output: { listingId?: string } };
  // ---- admin / organizer
  adminListCharities: { input: O<typeof C.statusFilterCommand>; output: R.Page<R.AdminCharityRow> };
  adminVerifyCharity: { input: O<typeof C.adminVerifyCharityCommand>; output: { charityId: string } };
  adminListReports: { input: O<typeof C.statusFilterCommand>; output: R.Page<R.ReportView> };
  adminResolveReport: { input: O<typeof C.adminResolveReportCommand>; output: { id: string } };
  adminListListings: { input: O<typeof C.statusFilterCommand>; output: R.Page<R.AdminListingRow> };
  adminModerateListing: { input: O<typeof C.adminModerateListingCommand>; output: { id: string } };
  adminListRaces: { input: Void; output: R.RaceIndexItem[] };
  adminUpsertRace: { input: O<typeof C.adminUpsertRaceCommand>; output: { seriesSlug: string } };
  adminListDuplicates: { input: Void; output: R.DuplicateView[] };
  adminResolveDuplicate: { input: O<typeof C.adminResolveDuplicateCommand>; output: { id: string } };
  adminListConflicts: { input: Void; output: R.EvidenceConflictView[] };
  adminResolveConflict: { input: O<typeof C.adminResolveConflictCommand>; output: { id: string } };
  adminFreshnessAudit: { input: Void; output: R.FreshnessAuditRow[] };
  adminListAudit: { input: O<typeof C.statusFilterCommand>; output: R.Page<R.AuditEntry> };
  adminPreviewEmail: { input: O<typeof C.adminPreviewEmailCommand>; output: R.EmailPreview };
  adminListOutreach: { input: Void; output: R.OutreachView[] };
  adminUpsertOutreach: { input: O<typeof C.adminUpsertOutreachCommand>; output: R.OutreachView };
  adminListSources: { input: Void; output: R.SourceView[] };
  adminUpsertSource: { input: O<typeof C.adminUpsertSourceCommand>; output: R.SourceView };
  adminListTriage: { input: Void; output: R.TriageItem[] };
  adminGetKpis: { input: Void; output: R.KpiView };
  organizerClaim: { input: O<typeof C.organizerClaimCommand>; output: { id: string } };
  adminListOrganizerClaims: { input: Void; output: R.OrganizerClaimView[] };
  adminDecideOrganizerClaim: { input: O<typeof C.adminDecideOrganizerClaimCommand>; output: { id: string } };
  // ---- system
  getHealth: { input: Void; output: R.HealthView };
  recordEvent: { input: O<typeof C.recordEventCommand>; output: { recorded: true } };
  runDailyJobs: { input: Void; output: { alertsQueued: number; remindersQueued: number; hidden: number } };
  dispatchOutbox: { input: Void; output: { sent: number; skipped: number } };
};
export type OperationName = keyof OperationMap;

export type OpMeta = {
  kind: "read" | "write";
  roles: Role[]; // who may call; "anon" implies everyone
  preview: "real" | "simulated"; // preview deploy: reads real fixtures; writes simulated unless "real" (pure computation)
  feature: string; // FEATURES id
  event?: string; // analytics event name (contract/analytics.ts)
};
const ANY: Role[] = ["anon", "runner", "charity_member", "charity_owner", "moderator", "admin", "service"];
const CHARITY: Role[] = ["charity_member", "charity_owner", "admin"];
const OWNER: Role[] = ["charity_owner", "admin"];
const STAFF: Role[] = ["moderator", "admin"];
const ADMIN: Role[] = ["admin"];
const SERVICE: Role[] = ["service", "admin"];
const R_: (f: string, e?: string) => OpMeta = (feature, event) => ({ kind: "read", roles: ANY, preview: "real", feature, event });
const W_: (roles: Role[], feature: string, event?: string) => OpMeta = (roles, feature, event) => ({ kind: "write", roles, preview: "simulated", feature, event });
const RR: (roles: Role[], feature: string) => OpMeta = (roles, feature) => ({ kind: "read", roles, preview: "real", feature });

export const OPERATIONS: Record<OperationName, OpMeta> = {
  searchListings: R_("board", "board_viewed"), getListing: R_("listing-detail", "listing_viewed"), compareListings: R_("compare", "compare_used"),
  getClosingSoon: R_("home"), getCounters: R_("home"), listRaces: R_("race-pages"), getRacePage: R_("race-pages", "race_viewed"),
  listCharities: R_("charity-pages"), getCharityPage: R_("charity-pages", "charity_viewed"), getAfterLottery: R_("after-lottery"),
  getGuide: R_("guides"), listGuides: R_("guides"), getFeedListings: R_("feeds"), getEmbedListings: R_("embed-widget"),
  spotFinder: R_("spot-finder", "finder_completed"), planFundraising: R_("fundraising-planner", "planner_used"), calcCost: R_("cost-calculator", "cost_calculated"),
  createAlert: W_(ANY, "alerts", "alert_requested"), confirmAlert: W_(ANY, "alerts", "alert_confirmed"), getAlertPrefs: R_("alerts"), updateAlertPrefs: W_(ANY, "alerts"),
  unsubscribeAlert: W_(ANY, "alerts", "alert_unsubscribed"), exportMyData: R_("privacy-export-delete"), deleteMyData: W_(ANY, "privacy-export-delete"),
  saveListing: W_(ANY, "saved-listings", "listing_saved"), unsaveListing: W_(ANY, "saved-listings"), listSavedListings: R_("saved-listings"),
  savePreset: W_(ANY, "saved-presets", "preset_saved"), deletePreset: W_(ANY, "saved-presets"), listPresets: R_("saved-presets"),
  reportListing: W_(ANY, "report-problem", "report_submitted"), recordOutbound: W_(ANY, "apply-handoff", "outbound_clicked"),
  reportOutcome: W_(ANY, "outcome-loop", "outcome_reported"), postSignal: W_(ANY, "community-signals", "signal_posted"), createInquiry: W_(ANY, "inquiry", "inquiry_submitted"),
  confirmListingByToken: W_(ANY, "charity-confirm", "listing_confirmed"), claimCharity: W_(ANY, "charity-claim", "charity_claimed"),
  getMyCharity: RR(CHARITY, "charity-dashboard"), listMyListings: RR(CHARITY, "charity-listings"), getMyListing: RR(CHARITY, "charity-listings"),
  createListing: W_(CHARITY, "charity-listings", "listing_created"), updateListing: W_(CHARITY, "charity-listings"), setListingStatus: W_(CHARITY, "charity-listings"),
  deleteListing: W_(OWNER, "charity-listings"), inviteMember: W_(OWNER, "charity-members"), listInquiries: RR(CHARITY, "charity-inquiries"),
  updateInquiryStatus: W_(CHARITY, "charity-inquiries"), listTemplates: RR(CHARITY, "charity-templates"), saveTemplate: W_(CHARITY, "charity-templates"),
  getCharityAnalytics: RR(CHARITY, "charity-analytics"), getEmbedConfig: RR(CHARITY, "embed-widget"), saveEmbedConfig: W_(CHARITY, "embed-widget"),
  stageImport: W_(CHARITY, "csv-import"), getImport: RR(CHARITY, "csv-import"), commitImport: W_(CHARITY, "csv-import"),
  extractFromUrl: W_([...CHARITY, ...STAFF], "assisted-extraction"), reviewExtraction: W_([...CHARITY, ...STAFF], "assisted-extraction"),
  adminListCharities: RR(STAFF, "admin-charities"), adminVerifyCharity: W_(STAFF, "admin-charities"), adminListReports: RR(STAFF, "admin-reports"),
  adminResolveReport: W_(STAFF, "admin-reports"), adminListListings: RR(STAFF, "admin-listings"), adminModerateListing: W_(STAFF, "admin-listings"),
  adminListRaces: RR(STAFF, "admin-races"), adminUpsertRace: W_(ADMIN, "admin-races"), adminListDuplicates: RR(STAFF, "admin-duplicates"),
  adminResolveDuplicate: W_(STAFF, "admin-duplicates"), adminListConflicts: RR(STAFF, "trust-ops"), adminResolveConflict: W_(STAFF, "trust-ops"),
  adminFreshnessAudit: RR(STAFF, "admin-freshness"), adminListAudit: RR(ADMIN, "admin-audit"), adminPreviewEmail: RR(STAFF, "admin-emails"),
  adminListOutreach: RR(STAFF, "admin-outreach"), adminUpsertOutreach: W_(STAFF, "admin-outreach"), adminListSources: RR(STAFF, "source-monitoring"),
  adminUpsertSource: W_(ADMIN, "source-monitoring"), adminListTriage: RR(STAFF, "intake-triage"), adminGetKpis: RR(STAFF, "admin-kpis"),
  organizerClaim: W_(ANY, "organizer-claim"), adminListOrganizerClaims: RR(STAFF, "organizer-claim"), adminDecideOrganizerClaim: W_(ADMIN, "organizer-claim"),
  getHealth: R_("health"), recordEvent: W_(ANY, "analytics"), runDailyJobs: W_(SERVICE, "email-jobs"), dispatchOutbox: W_(SERVICE, "email-jobs"),
};
