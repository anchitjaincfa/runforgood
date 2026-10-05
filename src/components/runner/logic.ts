// W6: pure helpers for runner forms and pages. No React, no server-only imports: safe in client components and in vitest.
import { CAUSE, CURRENCY, FIT_REASON, OUTCOME, REPORT_REASON, ALERT_FREQUENCY, type Cause, type Currency, type FitReason, type Outcome, type ReportReason, type ListingSignal, type AlertFrequency } from "@/contract/enums";
import { POLICY_VERSION } from "@/contract/commands";
import type { ListingQuery } from "@/contract/query";
import { CAUSE_LABEL, EVENT_LABEL, majorToMinor } from "@/components/listings/logic";

/* ---------- generic form state ---------- */
export type FormState = {
  status: "idle" | "ok" | "error";
  message?: string;
  fieldErrors?: Record<string, string[]>;
  simulated?: boolean;
  id?: string;
  code?: string;
  data?: unknown;
};
export const IDLE: FormState = { status: "idle" };

export const RATE_LIMIT_MESSAGE = "You are sending requests a little quickly. Please wait a few minutes and try again.";

type ResultLike = { ok: boolean; data?: unknown; meta?: { simulated?: boolean }; error?: { code?: string; message?: string; fieldErrors?: Record<string, string[]> } };

/** Turns an ApiResult into serializable form state. Rate limits get a friendly sentence. */
export function toFormState(r: unknown, okMessage: string, fallback = "Something went wrong. Please try again."): FormState {
  const x = (r ?? {}) as ResultLike;
  if (x.ok) {
    const d = x.data as { id?: unknown } | undefined;
    return { status: "ok", message: okMessage, ...(x.meta?.simulated ? { simulated: true } : {}), ...(d && typeof d.id === "string" ? { id: d.id } : {}) };
  }
  const code = x.error?.code;
  if (code === "RATE_LIMITED") return { status: "error", code, message: RATE_LIMIT_MESSAGE };
  return {
    status: "error",
    ...(code ? { code } : {}),
    message: code === "VALIDATION" ? "Some fields need attention." : x.error?.message || fallback,
    ...(x.error?.fieldErrors ? { fieldErrors: x.error.fieldErrors } : {}),
  };
}

export function fieldError(s: FormState, name: string): string | undefined {
  return s.fieldErrors?.[name]?.[0];
}

/* ---------- reading form values (FormData / URLSearchParams both fit) ---------- */
export type ValueSource = { get(name: string): unknown; getAll(name: string): unknown[] };

export function str(g: ValueSource, name: string): string | undefined {
  const v = g.get(name);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}
export function checked(g: ValueSource, name: string): boolean {
  const v = g.get(name);
  return v === "on" || v === "1" || v === "true";
}
export function intIn(raw: string | undefined, min: number, max: number, fallback: number): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
function strings(g: ValueSource, name: string): string[] {
  return g.getAll(name).filter((v): v is string => typeof v === "string" && v.trim() !== "").map((v) => v.trim());
}

/* ---------- spot finder ---------- */
export type SpotFinderCommandInput = { budgetMinor?: number; currency: Currency; home?: string; causes: Cause[]; beginner: boolean; wantsCoaching: boolean; maxDeadlineDays?: number; race: string[] };

export function isCurrency(v: string | undefined): v is Currency { return !!v && (CURRENCY as readonly string[]).includes(v); }
export function isCause(v: string): v is Cause { return (CAUSE as readonly string[]).includes(v); }

/** `submitted` is true once any quiz field (or the hidden go=1) is present, so a bare /spot-finder shows the empty form. */
export function spotFinderFromParams(g: ValueSource): { command: SpotFinderCommandInput; submitted: boolean } {
  const cur = str(g, "currency");
  const budgetMinor = majorToMinor(str(g, "budget"));
  const days = str(g, "days");
  const home = str(g, "home");
  const command: SpotFinderCommandInput = {
    ...(budgetMinor !== undefined ? { budgetMinor } : {}),
    currency: isCurrency(cur) ? cur : "USD",
    ...(home ? { home: home.slice(0, 80) } : {}),
    causes: strings(g, "cause").filter(isCause),
    beginner: checked(g, "beginner"),
    wantsCoaching: checked(g, "coaching"),
    ...(days ? { maxDeadlineDays: intIn(days, 1, 365, 365) } : {}),
    race: strings(g, "race").map((s) => s.slice(0, 120)),
  };
  return { command, submitted: g.get("go") !== null && g.get("go") !== undefined };
}

export const DEADLINE_HORIZONS: { value: string; label: string }[] = [
  { value: "", label: "No preference" }, { value: "14", label: "Within 2 weeks" }, { value: "30", label: "Within 30 days" },
  { value: "60", label: "Within 60 days" }, { value: "90", label: "Within 90 days" },
];

export type ReasonTone = "ok" | "warn" | "bad" | "info" | "neutral";
export const FIT_REASON_LABEL: Record<FitReason, { label: string; tone: ReasonTone }> = {
  WITHIN_BUDGET: { label: "Within your budget", tone: "ok" },
  OVER_BUDGET: { label: "Over your budget", tone: "bad" },
  DEADLINE_OK: { label: "Deadline leaves time", tone: "ok" },
  DEADLINE_RISK: { label: "Deadline within a week", tone: "warn" },
  DEADLINE_PASSED: { label: "Deadline has passed", tone: "bad" },
  GEOGRAPHY_MATCH: { label: "Near where you are based", tone: "ok" },
  GEOGRAPHY_MISMATCH: { label: "Not in your area", tone: "warn" },
  LIABILITY_UNKNOWN: { label: "Shortfall policy unknown", tone: "warn" },
  LIABILITY_NONE: { label: "No shortfall liability indicated", tone: "ok" },
  COACHING_MATCH: { label: "Coaching offered", tone: "ok" },
  BEGINNER_OK: { label: "No experience required", tone: "ok" },
  EXPERIENCE_REQUIRED: { label: "Experience required", tone: "warn" },
  CAUSE_MATCH: { label: "Matches a cause you picked", tone: "ok" },
  APPLICATIONS_UNKNOWN: { label: "Applications may not be open", tone: "warn" },
  VERIFIED_RECENTLY: { label: "Confirmed recently", tone: "ok" },
  STALE_DATA: { label: "Details may be out of date", tone: "warn" },
};
export function reasonLabel(code: FitReason): string { return FIT_REASON_LABEL[code]?.label ?? code; }
/** Codes with no label (tripwire helper). */
export function missingReasonLabels(): string[] { return (FIT_REASON as readonly string[]).filter((c) => !FIT_REASON_LABEL[c as FitReason]?.label); }

export function signedWeight(n: number): string { return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0"; }

/* ---------- fundraising planner ---------- */
export type PlannerParams = { slug?: string; weeks: number; network: number; giftMinor: number; travelMinor?: number; raisedMinor?: number; submitted: boolean };
export function plannerFromParams(g: ValueSource): PlannerParams {
  const slug = str(g, "listing");
  const gift = majorToMinor(str(g, "gift"));
  const travel = majorToMinor(str(g, "travel"));
  const raised = majorToMinor(str(g, "raised"));
  return {
    ...(slug && /^[a-z0-9-]+$/.test(slug) && slug.length <= 120 ? { slug } : {}),
    weeks: intIn(str(g, "weeks"), 1, 52, 12),
    network: intIn(str(g, "network"), 1, 2000, 50),
    giftMinor: gift !== undefined && gift > 0 ? gift : 5000,
    ...(travel !== undefined ? { travelMinor: travel } : {}),
    ...(raised !== undefined ? { raisedMinor: raised } : {}),
    submitted: !!slug,
  };
}
export function progressPct(raisedMinor: number, goalMinor: number): number {
  if (goalMinor <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((raisedMinor / goalMinor) * 100)));
}
export function mockShareUrl(progressSlug: string): string { return `https://runforgood.example/progress/${progressSlug}`; }

/* ---------- report ---------- */
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  stale: "Information looks out of date",
  wrong_minimum: "Fundraising minimum is wrong",
  wrong_deadline: "Deadline is wrong",
  already_full: "The charity has no spots left",
  not_a_real_partner: "This charity is not an official partner",
  scam_or_unsafe: "Looks like a scam or unsafe",
  duplicate: "Duplicate of another listing",
  other: "Something else",
};
export function missingReportLabels(): string[] { return (REPORT_REASON as readonly string[]).filter((c) => !REPORT_REASON_LABEL[c as ReportReason]); }
export function isReportReason(v: string | undefined): v is ReportReason { return !!v && (REPORT_REASON as readonly string[]).includes(v); }
export function reportFromForm(g: ValueSource): Record<string, unknown> {
  const reason = str(g, "reason");
  const details = str(g, "details");
  const email = str(g, "reporterEmail");
  return {
    listingId: str(g, "listingId") ?? "",
    reason: isReportReason(reason) ? reason : reason ?? "",
    ...(details ? { details } : {}),
    ...(email ? { reporterEmail: email } : {}),
    hp: typeof g.get("hp") === "string" ? (g.get("hp") as string) : "",
  };
}

/* ---------- inquiry ---------- */
export const INQUIRY_MAX = 1000;
export function inquiryFromForm(g: ValueSource, listingId: string): Record<string, unknown> {
  return {
    listingId,
    runnerName: str(g, "runnerName") ?? "",
    runnerEmail: str(g, "runnerEmail") ?? "",
    message: str(g, "message") ?? "",
    consentShare: checked(g, "consentShare"),
    hp: typeof g.get("hp") === "string" ? (g.get("hp") as string) : "",
  };
}
export function remaining(text: string, max = INQUIRY_MAX): number { return max - text.length; }

/* ---------- outcomes + signals ---------- */
export const OUTCOME_CHOICES: { value: string; outcome: Outcome; label: string }[] = [
  { value: "applied", outcome: "runner_reported_applied", label: "I applied" },
  { value: "accepted", outcome: "accepted", label: "I was accepted" },
  { value: "rejected", outcome: "rejected", label: "I was not accepted" },
  { value: "waitlisted", outcome: "waitlisted", label: "I was waitlisted" },
  { value: "withdrawn", outcome: "withdrawn", label: "I withdrew" },
];
export function outcomeFromValue(v: string | undefined): Outcome | undefined {
  const c = OUTCOME_CHOICES.find((x) => x.value === v);
  return c && (OUTCOME as readonly string[]).includes(c.outcome) ? c.outcome : undefined;
}
export function outcomeFromForm(g: ValueSource, listingId: string): Record<string, unknown> {
  const note = str(g, "note");
  return { listingId, outcome: outcomeFromValue(str(g, "outcome")) ?? "", ...(note ? { note: note.slice(0, 300) } : {}) };
}

export const SIGNAL_CHOICES: { signal: ListingSignal; label: string; countKey: "contacted" | "looksOpen" | "looksClosed" }[] = [
  { signal: "contacted", label: "I contacted them", countKey: "contacted" },
  { signal: "looks_open", label: "Looks open", countKey: "looksOpen" },
  { signal: "looks_closed", label: "Looks closed", countKey: "looksClosed" },
];

/* ---------- alerts ---------- */
export function summariseQuery(q: Partial<ListingQuery> | Record<string, unknown> | undefined): string {
  const x = (q ?? {}) as Partial<ListingQuery>;
  const parts: string[] = [];
  const list = (a: readonly string[] | undefined) => (a ?? []).filter((v) => typeof v === "string" || typeof v === "number");
  if (x.cause?.length) parts.push(`causes: ${x.cause.map((c) => CAUSE_LABEL[c] ?? c).join(", ")}`);
  if (x.event?.length) parts.push(`distances: ${x.event.map((e) => (EVENT_LABEL as Record<string, string>)[e] ?? e).join(", ")}`);
  if (x.race?.length) parts.push(`races: ${list(x.race).join(", ")}`);
  if (x.applicationStatus?.length) parts.push(`status: ${x.applicationStatus.join(", ")}`);
  if (x.location) parts.push(`near "${x.location}"`);
  if (typeof x.minFundraisingMax === "number") parts.push(`minimum up to ${x.minFundraisingMax / 100}`);
  if (x.deadlineBefore) parts.push(`deadline before ${x.deadlineBefore}`);
  if (x.coaching) parts.push("coaching offered");
  if (x.noExperienceNeeded) parts.push("no experience needed");
  if (x.availableOnly) parts.push("confirmed accepting only");
  if (x.q) parts.push(`matching "${x.q}"`);
  return parts.length ? `Spots with ${parts.join("; ")}` : "Every listing on the board";
}

export function isFrequency(v: string | undefined): v is AlertFrequency { return !!v && (ALERT_FREQUENCY as readonly string[]).includes(v); }

export function alertFromForm(g: ValueSource, nowIso: string): Record<string, unknown> {
  let query: unknown = {};
  const raw = str(g, "query");
  if (raw) { try { query = JSON.parse(raw); } catch { query = {}; } }
  const freq = str(g, "frequency");
  return {
    email: str(g, "email") ?? "",
    query,
    frequency: isFrequency(freq) ? freq : "weekly",
    timezone: str(g, "timezone") ?? "UTC",
    consent: checked(g, "consent") ? { policyVersion: POLICY_VERSION, acceptedAt: nowIso } : undefined,
    hp: typeof g.get("hp") === "string" ? (g.get("hp") as string) : "",
  };
}

export function prefsFromForm(g: ValueSource, token: string): Record<string, unknown> {
  const freq = str(g, "frequency");
  const s = str(g, "quietStart");
  const e = str(g, "quietEnd");
  const tz = str(g, "timezone");
  const quiet = s !== undefined && e !== undefined && s !== "none" ? { startHour: intIn(s, 0, 23, 22), endHour: intIn(e, 0, 23, 7) } : undefined;
  return { token, ...(isFrequency(freq) ? { frequency: freq } : {}), ...(quiet ? { quietHours: quiet } : {}), ...(tz ? { timezone: tz.slice(0, 64) } : {}) };
}

export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at < 1) return "your email address";
  return `${email[0]}***${email.slice(at)}`;
}
export function hourLabel(h: number): string { return `${String(h).padStart(2, "0")}:00`; }
export const HOURS: number[] = Array.from({ length: 24 }, (_, i) => i);
