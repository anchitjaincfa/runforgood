import { deriveFreshness, toListingSummary, type DatasetIndex } from "@/lib/engine";
import { buildDailyDigest, buildDeadlineDigest, type DigestAlert } from "@/lib/email/digest";
import { enqueue, type Outbox } from "@/lib/email/outbox";
import { idempotencyKey, recipientHash } from "@/lib/email/policy";
import { renderEmail, type EmailId, type TemplateData } from "@/lib/email/templates";

export const REMINDER_AFTER_DAYS = 10;
export const REMINDER_COOLDOWN_DAYS = 7;
const DAY_MS = 86_400_000;

export type JobState = {
  alerts: DigestAlert[];
  outbox: Outbox; // mutated in place (live mode: DB rows)
  /** charity slug -> contact. Only charities with a contact on file get service emails. */
  charityContacts: Record<string, { email: string; name?: string }>;
};
export type DailyJobCounts = { alertsQueued: number; remindersQueued: number; hidden: number };

function queue<K extends EmailId>(ob: Outbox, id: K, data: TemplateData[K], to: string, key: string, now: string, ref: string, consent: boolean): boolean {
  const r = renderEmail(id, data);
  return enqueue(ob, { key, template: id, category: r.category, to, subject: r.subject, text: r.text, html: r.html, ...(r.headers ? { headers: r.headers } : {}), hasConfirmedConsent: consent, ref }, now).created;
}

/** Pure w.r.t. everything but state.outbox. `hidden` is the number of listings currently stale (hiding is derived at read time, nothing is written). */
export function runDailyJobs(idx: DatasetIndex, state: JobState, now: string): DailyJobCounts {
  const day = now.slice(0, 10);
  let alertsQueued = 0;
  let remindersQueued = 0;

  const daily = buildDailyDigest(idx, state.alerts, now);
  const gotDaily = new Set(daily.ready.map((e) => e.alertId));
  for (const e of daily.ready) {
    if (queue(state.outbox, e.template, e.data, e.to, e.key, now, e.alertId, true)) alertsQueued++;
  }
  const urgent = buildDeadlineDigest(idx, state.alerts.filter((a) => !gotDaily.has(a.id)), now);
  for (const e of urgent.ready) {
    if (queue(state.outbox, e.template, e.data, e.to, e.key, now, e.alertId, true)) alertsQueued++;
  }

  let hidden = 0;
  for (const l of idx.ds.listings) {
    if (l.hidden || l.softDeletedAt) continue;
    const fresh = deriveFreshness(l, now);
    if (fresh === "stale") hidden++;
    if (fresh === "expired") continue;
    const s = toListingSummary(idx, l, now);
    const contact = state.charityContacts[s.charity.slug];
    if (!contact) continue;
    const title = `${s.charity.name}: ${s.race.name} ${s.race.year} ${s.race.eventKind}`;
    const recent = state.outbox.messages.some((m) => m.ref === l.id && Date.parse(m.createdAt) > Date.parse(now) - REMINDER_COOLDOWN_DAYS * DAY_MS && (m.template === "confirm-listing-request" || m.template === "listing-expiry-reminder"));
    if (recent) continue;
    const parts = { recipientHash: recipientHash(contact.email), refId: l.id, day };
    if (l.listingKind === "official_roster_only") {
      const key = idempotencyKey("service", { template: "confirm-listing-request", ...parts });
      if (queue(state.outbox, "confirm-listing-request", { charityName: s.charity.name, listingId: l.id, listingTitle: title }, contact.email, key, now, l.id, false)) remindersQueued++;
    } else {
      const since = Date.parse(now) - Date.parse(l.lastConfirmedAt ?? l.createdAt);
      const days = Math.floor(since / DAY_MS);
      if (days > REMINDER_AFTER_DAYS) {
        const key = idempotencyKey("service", { template: "listing-expiry-reminder", ...parts });
        if (queue(state.outbox, "listing-expiry-reminder", { charityName: s.charity.name, listingId: l.id, listingTitle: title, daysSinceConfirmed: days }, contact.email, key, now, l.id, false)) remindersQueued++;
      }
    }
  }
  return { alertsQueued, remindersQueued, hidden };
}
