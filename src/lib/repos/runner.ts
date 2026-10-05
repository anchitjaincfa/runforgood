import "server-only";
import type { Repo } from "@/contract/repo";
import type { AlertPrefs, SavedPreset } from "@/contract/read-models";
import type { Outcome } from "@/contract/enums";
import { ok } from "@/contract/result";
import * as E from "@/lib/engine";
import { conflict, notFound } from "@/lib/server/errors";
import { compactQuery, findPublicListing, loadState, mutate, pushBounded } from "./shared";
import { parseAlertToken, shortHash } from "./tokens";

const MAX_SAVED = 40;
const DEMO_EMAIL = "demo-runner@example.com"; // preview never stores or returns a real address

function prefsFor(id: string, confirmed: boolean, now: string, over?: Partial<AlertPrefs>): AlertPrefs {
  return { id, email: DEMO_EMAIL, query: {}, frequency: "weekly", timezone: "UTC", confirmedAt: confirmed ? now : undefined, history: [], ...over };
}

/**
 * Enumeration safety: createAlert / unsubscribeAlert return the identical shape whether or not the email/token is known.
 * Alert id is derived from (session, email) so the demo confirm link is stable: see tokens.ts.
 */
export const runnerOps = {
  async createAlert(ctx, input) {
    const id = `al-${shortHash(ctx.sessionId + "|" + input.email.toLowerCase())}`;
    await mutate((o) => { if (!o.alerts.some((a) => a.id === id)) pushBounded(o.alerts, { id, confirmed: false }, 10); });
    return ok({ id, confirmationSent: true });
  },
  async confirmAlert(_ctx, input) {
    const id = parseAlertToken(input.token);
    if (!id) return notFound("This confirmation link is invalid or expired");
    await mutate((o) => {
      const a = o.alerts.find((x) => x.id === id);
      if (a) a.confirmed = true; else pushBounded(o.alerts, { id, confirmed: true }, 10);
    });
    return ok({ id });
  },
  async getAlertPrefs(ctx, input) {
    const id = parseAlertToken(input.token);
    if (!id) return notFound("This link is invalid or expired");
    const st = await loadState(ctx);
    return ok(prefsFor(id, !!st.overlay.alerts.find((a) => a.id === id)?.confirmed, ctx.now));
  },
  async updateAlertPrefs(ctx, input) {
    const id = parseAlertToken(input.token);
    if (!id) return notFound("This link is invalid or expired");
    const st = await loadState(ctx);
    return ok(prefsFor(id, !!st.overlay.alerts.find((a) => a.id === id)?.confirmed, ctx.now, {
      ...(input.frequency ? { frequency: input.frequency } : {}), ...(input.query ? { query: compactQuery(input.query) } : {}),
      ...(input.quietHours ? { quietHours: input.quietHours } : {}), ...(input.timezone ? { timezone: input.timezone } : {}),
    }));
  },
  async unsubscribeAlert(_ctx, input) {
    const id = parseAlertToken(input.token);
    if (id) await mutate((o) => { o.alerts = o.alerts.filter((a) => a.id !== id); });
    return ok({ unsubscribed: true as const }); // same answer for unknown tokens
  },
  async exportMyData(ctx, input) {
    const id = parseAlertToken(input.token);
    if (!id) return notFound("This link is invalid or expired");
    const st = await loadState(ctx);
    return ok({
      generatedAt: ctx.now,
      alerts: [prefsFor(id, !!st.overlay.alerts.find((a) => a.id === id)?.confirmed, ctx.now)],
      savedListingIds: [...st.overlay.saved],
      presets: st.overlay.presets.map((p): SavedPreset => ({ ...p, createdAt: ctx.now })),
      outcomes: st.overlay.outcomes.map((o) => ({ listingId: o.listingId, outcome: o.outcome as Outcome, at: ctx.now })),
    });
  },
  async deleteMyData(_ctx, input) {
    if (!parseAlertToken(input.token)) return notFound("This link is invalid or expired");
    await mutate((o) => { o.alerts = []; o.saved = []; o.presets = []; o.signals = []; o.outcomes = []; });
    return ok({ deleted: true as const });
  },
  async saveListing(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    await mutate((o) => { if (!o.saved.includes(l.id)) pushBounded(o.saved, l.id, MAX_SAVED); });
    return ok({ saved: true as const });
  },
  async unsaveListing(ctx, input) {
    const st = await loadState(ctx);
    const id = findPublicListing(st, input.listingId)?.id ?? input.listingId;
    await mutate((o) => { o.saved = o.saved.filter((x) => x !== id); });
    return ok({ saved: false as const });
  },
  async listSavedListings(ctx) {
    const st = await loadState(ctx);
    const out = st.overlay.saved.map((id) => st.idx.listingById.get(id)).filter((l): l is NonNullable<typeof l> => !!l && E.isPublicVisible(l, ctx.now, true));
    return ok(out.map((l) => E.toListingSummary(st.idx, l, ctx.now)));
  },
  async savePreset(ctx, input) {
    const id = `pr-${shortHash(ctx.sessionId + input.name + JSON.stringify(input.query))}`;
    const query = compactQuery(input.query as Record<string, unknown>);
    await mutate((o) => { o.presets = o.presets.filter((p) => p.id !== id); pushBounded(o.presets, { id, name: input.name, query }, 8); });
    return ok({ id, name: input.name, query, createdAt: ctx.now });
  },
  async deletePreset(_ctx, input) {
    await mutate((o) => { o.presets = o.presets.filter((p) => p.id !== input.id); });
    return ok({ deleted: true as const });
  },
  async listPresets(ctx) {
    const st = await loadState(ctx);
    return ok(st.overlay.presets.map((p): SavedPreset => ({ ...p, createdAt: ctx.now })));
  },
  async reportListing(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    const id = `rp-${shortHash(ctx.sessionId + l.id + st.overlay.reports.length + ctx.now)}`;
    await mutate((o) => pushBounded(o.reports, { id, listingId: l.id, reason: input.reason, at: ctx.now }, 12));
    return ok({ id });
  },
  async recordOutbound(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    const d = E.toListingDetail(st.idx, l, ctx.now);
    if (!d.application.applyAllowed || !d.application.applyUrl) return conflict(d.application.blockedReason ?? "Applications are not available for this listing");
    await mutate((o) => { if (!o.outcomes.some((x) => x.listingId === l.id && x.outcome === "outbound_clicked")) pushBounded(o.outcomes, { listingId: l.id, outcome: "outbound_clicked" }, 20); });
    return ok({ applyUrl: d.application.applyUrl });
  },
  async reportOutcome(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    await mutate((o) => pushBounded(o.outcomes, { listingId: l.id, outcome: input.outcome }, 20));
    return ok({ recorded: true as const });
  },
  async postSignal(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    await mutate((o) => { if (!o.signals.some((s) => s.listingId === l.id && s.signal === input.signal)) pushBounded(o.signals, { listingId: l.id, signal: input.signal }, 20); });
    return ok({ recorded: true as const });
  },
  async createInquiry(ctx, input) {
    const st = await loadState(ctx);
    const l = findPublicListing(st, input.listingId);
    if (!l) return notFound("Listing not found");
    const id = `inq-${shortHash(ctx.sessionId + l.id + st.overlay.inquiries.length + ctx.now)}`;
    await mutate((o) => pushBounded(o.inquiries, { id, listingId: l.id, at: ctx.now }, 8)); // message text is NOT stored (privacy)
    return ok({ id });
  },
} satisfies Partial<Repo>;
