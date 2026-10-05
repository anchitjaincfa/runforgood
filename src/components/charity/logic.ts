// W7 pure helpers (no React, no server-only imports): form<->command mappers, CSV template, nudges, bars, snippets.
import type { ListingDetail, RaceIndexItem, MessageTemplate, InquiryView, CharityAnalytics } from "@/contract/read-models";
import { APPLICATION_STATUS, INVENTORY_LEVEL, LISTING_KIND, SHORTFALL_POLICY, CURRENCY } from "@/contract/enums";
import { majorToMinor, minorToMajor } from "@/components/listings/logic";

export { majorToMinor, minorToMajor };

export type FormValues = Record<string, string | undefined>;
export type FieldErrors = Record<string, string[]>;

/** Days after which an unconfirmed listing gets the expiry nudge banner. */
export const NUDGE_DAYS = 10;
/** Inquiry retention note (AUTHZ rule 9). */
export const RETENTION_NOTE = "Inquiries are retained for 90 days after the race edition closes, are access-logged, and only include what the runner agreed to share.";

const DAY = 86_400_000;
export function daysSince(iso: string | undefined, now: string): number | undefined {
  if (!iso) return undefined;
  const a = Date.parse(iso), b = Date.parse(now);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined;
  return Math.floor((b - a) / DAY);
}
/** True when the listing has never been confirmed or was last confirmed more than NUDGE_DAYS ago. */
export function needsNudge(lastConfirmedAt: string | undefined, now: string): boolean {
  const d = daysSince(lastConfirmedAt, now);
  return d === undefined || d > NUDGE_DAYS;
}
export function nudgeText(lastConfirmedAt: string | undefined, now: string): string {
  const d = daysSince(lastConfirmedAt, now);
  return d === undefined ? "Never confirmed" : `Last confirmed ${d} day${d === 1 ? "" : "s"} ago`;
}
export function filledSummary(rows: { applicationStatus: string }[]): { filled: number; total: number; open: number } {
  const filled = rows.filter((r) => r.applicationStatus === "filled").length;
  const open = rows.filter((r) => r.applicationStatus === "accepting").length;
  return { filled, total: rows.length, open };
}

// ---- listing form <-> command
const lines = (s: string | undefined): string[] => (s ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const csvList = (s: string | undefined): string[] => (s ?? "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const blank = (s: string | undefined): s is undefined => s === undefined || s.trim() === "";

/** datetime-local ("YYYY-MM-DDTHH:mm", treated as UTC) -> ISO; undefined when blank; null when invalid. */
export function localToIso(v: string | undefined): string | undefined | null {
  if (blank(v)) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v.trim())) return null;
  const t = Date.parse(`${v.trim().slice(0, 16)}:00Z`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
export function isoToLocal(iso: string | undefined): string { return iso ? iso.slice(0, 16) : ""; }

/** Form field name for each command key (used to show server fieldErrors next to the right input). */
export const FIELD_OF: Record<string, string> = {
  minimumMinor: "minimum", registrationFeeMinor: "registrationFee", fundraisingIsLiability: "liability", deadlineAt: "deadlineAt",
  patch: "_", "patch.minimumMinor": "minimum", "patch.registrationFeeMinor": "registrationFee", "patch.fundraisingIsLiability": "liability",
};
export function mapFieldErrors(fe: FieldErrors | undefined): FieldErrors {
  const out: FieldErrors = {};
  for (const [k, v] of Object.entries(fe ?? {})) {
    const bare = k.startsWith("patch.") ? k.slice(6) : k;
    const name = FIELD_OF[k] ?? FIELD_OF[bare] ?? bare.split(".")[0] ?? "_";
    (out[name] ??= []).push(...v);
  }
  return out;
}

export type MapResult<T> = { ok: true; value: T } | { ok: false; fieldErrors: FieldErrors };

/** Builds the createListing/updateListing body from form values. Money is entered in MAJOR units and converted to minor. */
export function formToListingBody(v: FormValues, mode: "create" | "update"): MapResult<Record<string, unknown>> {
  const fe: FieldErrors = {};
  const body: Record<string, unknown> = {};
  const money = (name: string, key: string) => {
    if (blank(v[name])) return;
    const m = majorToMinor(v[name]);
    if (m === undefined) fe[name] = ["Enter a positive amount like 2500 or 2500.50"]; else body[key] = m;
  };
  if (mode === "create") {
    if (blank(v.eventId)) fe.eventId = ["Choose a race event"]; else body.eventId = v.eventId;
  }
  if (!blank(v.listingKind)) body.listingKind = v.listingKind;
  if (!blank(v.currency)) body.currency = v.currency;
  if (!blank(v.applicationStatus)) body.applicationStatus = v.applicationStatus;
  if (!blank(v.inventoryLevel)) body.inventoryLevel = v.inventoryLevel;
  if (!blank(v.shortfallPolicy)) body.shortfallPolicy = v.shortfallPolicy;
  money("minimum", "minimumMinor");
  money("registrationFee", "registrationFeeMinor");
  if (v.liability === "yes") body.fundraisingIsLiability = true;
  else if (v.liability === "no") body.fundraisingIsLiability = false;
  const dl = localToIso(v.deadlineAt);
  if (dl === null) fe.deadlineAt = ["Enter a valid date and time"]; else if (dl) body.deadlineAt = dl;
  if (!blank(v.applyUrl)) body.applyUrl = v.applyUrl.trim();
  body.perks = lines(v.perks);
  body.commitments = lines(v.commitments);
  body.coaching = v.coaching === "on";
  body.experienceRequired = v.experienceRequired === "on";
  for (const k of ["refund", "transfer", "deferral"] as const) if (!blank(v[k])) body[k] = v[k]!.trim();
  if (!blank(v.minimumAge)) {
    const n = Number(v.minimumAge);
    if (!Number.isInteger(n) || n < 0 || n > 100) fe.minimumAge = ["Whole number between 0 and 100"]; else body.minimumAge = n;
  }
  body.residency = csvList(v.residency);
  body.trainingGeography = csvList(v.trainingGeography);
  if (Object.keys(fe).length) return { ok: false, fieldErrors: fe };
  return { ok: true, value: body };
}
export const formToCreateInput = (v: FormValues) => formToListingBody(v, "create");
/** updateListing input: { id, patch } (eventId is immutable). */
export function formToUpdateInput(id: string, v: FormValues): MapResult<{ id: string; patch: Record<string, unknown> }> {
  const r = formToListingBody(v, "update");
  return r.ok ? { ok: true, value: { id, patch: r.value } } : r;
}

/** Inverse mapper: ListingDetail -> form values (minor -> major). */
export function listingToFormValues(d: ListingDetail): FormValues {
  return {
    listingKind: d.listingKind, currency: d.money.currency, applicationStatus: d.applicationStatus, inventoryLevel: d.inventoryLevel,
    shortfallPolicy: d.policies.shortfall ?? "unknown",
    minimum: minorToMajor(d.money.minimumMinor), registrationFee: minorToMajor(d.money.registrationFeeMinor),
    liability: d.money.fundraisingIsLiability === undefined ? "" : d.money.fundraisingIsLiability ? "yes" : "no",
    deadlineAt: isoToLocal(d.deadlineAt), applyUrl: d.application.applyUrl ?? "",
    perks: d.perks.join("\n"), commitments: d.commitments.join("\n"),
    coaching: d.capabilities.coaching ? "on" : "", experienceRequired: d.capabilities.experienceRequired ? "on" : "",
    refund: d.policies.refund ?? "", transfer: d.policies.transfer ?? "", deferral: d.policies.deferral ?? "",
    minimumAge: d.constraints.minimumAge === undefined ? "" : String(d.constraints.minimumAge),
    residency: (d.constraints.residency ?? []).join(", "), trainingGeography: (d.constraints.trainingGeography ?? []).join(", "),
  };
}

export const LISTING_ENUMS = { kinds: LISTING_KIND, statuses: APPLICATION_STATUS, inventory: INVENTORY_LEVEL, shortfall: SHORTFALL_POLICY, currencies: CURRENCY } as const;

// ---- event options
export type EventOption = { id: string; label: string };
/**
 * GAP: no read model exposes event ids (listRaces gives series/year/eventSlugs only). The fixture adapter builds ids as
 * `ev-<seriesSlug>-<year>-<eventSlug>`; this is the ONLY place that assumes that format (see docs/requests/w7.jsonl).
 */
export function eventIdFor(seriesSlug: string, year: number, eventSlug: string): string { return `ev-${seriesSlug}-${year}-${eventSlug}`; }
export function eventOptions(races: RaceIndexItem[]): EventOption[] {
  const out: EventOption[] = [];
  for (const r of races) for (const ed of r.editions) {
    if (ed.status === "past") continue;
    for (const slug of ed.eventSlugs) out.push({ id: eventIdFor(r.seriesSlug, ed.year, slug), label: `${r.name} ${ed.year} — ${slug}` });
  }
  return out;
}

// ---- inquiries / templates
export function firstName(full: string): string { return full.trim().split(/\s+/)[0] || "there"; }
/** Reply text for a runner built from a template. Only the runner name (which they consented to share) is used. */
export function buildReply(t: MessageTemplate, inq: Pick<InquiryView, "runnerName">, charityName: string): string {
  return `Hi ${firstName(inq.runnerName)},\n\n${t.body.trim()}\n\n— ${charityName}`;
}

// ---- analytics bars
export function barPct(value: number, max: number): number {
  if (!(max > 0) || !(value > 0)) return 0;
  return Math.max(2, Math.min(100, Math.round((value / max) * 100)));
}
export function funnelRows(a: Pick<CharityAnalytics, "views" | "saves" | "outboundClicks" | "inquiries" | "outcomesReported">): { label: string; value: number }[] {
  return [{ label: "Listing views", value: a.views }, { label: "Saves", value: a.saves }, { label: "Apply-link clicks", value: a.outboundClicks }, { label: "Inquiries", value: a.inquiries }, { label: "Outcomes reported", value: a.outcomesReported }];
}
export const pctText = (r: number): string => `${(r * 100).toFixed(1)}%`;

// ---- embed
export function embedSnippets(origin: string, slug: string, theme: string, max: number): { iframe: string; link: string; src: string } {
  const src = `${origin.replace(/\/$/, "")}/embed/${slug}?theme=${theme}&max=${max}`;
  return {
    src,
    iframe: `<iframe src="${src}" title="Charity marathon spots (Run for Good)" width="100%" height="480" style="border:0" loading="lazy"></iframe>`,
    link: `<a href="${src}">Open charity spots on Run for Good</a>`,
  };
}
export function parseEmbedParams(sp: { theme?: string | string[]; max?: string | string[] }): { theme: "light" | "dark"; max: number } {
  const t = Array.isArray(sp.theme) ? sp.theme[0] : sp.theme;
  const m = Array.isArray(sp.max) ? sp.max[0] : sp.max;
  const n = Number(m);
  return { theme: t === "dark" ? "dark" : "light", max: Number.isInteger(n) && n >= 1 && n <= 12 ? n : 6 };
}

// ---- CSV import. Mirrors parseCsv() in src/lib/repos/charity.ts: split on commas (no quoted commas), header lower-cased,
// ONLY these are validated; every other header is carried through unvalidated (the parser is shallow).
export const IMPORT_REQUIRED = ["eventId", "currency"] as const;
export const IMPORT_VALIDATED_OPTIONAL = ["minimumMinor", "applyUrl"] as const;
export const IMPORT_PASSTHROUGH = ["listingKind", "applicationStatus", "inventoryLevel", "deadlineAt"] as const;
export const IMPORT_COLUMNS: readonly string[] = [...IMPORT_REQUIRED, ...IMPORT_VALIDATED_OPTIONAL, ...IMPORT_PASSTHROUGH];
export const IMPORT_MAX_ROWS = 200;
export const IMPORT_COLUMN_NOTES: Record<string, string> = {
  eventId: "required — id of a race event", currency: "required — USD, GBP, EUR, CAD or AUD", minimumMinor: "whole number of minor units (cents/pence), e.g. 250000 = 2,500.00",
  applyUrl: "https URL; a warning is shown when missing", listingKind: "carried through, not checked here", applicationStatus: "carried through, not checked here",
  inventoryLevel: "carried through, not checked here", deadlineAt: "carried through, not checked here (ISO date-time)",
};
export function csvTemplate(sampleEventId = "ev-example-2027-marathon"): string {
  const header = IMPORT_COLUMNS.join(",");
  const row = [sampleEventId, "USD", "250000", "https://demo-charity-alpha.example/apply", "application_required", "accepting", "available", "2027-01-15T17:00:00.000Z"].join(",");
  return `${header}\n${row}\n`;
}
export function rowSummary(rows: { errors: string[] }[]): { valid: number; invalid: number } {
  const invalid = rows.filter((r) => r.errors.length > 0).length;
  return { valid: rows.length - invalid, invalid };
}

// ---- assisted extraction
export const SAMPLE_EXTRACT_URL = "https://demo-charity-alpha.example/run-2027";
export function hostOf(url: string): string | undefined { try { return new URL(url).hostname; } catch { return undefined; } }
/** Friendly explanation for a failed extraction (the safe-fetch reason code is not returned by the op, so we explain the likely causes). */
export function explainFailedExtraction(url: string): string {
  const host = hostOf(url);
  if (host && !host.endsWith(".example")) {
    return `This preview cannot fetch real websites, so "${host}" was not opened. In preview mode only hosts ending in .example work — try ${SAMPLE_EXTRACT_URL}. On the live site the page must also be public HTTPS on the standard port, allowed by the site's robots.txt, and under 1 MB.`;
  }
  return "We could not read that page. It may be blocked by robots.txt, not HTTPS, too large, not a text/HTML page, or not reachable. Enter the details by hand using the listing form instead.";
}
export function confidenceLabel(c: number): string { return c >= 0.7 ? "Higher" : c >= 0.5 ? "Medium" : "Low"; }
export const EXTRACT_FIELD_LABEL: Record<string, string> = { minimum: "Fundraising minimum (minor units + currency)", deadline: "Deadline (date)", apply_url: "Apply URL" };

// ---- claim
export const EIN_HINT = "Format only, like 12-3456789. We only check the format — we do not look the number up or verify it.";
export function claimToInput(v: FormValues): MapResult<Record<string, unknown>> {
  const fe: FieldErrors = {};
  const out: Record<string, unknown> = { charityName: (v.charityName ?? "").trim(), website: (v.website ?? "").trim(), contactEmail: (v.contactEmail ?? "").trim() };
  if (!blank(v.einLike)) out.einLike = v.einLike!.trim();
  if (!blank(v.mission)) out.mission = v.mission!.trim();
  if (!out.charityName) fe.charityName = ["Enter the charity name"];
  if (!out.website) fe.website = ["Enter the charity website, starting with https://"];
  if (!out.contactEmail) fe.contactEmail = ["Enter a contact email"];
  return Object.keys(fe).length ? { ok: false, fieldErrors: fe } : { ok: true, value: out };
}
export const VERIFICATION_TIERS = [
  { key: "pending", title: "Pending", body: "Your claim is recorded. You can prepare listings, but they carry no verification badge." },
  { key: "email_domain_match", title: "Email domain match", body: "Your contact email uses the same domain as the charity website. This is a signal, not proof of identity." },
  { key: "admin_verified", title: "Admin verified", body: "A Run for Good reviewer checked the charity and its official-partner status against public sources." },
] as const;
export const VERIFICATION_LABEL: Record<string, string> = { pending: "Pending", email_domain_match: "Email domain match", admin_verified: "Admin verified", rejected: "Rejected" };

// ---- confirm page
export const CONFIRM_ACTIONS = [
  { status: "still_accepting", label: "Still accepting", hint: "Places are still open" },
  { status: "filled", label: "Filled", hint: "All places are taken" },
  { status: "closed", label: "Closed", hint: "We stopped taking applications" },
] as const;
export function confirmInput(token: string, status: string, v: { deadlineAt?: string; inventoryLevel?: string }): MapResult<Record<string, unknown>> {
  const out: Record<string, unknown> = { token, status };
  const dl = localToIso(v.deadlineAt);
  if (dl === null) return { ok: false, fieldErrors: { deadlineAt: ["Enter a valid date and time"] } };
  if (dl) out.deadlineAt = dl;
  if (!blank(v.inventoryLevel)) out.inventoryLevel = v.inventoryLevel;
  return { ok: true, value: out };
}
export const STATUS_LABEL: Record<string, string> = { accepting: "Accepting applications", waitlist: "Waitlist", paused: "Paused", closed: "Closed", filled: "Filled" };

/** Dark palette applied as inline CSS variables on the embed wrapper (the root layout theme is not controllable from an iframe URL). */
export const EMBED_DARK_VARS: Record<string, string> = {
  "--background": "#0e1512", "--surface": "#151f1a", "--surface-2": "#1b2821", "--foreground": "#eef2ee", "--muted": "#9db0a5", "--border": "#2a3a31",
  "--primary": "#ff6a42", "--primary-fg": "#1a0a05", "--brand": "#4ade80", "--brand-fg": "#052e16",
  "--ok": "#86efac", "--ok-bg": "#123221", "--warn": "#fcd34d", "--warn-bg": "#3a2c0b", "--bad": "#fca5a5", "--bad-bg": "#3b1414", "--info": "#93c5fd", "--info-bg": "#14233f",
};
