import "server-only";
import type { Repo } from "@/contract/repo";
import { ok } from "@/contract/result";
import * as E from "@/lib/engine";
import { conflict, notFound } from "@/lib/server/errors";
import { GUIDES } from "./guides";
import { loadState, signalsFor, toPage, findPublicListing } from "./shared";

export const publicOps = {
  async searchListings(ctx, q) {
    const st = await loadState(ctx);
    const page = E.searchListings(st.idx, q, ctx.now);
    return ok(page, { nextCursor: page.nextCursor });
  },
  async getListing(ctx, input) {
    const st = await loadState(ctx);
    const l = st.ds.listings.find((x) => x.slug === input.slug);
    if (!l || !E.isPublicVisible(l, ctx.now, true)) return notFound("Listing not found");
    return ok(E.toListingDetail(st.idx, l, ctx.now, signalsFor(st.overlay, l.id)));
  },
  async compareListings(ctx, input) {
    const st = await loadState(ctx);
    const out = E.compareListings(st.idx, input.ids, ctx.now);
    return out.length >= 2 ? ok(out) : notFound("Listings to compare not found");
  },
  async getClosingSoon(ctx, input) {
    const st = await loadState(ctx);
    return ok(E.closingSoon(st.idx, ctx.now, input.limit));
  },
  async getCounters(ctx) {
    const st = await loadState(ctx);
    return ok(E.computeCounters(st.idx, ctx.now));
  },
  async listRaces(ctx) {
    const st = await loadState(ctx);
    return ok(E.raceIndex(st.idx, ctx.now));
  },
  async getRacePage(ctx, input) {
    const st = await loadState(ctx);
    const v = E.racePageView(st.idx, input, ctx.now);
    return v ? ok(v) : notFound("Race not found");
  },
  async listCharities(ctx, input) {
    const st = await loadState(ctx);
    const q = input.q?.trim().toLowerCase();
    const rows = st.ds.charities.filter((c) => !q || c.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    const page = toPage(rows, input.cursor, input.limit);
    return ok({ ...page, items: page.items.map((c) => E.charityCard(st.idx, c.id, ctx.now)) }, { nextCursor: page.nextCursor });
  },
  async getCharityPage(ctx, input) {
    const st = await loadState(ctx);
    const v = E.charityPageView(st.idx, input.slug, ctx.now);
    return v ? ok(v) : notFound("Charity not found");
  },
  async getAfterLottery(ctx) {
    const st = await loadState(ctx);
    return ok({
      headline: "Missed the lottery? Charity places may still be open",
      steps: [
        { title: "Check what is still accepting", body: "Filter the board to confirmed-accepting spots and look at the last-confirmed date on each." },
        { title: "Compare the real cost", body: "Use the cost calculator to see the minimum, fees and the shortfall policy side by side." },
        { title: "Apply with the charity directly", body: "We link out; the charity decides. Ask about refunds, transfers and deferrals before you commit." },
      ],
      closingSoon: E.closingSoon(st.idx, ctx.now, 6),
      counters: E.computeCounters(st.idx, ctx.now),
    });
  },
  async getGuide(_ctx, input) {
    const g = GUIDES.find((x) => x.slug === input.slug);
    return g ? ok(g) : notFound("Guide not found");
  },
  async listGuides() { return ok(GUIDES); },
  async getFeedListings(ctx) {
    const st = await loadState(ctx);
    const page = E.searchListings(st.idx, { race: [], year: [], event: [], cause: [], kind: [], applicationStatus: [], inventory: [], currency: [], size: [], month: [], availableOnly: false, includeStale: false, sort: "deadline_asc", view: "cards", limit: 50 }, ctx.now);
    return ok(page.items.filter((s) => { const row = st.idx.listingById.get(s.id); return !s.isDemo && !!row && E.isActionableAvailability(row, ctx.now); }).map((listing) => ({ listing, updatedAt: listing.trust.lastConfirmedAt ?? ctx.now })));
  },
  async getEmbedListings(ctx, input) {
    const st = await loadState(ctx);
    const v = E.charityPageView(st.idx, input.charitySlug, ctx.now);
    return v ? ok(v.listings.slice(0, input.maxItems)) : notFound("Charity not found");
  },
  async spotFinder(ctx, input) {
    const st = await loadState(ctx);
    return ok(E.rankFit(st.idx, input, ctx.now));
  },
  async planFundraising(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    const out = E.planFundraising(st.idx, { ...input, listingId: l.id }, ctx.now);
    return out ? ok(out) : conflict("This listing has no stated fundraising minimum to plan against");
  },
  async calcCost(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    return l ? ok(E.costExposure(l, { travelMinor: input.travelMinor, raisedSoFarMinor: input.raisedSoFarMinor })) : notFound("Listing not found");
  },
} satisfies Partial<Repo>;
