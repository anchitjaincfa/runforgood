import "server-only";
import type { Repo } from "@/contract/repo";
import type { InquiryView, ImportRow, MessageTemplate } from "@/contract/read-models";
import { ROUTES } from "@/contract/routes";
import { ok } from "@/contract/result";
import * as E from "@/lib/engine";
import { conflict, forbidden, invalid, notFound } from "@/lib/server/errors";
import { safeFetch } from "@/lib/server/safe-fetch";
import { actingCharityId, charityIdOfListing, daysAgo, findListing, loadState, mutate, ownsListing, pushBounded, signalsFor, toAdminRow, toPage, type State } from "./shared";
import { parseConfirmToken, shortHash } from "./tokens";

const STATUS_PATCH = { still_accepting: "accepting", filled: "filled", closed: "closed", paused: "paused" } as const;

/** Listings owned by the acting charity (never returns another charity's rows). */
function ownListings(ctx: Parameters<typeof actingCharityId>[0], st: State) {
  const cid = actingCharityId(ctx);
  return st.ds.listings.filter((l) => !l.softDeletedAt && charityIdOfListing(st.ds, l) === cid);
}

function inquiryViews(ctx: Parameters<typeof actingCharityId>[0], st: State): InquiryView[] {
  const own = new Set(ownListings(ctx, st).map((l) => l.id));
  const seed: { id: string; listingId: string; name: string; msg: string; days: number }[] = [
    { id: "inq-seed-1", listingId: "gold-fresh-confirmed", name: "Sample Runner", msg: "(Demo inquiry) Is this place still open, and when is the next info session?", days: 3 },
    { id: "inq-seed-2", listingId: "gold-aging-limited", name: "Another Runner", msg: "(Demo inquiry) Do you offer coaching for first-time marathoners?", days: 1 },
  ];
  const rows = [
    ...seed.map((s) => ({ id: s.id, listingId: s.listingId, name: s.name, msg: s.msg, at: daysAgo(st.now, s.days) })),
    ...st.overlay.inquiries.map((i) => ({ id: i.id, listingId: i.listingId, name: "Demo runner", msg: "(Preview inquiry — the message text is not stored in the demo.)", at: i.at })),
  ];
  return rows.filter((r) => own.has(r.listingId)).map((r) => ({
    id: r.id, listingId: r.listingId, listingSlug: st.idx.listingById.get(r.listingId)?.slug ?? r.listingId, runnerName: r.name,
    runnerEmail: "demo-runner@example.com", message: r.msg, status: (st.overlay.adminDecisions[`inq:${r.id}`] ?? "new") as InquiryView["status"], createdAt: r.at,
  }));
}

function parseCsv(csv: string): ImportRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  const split = (l: string) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
  const header = split(lines[0] ?? "").map((h) => h.toLowerCase());
  return lines.slice(1, 201).map((line, i) => {
    const cells = split(line);
    const listing: Record<string, unknown> = {};
    header.forEach((h, k) => { if (cells[k] !== undefined && cells[k] !== "") listing[h] = cells[k]; });
    const errors: string[] = []; const warnings: string[] = [];
    if (!listing.eventid) errors.push("eventId is required");
    if (!listing.currency) errors.push("currency is required");
    if (listing.minimumminor !== undefined && !/^\d+$/.test(String(listing.minimumminor))) errors.push("minimumMinor must be a whole number of minor units");
    if (!listing.applyurl) warnings.push("No applyUrl: applications will be shown as unavailable");
    return { rowNumber: i + 1, listing, errors, warnings };
  });
}

const TEMPLATES: MessageTemplate[] = [
  { id: "tpl-1", name: "Spot still open", body: "Thanks for your interest! Yes, we still have a place. Here is what to do next…" },
  { id: "tpl-2", name: "Spot filled", body: "Thank you for applying. Unfortunately all of our places are now allocated. We will keep your details if one opens up." },
];

export const charityOps = {
  async confirmListingByToken(ctx, input) {
    const listingId = parseConfirmToken(input.token);
    const st = await loadState(ctx);
    const l = listingId ? st.idx.listingById.get(listingId) : undefined;
    if (!l || l.softDeletedAt) return notFound("This confirmation link is invalid or expired");
    const applicationStatus = STATUS_PATCH[input.status];
    // One-time link (mirrors the SQL used_at semantics): a consumed token id is recorded in the overlay.
    const tokenId = shortHash(input.token);
    if (st.overlay.usedTokens.includes(tokenId)) return conflict("This link was already used");
    await mutate((o) => {
      pushBounded(o.usedTokens, tokenId, 60);
      o.confirmations[l.id] = { status: input.status, at: ctx.now };
      o.listingPatches[l.id] = { applicationStatus, lastConfirmedAt: ctx.now, ...(input.inventoryLevel ? { inventoryLevel: input.inventoryLevel } : {}), ...(input.deadlineAt ? { deadlineAt: input.deadlineAt } : {}) };
    });
    return ok({ listingId: l.id, applicationStatus });
  },
  async claimCharity(ctx, input) {
    const id = `claim-${shortHash(ctx.sessionId + input.charityName + ctx.now)}`;
    await mutate((o) => pushBounded(o.claims, { id, name: input.charityName.slice(0, 60), at: ctx.now }, 6));
    return ok({ charityId: `ch-${id}`, verification: "pending" });
  },
  async getMyCharity(ctx) {
    const st = await loadState(ctx);
    const id = actingCharityId(ctx);
    const row = st.ds.charities.find((c) => c.id === id);
    if (!row) return notFound("Charity not found");
    const card = E.charityCard(st.idx, id, ctx.now);
    return ok({
      ...card, verification: row.verification, partnership: row.officialPartnerVerified ? "official_partner_verified" : "claimed",
      members: [
        { userId: "demo-user-charity_owner", email: "owner@demo-charity-alpha.example", role: "charity_owner", invitedAt: daysAgo(ctx.now, 90), acceptedAt: daysAgo(ctx.now, 89) },
        { userId: "demo-user-charity_member", email: "member@demo-charity-alpha.example", role: "charity_member", invitedAt: daysAgo(ctx.now, 30), acceptedAt: daysAgo(ctx.now, 29) },
      ],
    });
  },
  async listMyListings(ctx, input) {
    const st = await loadState(ctx);
    const rows = ownListings(ctx, st).filter((l) => !input.status || l.applicationStatus === input.status).map((l) => toAdminRow(st, l));
    const page = toPage(rows, input.cursor, input.limit);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async getMyListing(ctx, input) {
    const st = await loadState(ctx);
    const l = findListing(st, input.id);
    if (!l || l.softDeletedAt) return notFound("Listing not found");
    if (!ownsListing(ctx, st.ds, l)) return forbidden("This listing belongs to another charity");
    return ok(E.toListingDetail(st.idx, l, ctx.now, signalsFor(st.overlay, l.id)));
  },
  async createListing(ctx, input) {
    const st = await loadState(ctx);
    const ev = st.ds.events.find((e) => e.id === input.eventId);
    if (!ev) return invalid("Unknown event", { eventId: ["Choose an existing race event"] });
    const id = `ls-new-${shortHash(ctx.sessionId + input.eventId + ctx.now)}`;
    return ok({ id, slug: id });
  },
  async updateListing(ctx, input) {
    const st = await loadState(ctx);
    const l = findListing(st, input.id);
    if (!l) return notFound("Listing not found");
    if (!ownsListing(ctx, st.ds, l)) return forbidden("This listing belongs to another charity");
    return ok({ id: l.id });
  },
  async setListingStatus(ctx, input) {
    const st = await loadState(ctx);
    const l = findListing(st, input.id);
    if (!l || l.softDeletedAt) return notFound("Listing not found");
    if (!ownsListing(ctx, st.ds, l)) return forbidden("This listing belongs to another charity");
    const applicationStatus = STATUS_PATCH[input.action];
    await mutate((o) => {
      o.confirmations[l.id] = { status: input.action, at: ctx.now };
      o.listingPatches[l.id] = { ...o.listingPatches[l.id], applicationStatus, lastConfirmedAt: ctx.now, ...(input.deadlineAt ? { deadlineAt: input.deadlineAt } : {}) };
    });
    return ok({ id: l.id, applicationStatus });
  },
  async deleteListing(ctx, input) {
    const st = await loadState(ctx);
    const l = findListing(st, input.id);
    if (!l) return notFound("Listing not found");
    if (!ownsListing(ctx, st.ds, l)) return forbidden("This listing belongs to another charity");
    return ok({ deleted: true as const });
  },
  async inviteMember(ctx, input) {
    if (ctx.role !== "admin" && ctx.role !== "charity_owner") return forbidden("Only owners can invite members");
    void input;
    return ok({ invited: true as const });
  },
  async listInquiries(ctx, input) {
    const st = await loadState(ctx);
    const rows = inquiryViews(ctx, st).filter((r) => !input.status || r.status === input.status);
    const page = toPage(rows, input.cursor, input.limit);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async updateInquiryStatus(ctx, input) {
    const st = await loadState(ctx);
    if (!inquiryViews(ctx, st).some((r) => r.id === input.id)) return notFound("Inquiry not found");
    await mutate((o) => { o.adminDecisions[`inq:${input.id}`] = input.status; });
    return ok({ id: input.id });
  },
  async listTemplates() { return ok(TEMPLATES); },
  async saveTemplate(ctx, input) {
    return ok({ id: input.id ?? `tpl-${shortHash(ctx.sessionId + input.name)}`, name: input.name, body: input.body });
  },
  async getCharityAnalytics(ctx) {
    const st = await loadState(ctx);
    const own = ownListings(ctx, st);
    const byListing = own.map((l) => { const h = parseInt(shortHash(l.id), 16); return { listingId: l.id, slug: l.slug, views: 40 + (h % 160), clicks: 4 + (h % 30) }; });
    const views = byListing.reduce((a, b) => a + b.views, 0); const clicks = byListing.reduce((a, b) => a + b.clicks, 0);
    const ownIds = new Set(own.map((l) => l.id));
    const inquiries = inquiryViews(ctx, st).length;
    return ok({
      views, saves: Math.round(views / 9) + st.overlay.saved.filter((s) => ownIds.has(s)).length, outboundClicks: clicks, inquiries,
      outcomesReported: st.overlay.outcomes.filter((o) => ownIds.has(o.listingId)).length, filledCount: own.filter((l) => l.applicationStatus === "filled").length,
      conversion: views ? Math.round((clicks / views) * 1000) / 1000 : 0, byListing,
    });
  },
  async getEmbedConfig(ctx) {
    const st = await loadState(ctx);
    const slug = st.ds.charities.find((c) => c.id === actingCharityId(ctx))?.slug ?? "demo-charity-alpha";
    return ok({ charitySlug: slug, theme: "light", maxItems: 6, snippet: `<iframe src="${ROUTES.embed(slug)}?theme=light&max=6" title="Charity spots" width="100%" height="480" loading="lazy"></iframe>` });
  },
  async saveEmbedConfig(ctx, input) {
    const st = await loadState(ctx);
    const slug = st.ds.charities.find((c) => c.id === actingCharityId(ctx))?.slug ?? "demo-charity-alpha";
    return ok({ charitySlug: slug, theme: input.theme, maxItems: input.maxItems, snippet: `<iframe src="${ROUTES.embed(slug)}?theme=${input.theme}&max=${input.maxItems}" title="Charity spots" width="100%" height="480" loading="lazy"></iframe>` });
  },
  async stageImport(ctx, input) {
    const rows = parseCsv(input.csv);
    const valid = rows.filter((r) => r.errors.length === 0).length;
    // the id carries the valid-row count so commitImport can answer plausibly without storing anything
    return ok({ id: `imp-${valid}-${shortHash(ctx.sessionId + input.csv.length)}`, status: "staged", rows, createdAt: ctx.now });
  },
  async getImport(ctx, input) {
    if (!/^imp-\d+-[0-9a-f]{8}$/.test(input.id)) return notFound("Import not found");
    return ok({ id: input.id, status: "staged", rows: [], createdAt: ctx.now });
  },
  async commitImport(_ctx, input) {
    const m = /^imp-(\d+)-[0-9a-f]{8}$/.exec(input.id);
    if (!m) return notFound("Import not found");
    return ok({ created: Math.min(200, Number(m[1])) });
  },
  async extractFromUrl(ctx, input) {
    const res = await safeFetch(input.url);
    const id = `ex-${shortHash(input.url + ctx.sessionId)}`;
    if (!res.ok) return ok({ id, sourceUrl: input.url, status: "failed", fields: [], sourceHash: shortHash(res.reason), method: "deterministic", createdAt: ctx.now });
    return ok({ id, sourceUrl: res.finalUrl, status: "pending_review", fields: E.extractFieldsFromHtml(res.text, res.finalUrl), sourceHash: shortHash(res.text), method: "deterministic", createdAt: ctx.now });
  },
  async reviewExtraction(ctx, input) {
    if (input.decision === "reject") return ok({});
    if (!input.eventId) return conflict("Choose an event before approving");
    return ok({ listingId: `ls-new-${shortHash(input.id + ctx.now)}` });
  },
} satisfies Partial<Repo>;
