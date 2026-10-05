import { EMAIL_POLICY, SEND_PRIORITY } from "@/contract/email";
import type { EmailCategory } from "@/contract/enums";
import { canSend, sendBudget, type Suppression } from "./policy";

export const MAX_ATTEMPTS = 3;

export type OutboxStatus = "queued" | "sent" | "skipped" | "failed" | "dead";
export type OutboxMessage = {
  id: string;
  key: string; // idempotency key
  template: string;
  category: EmailCategory;
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
  ref?: string; // what the message is about (listing id, alert id) for cooldowns
  hasConfirmedConsent: boolean;
  status: OutboxStatus;
  attempts: number;
  createdAt: string;
  runAfter?: string;
  sentAt?: string;
  lastError?: string;
  skipReason?: string;
};
export type Outbox = { messages: OutboxMessage[] };
export type EnqueueInput = Omit<OutboxMessage, "id" | "status" | "attempts" | "createdAt" | "sentAt" | "lastError" | "skipReason">;

export type TransportResult = { ok: true; id?: string } | { ok: false; error: string };
export interface Transport { send(msg: OutboxMessage): Promise<TransportResult> }

export const createOutbox = (): Outbox => ({ messages: [] });

export function enqueue(ob: Outbox, input: EnqueueInput, now: string): { created: boolean; message: OutboxMessage } {
  const existing = ob.messages.find((m) => m.key === input.key);
  if (existing) return { created: false, message: existing };
  const message: OutboxMessage = { ...input, id: `msg-${ob.messages.length + 1}`, status: "queued", attempts: 0, createdAt: now };
  ob.messages.push(message);
  return { created: true, message };
}

export function markSent(m: OutboxMessage, now: string): void { m.status = "sent"; m.sentAt = now; m.attempts += 1; delete m.lastError; }
export function markSkipped(m: OutboxMessage, reason: string): void { m.status = "skipped"; m.skipReason = reason; }
export function markFailed(m: OutboxMessage, error: string): void {
  m.attempts += 1;
  m.lastError = error;
  m.status = m.attempts >= MAX_ATTEMPTS ? "dead" : "failed";
}

export type DrainResult = { sent: number; skipped: number; failed: number; dead: number; deferred: number };

export async function drain(
  ob: Outbox, now: string, cap: number, transport: Transport,
  opts?: { sentToday?: number; suppressionFor?: (to: string) => Suppression },
): Promise<DrainResult> {
  const res: DrainResult = { sent: 0, skipped: 0, failed: 0, dead: 0, deferred: 0 };
  const due = ob.messages.filter((m) => (m.status === "queued" || m.status === "failed") && (!m.runAfter || m.runAfter <= now));
  const ready: OutboxMessage[] = [];
  for (const m of due) {
    const d = canSend({ category: m.category, hasConfirmedConsent: m.hasConfirmedConsent, suppression: opts?.suppressionFor?.(m.to) ?? { global: false, categories: [] } });
    if (!d.allowed) { markSkipped(m, d.reason); res.skipped++; } else ready.push(m);
  }
  const { send, defer } = sendBudget(ready.map((m) => ({ category: m.category, item: m })), opts?.sentToday ?? 0, cap);
  res.deferred = defer.length; // stay queued for the next run
  for (const { item: m } of send) {
    let r: TransportResult;
    try { r = await transport.send(m); } catch (e) { r = { ok: false, error: e instanceof Error ? e.message : "transport error" }; }
    if (r.ok) { markSent(m, now); res.sent++; }
    else { markFailed(m, r.error); if (m.status === "dead") res.dead++; else res.failed++; }
  }
  return res;
}

/** Collects messages in memory; never sends. Used in demo/preview. */
export function sinkTransport(): Transport & { sent: OutboxMessage[] } {
  const sent: OutboxMessage[] = [];
  return { sent, async send(msg) { sent.push({ ...msg }); return { ok: true, id: `sink-${sent.length}` }; } };
}

/** Real transport. Construct ONLY when RESEND_API_KEY exists (runtime.mail === "resend"). */
export function resendTransport(apiKey: string, fetchImpl: typeof fetch = fetch): Transport {
  if (!apiKey) throw new Error("resendTransport requires an API key");
  return {
    async send(msg) {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": msg.key },
        body: JSON.stringify({ from: EMAIL_POLICY[msg.category].sender, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text, ...(msg.headers ? { headers: msg.headers } : {}) }),
      });
      if (!res.ok) return { ok: false, error: `resend ${res.status}` };
      let id: string | undefined;
      try { const j = (await res.json()) as { id?: string }; id = j.id; } catch { /* body optional */ }
      return { ok: true, ...(id ? { id } : {}) };
    },
  };
}

export const priorityRank = (c: EmailCategory): number => SEND_PRIORITY.indexOf(c);
