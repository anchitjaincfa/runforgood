import "server-only";
import type { Repo } from "@/contract/repo";
import type { AdminCharityRow, AuditEntry, OrganizerClaimView, OutreachView, SourceView } from "@/contract/read-models";
import { EMAIL_TEMPLATES } from "@/contract/email";
import { ok } from "@/contract/result";
import * as E from "@/lib/engine";
import { analyticsCounts, track } from "@/lib/server/analytics";
import { notFound } from "@/lib/server/errors";
import { daysAgo, loadState, mutate, pushBounded, reportViews, toAdminRow, toPage, type State } from "./shared";
import { alertTokenFor, confirmTokenFor, shortHash } from "./tokens";

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "charity";

function charityRows(st: State): AdminCharityRow[] {
  const rows = st.ds.charities.map((c): AdminCharityRow => ({
    ...E.charityCard(st.idx, c.id, st.now), id: c.id, verification: c.verification, partnership: c.officialPartnerVerified ? "official_partner_verified" : "claimed",
    ownerEmail: `owner@${c.slug}.example`, createdAt: daysAgo(st.now, 120),
  }));
  const claims = st.overlay.claims.filter((c) => !c.name.startsWith("organizer:")).map((c): AdminCharityRow => ({
    id: `claim-${slugify(c.name)}`, slug: slugify(c.name), name: c.name, size: "small", causes: [], identityVerified: false, officialPartnerVerified: false, openListingCount: 0, isDemo: true,
    verification: "pending", partnership: "claimed", createdAt: c.at,
  }));
  return [...claims, ...rows];
}

function auditEntries(st: State): AuditEntry[] {
  const seed: AuditEntry[] = [
    { id: "aud-seed-1", at: daysAgo(st.now, 6), actor: "admin (demo)", action: "charity.verified", target: "ch-01", detail: "Seed history" },
    { id: "aud-seed-2", at: daysAgo(st.now, 3), actor: "moderator (demo)", action: "listing.hidden", target: "gold-stale-hidden", detail: "Seed history" },
    { id: "aud-seed-3", at: daysAgo(st.now, 1), actor: "system", action: "freshness.audit", target: "all", detail: "Daily stale sweep" },
  ];
  const o = st.overlay;
  const live: AuditEntry[] = [
    ...Object.entries(o.confirmations).map(([id, c]): AuditEntry => ({ id: `aud-conf-${id}`, at: c.at, actor: "charity (token)", action: "listing.confirmed", target: id, detail: `status: ${c.status}` })),
    ...o.reports.map((r): AuditEntry => ({ id: `aud-${r.id}`, at: r.at, actor: "runner (session)", action: "report.created", target: r.listingId, detail: `reason: ${r.reason}` })),
    ...Object.entries(o.adminDecisions).filter(([k]) => !k.startsWith("inq:")).map(([k, v], i): AuditEntry => ({ id: `aud-dec-${i}-${shortHash(k)}`, at: st.now, actor: "staff (demo)", action: `decision.${k.split(":")[0]}`, target: k.slice(k.indexOf(":") + 1), detail: v })),
    ...o.claims.map((c): AuditEntry => ({ id: `aud-${c.id}`, at: c.at, actor: "visitor", action: c.name.startsWith("organizer:") ? "organizer.claim" : "charity.claim", target: c.id })),
  ];
  return [...live, ...seed].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id.localeCompare(b.id)));
}

function organizerClaims(st: State): OrganizerClaimView[] {
  const seed: OrganizerClaimView = { id: "oc-seed-1", seriesSlug: "nyc-half", contactEmail: "organizer@example.com", status: "pending", createdAt: daysAgo(st.now, 5) };
  const mine = st.overlay.claims.filter((c) => c.name.startsWith("organizer:")).map((c): OrganizerClaimView => ({ id: c.id, seriesSlug: c.name.slice(10), contactEmail: "organizer@example.com", status: "pending", createdAt: c.at }));
  return [...mine, seed].map((c) => ({ ...c, status: st.overlay.adminDecisions[`oc:${c.id}`] ?? c.status }));
}

const OUTREACH: Omit<OutreachView, "updatedAt">[] = [
  { id: "out-1", charityName: "Demo Charity Kappa", contactEmail: "partnerships@demo-charity-kappa.example", status: "drafted", draft: "Hello — we list charity running places and would like to confirm your current availability. (Draft only: a human sends it.)", notes: "Seed row" },
  { id: "out-2", charityName: "Demo Charity Lambda", status: "not_contacted", notes: "Seed row" },
  { id: "out-3", charityName: "Demo Charity Mu", contactEmail: "hello@demo-charity-mu.example", status: "replied", notes: "Seed row: asked to list two spots" },
];
const SOURCES: Omit<SourceView, "lastCheckedAt">[] = [
  { id: "src-1", domain: "nyrr.org", allowed: true, robotsOk: true, lastHash: "a1b2c3d4", changed: false },
  { id: "src-2", domain: "demo-charity-alpha.example", allowed: true, robotsOk: true, lastHash: "e5f6a7b8", changed: true },
  { id: "src-3", domain: "untrusted.example", allowed: false, robotsOk: false },
];

export const adminOps = {
  async adminListCharities(ctx, input) {
    const st = await loadState(ctx);
    const rows = charityRows(st).filter((r) => !input.status || r.verification === input.status);
    const page = toPage(rows, input.cursor, input.limit);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async adminVerifyCharity(ctx, input) {
    const st = await loadState(ctx);
    if (!st.ds.charities.some((c) => c.id === input.charityId)) return notFound("Charity not found");
    await mutate((o) => { o.adminDecisions[`charity:${input.charityId}`] = `${input.verification}:${input.identityVerified ? 1 : 0}${input.officialPartnerVerified ? 1 : 0}`; });
    return ok({ charityId: input.charityId });
  },
  async adminListReports(ctx, input) {
    const st = await loadState(ctx);
    const rows = reportViews(st).filter((r) => !input.status || r.status === input.status).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const page = toPage(rows, input.cursor, input.limit);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async adminResolveReport(ctx, input) {
    const st = await loadState(ctx);
    if (!reportViews(st).some((r) => r.id === input.id)) return notFound("Report not found");
    await mutate((o) => { o.adminDecisions[`report:${input.id}`] = input.status; });
    return ok({ id: input.id });
  },
  async adminListListings(ctx, input) {
    const st = await loadState(ctx);
    const rows = st.ds.listings.filter((l) => !input.status || l.applicationStatus === input.status).map((l) => toAdminRow(st, l));
    const page = toPage(rows, input.cursor, input.limit);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async adminModerateListing(ctx, input) {
    const st = await loadState(ctx);
    if (!st.idx.listingById.has(input.id)) return notFound("Listing not found");
    await mutate((o) => { o.adminDecisions[`listing:${input.id}`] = input.action; });
    return ok({ id: input.id });
  },
  async adminListRaces(ctx) {
    const st = await loadState(ctx);
    return ok(E.raceIndex(st.idx, ctx.now));
  },
  async adminUpsertRace(_ctx, input) { return ok({ seriesSlug: input.series.slug }); },
  async adminListDuplicates(ctx) {
    const st = await loadState(ctx);
    return ok(E.findDuplicates(st.idx).filter((d) => !st.overlay.adminDecisions[`dup:${d.id}`]));
  },
  async adminResolveDuplicate(ctx, input) {
    const st = await loadState(ctx);
    if (!E.findDuplicates(st.idx).some((d) => d.id === input.id)) return notFound("Duplicate not found");
    await mutate((o) => { o.adminDecisions[`dup:${input.id}`] = input.decision; });
    return ok({ id: input.id });
  },
  async adminListConflicts(ctx) {
    const st = await loadState(ctx);
    return ok(E.detectEvidenceConflicts(st.idx).filter((c) => !st.overlay.adminDecisions[`conflict:${c.id}`]));
  },
  async adminResolveConflict(ctx, input) {
    const st = await loadState(ctx);
    if (!E.detectEvidenceConflicts(st.idx).some((c) => c.id === input.id)) return notFound("Conflict not found");
    await mutate((o) => { o.adminDecisions[`conflict:${input.id}`] = input.chosenValue.slice(0, 40); });
    return ok({ id: input.id });
  },
  async adminFreshnessAudit(ctx) {
    const st = await loadState(ctx);
    return ok(E.freshnessAudit(st.idx, ctx.now));
  },
  async adminListAudit(ctx, input) {
    const st = await loadState(ctx);
    const rows = auditEntries(st).filter((a) => !input.status || a.action.includes(input.status));
    const page = toPage(rows, input.cursor, input.limit);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async adminPreviewEmail(ctx, input) {
    const t = EMAIL_TEMPLATES.find((x) => x.id === input.template);
    if (!t) return notFound("Unknown email template");
    await track(ctx, "email_previewed", { template: t.id });
    const link = t.id === "alert-confirm" ? `/alerts/confirm/${alertTokenFor("al-demo0001")}` : t.id === "confirm-listing-request" ? `/charity/confirm/${confirmTokenFor("gold-fresh-confirmed")}` : "/";
    const subject = `[Demo] ${t.id.replace(/-/g, " ")}`;
    const text = `This is a preview of the "${t.id}" email (category: ${t.category}). Demo data only; nothing is sent.\n\nLink: ${link}\n`;
    return ok({ template: t.id, category: t.category, subject, text, html: `<p>This is a preview of the <strong>${t.id}</strong> email (category: ${t.category}). Demo data only; nothing is sent.</p><p><a href="${link}">Demo link</a></p>` });
  },
  async adminListOutreach(ctx) { return ok(OUTREACH.map((o, i) => ({ ...o, updatedAt: daysAgo(ctx.now, i + 1) }))); },
  async adminUpsertOutreach(ctx, input) {
    return ok({ id: input.id ?? `out-${shortHash(input.charityName)}`, charityName: input.charityName, contactEmail: input.contactEmail, status: input.status, draft: input.draft, notes: input.notes, updatedAt: ctx.now });
  },
  async adminListSources(ctx) { return ok(SOURCES.map((s, i) => ({ ...s, lastCheckedAt: daysAgo(ctx.now, i + 1) }))); },
  async adminUpsertSource(ctx, input) {
    return ok({ id: `src-${shortHash(input.domain)}`, domain: input.domain.toLowerCase(), allowed: input.allowed, lastCheckedAt: ctx.now });
  },
  async adminListTriage(ctx) {
    const st = await loadState(ctx);
    return ok(E.buildTriage(st.idx, ctx.now));
  },
  async adminGetKpis(ctx) {
    const st = await loadState(ctx);
    const k = E.computeKpis(st.idx, ctx.now);
    const counts = analyticsCounts();
    return ok({ ...k, alertOptInCount: k.alertOptInCount + st.overlay.alerts.filter((a) => a.confirmed).length + (counts.alert_confirmed ?? 0), unsubscribeCount: k.unsubscribeCount + (counts.alert_unsubscribed ?? 0) });
  },
  async organizerClaim(ctx, input) {
    const id = `oc-${shortHash(ctx.sessionId + input.seriesSlug + ctx.now)}`;
    await mutate((o) => pushBounded(o.claims, { id, name: `organizer:${input.seriesSlug}`, at: ctx.now }, 6)); // email deliberately NOT stored in the cookie
    return ok({ id });
  },
  async adminListOrganizerClaims(ctx) {
    const st = await loadState(ctx);
    return ok(organizerClaims(st));
  },
  async adminDecideOrganizerClaim(ctx, input) {
    const st = await loadState(ctx);
    if (!organizerClaims(st).some((c) => c.id === input.id)) return notFound("Claim not found");
    await mutate((o) => { o.adminDecisions[`oc:${input.id}`] = input.status; });
    return ok({ id: input.id });
  },
} satisfies Partial<Repo>;
