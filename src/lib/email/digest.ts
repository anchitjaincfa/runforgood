import type { AlertFrequency } from "@/contract/enums";
import type { ListingSummary } from "@/contract/read-models";
import { listingQuerySchema, type ListingQuery } from "@/contract/query";
import { formatInTz, isActionableAvailability, searchListings, type DatasetIndex } from "@/lib/engine";
import { idempotencyKey } from "./policy";
import type { DigestItem, TemplateData } from "./templates";

const DAY_MS = 86_400_000;
export const DEADLINE_WINDOW_DAYS = 7;

export type DigestAlert = {
  id: string;
  email: string;
  confirmed: boolean;
  frequency: AlertFrequency;
  query: Partial<ListingQuery>;
  timezone: string;
  quietHours?: { startHour: number; endHour: number };
  /** listingId -> trust key seen at the last digest. Undefined = first run (baseline: nothing counts as changed). */
  trustSeen?: Record<string, string>;
};

export type DigestEntry = {
  alertId: string;
  to: string;
  template: "alert-daily-digest" | "alert-deadline-digest";
  key: string;
  data: TemplateData["alert-daily-digest"];
};
export type DigestSkip = { alertId: string; reason: "unconfirmed" | "quiet_hours" | "not_due" | "empty" | "bad_query" };
export type DigestResult = { ready: DigestEntry[]; skipped: DigestSkip[] };

export const trustKey = (s: ListingSummary): string => `${s.trust.verificationStatus}|${s.trust.freshnessStatus}`;

export function localHour(now: string, timeZone: string): number {
  try {
    const h = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).formatToParts(new Date(now)).find((p) => p.type === "hour")?.value;
    return Number(h ?? "0") % 24;
  } catch {
    return new Date(now).getUTCHours();
  }
}
function localWeekday(now: string, timeZone: string): string {
  try { return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(new Date(now)); } catch { return "Mon"; }
}

export function inQuietHours(now: string, timeZone: string, qh?: { startHour: number; endHour: number }): boolean {
  if (!qh || qh.startHour === qh.endHour) return false;
  const h = localHour(now, timeZone);
  return qh.startHour < qh.endHour ? h >= qh.startHour && h < qh.endHour : h >= qh.startHour || h < qh.endHour;
}

function daysUntil(iso: string, now: string): number {
  return Math.ceil((Date.parse(iso) - Date.parse(now)) / DAY_MS);
}
export function deadlineSoon(s: ListingSummary, now: string): boolean {
  if (!s.deadlineAt) return false;
  if (s.applicationStatus !== "accepting" && s.applicationStatus !== "waitlist") return false;
  const t = Date.parse(s.deadlineAt);
  return t >= Date.parse(now) && t <= Date.parse(now) + DEADLINE_WINDOW_DAYS * DAY_MS;
}

function toItem(s: ListingSummary, now: string, reason: string): DigestItem {
  return {
    slug: s.slug,
    title: `${s.charity.name}: ${s.race.name} ${s.race.year} ${s.race.eventKind}`,
    trustLabel: s.trust.label,
    reason,
    ...(s.deadlineAt ? { deadlineLabel: formatInTz(s.deadlineAt, s.race.timezone, { withTime: true }) } : {}),
    isDemo: s.isDemo,
  };
}

function matches(idx: DatasetIndex, a: DigestAlert, now: string): ListingSummary[] | undefined {
  const parsed = listingQuerySchema.safeParse({ ...a.query, cursor: undefined, limit: 50 });
  if (!parsed.success) return undefined;
  // Availability digests only include actionable listings (not roster-only, disputed, stale, expired, closed or unknown-inventory).
  return searchListings(idx, parsed.data, now).items.filter((s) => { const row = idx.listingById.get(s.id); return !!row && isActionableAvailability(row, now); });
}

function build(idx: DatasetIndex, alerts: DigestAlert[], now: string, kind: "daily" | "deadline"): DigestResult {
  const day = now.slice(0, 10);
  const ready: DigestEntry[] = [];
  const skipped: DigestSkip[] = [];
  for (const a of alerts) {
    if (!a.confirmed) { skipped.push({ alertId: a.id, reason: "unconfirmed" }); continue; }
    if (kind === "daily" && a.frequency === "weekly" && localWeekday(now, a.timezone) !== "Mon") { skipped.push({ alertId: a.id, reason: "not_due" }); continue; }
    if (inQuietHours(now, a.timezone, a.quietHours)) { skipped.push({ alertId: a.id, reason: "quiet_hours" }); continue; }
    const found = matches(idx, a, now);
    if (!found) { skipped.push({ alertId: a.id, reason: "bad_query" }); continue; }
    const items: DigestItem[] = [];
    for (const s of found) {
      const soon = deadlineSoon(s, now);
      const changed = kind === "daily" && !!a.trustSeen && a.trustSeen[s.id] !== trustKey(s);
      if (soon) items.push(toItem(s, now, `Deadline in ${daysUntil(s.deadlineAt as string, now)} day(s)`));
      else if (changed) items.push(toItem(s, now, "Trust status changed since your last digest"));
    }
    if (items.length === 0) { skipped.push({ alertId: a.id, reason: "empty" }); continue; }
    const template = kind === "daily" ? "alert-daily-digest" : "alert-deadline-digest";
    const keyId = kind === "daily" ? a.id : `${a.id}:deadline`;
    ready.push({ alertId: a.id, to: a.email, template, key: idempotencyKey("subscription", { alertId: keyId, day }), data: { alertId: a.id, day, items } });
  }
  return { ready, skipped };
}

export const buildDailyDigest = (idx: DatasetIndex, alerts: DigestAlert[], now: string): DigestResult => build(idx, alerts, now, "daily");
export const buildDeadlineDigest = (idx: DatasetIndex, alerts: DigestAlert[], now: string): DigestResult => build(idx, alerts, now, "deadline");
