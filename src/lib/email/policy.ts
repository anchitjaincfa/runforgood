import { createHash } from "node:crypto";
import { DAILY_SEND_CAP, EMAIL_POLICY, SEND_PRIORITY } from "@/contract/email";
import type { EmailCategory } from "@/contract/enums";

export type Suppression = { global: boolean; categories: string[] };
export type SendDecision = { allowed: true } | { allowed: false; reason: "draft_only" | "no_consent" | "suppressed_global" | "suppressed_category" };

export function canSend(input: { category: EmailCategory; hasConfirmedConsent: boolean; suppression: Suppression }): SendDecision {
  const { category, hasConfirmedConsent, suppression } = input;
  if (category === "manual_outreach") return { allowed: false, reason: "draft_only" };
  if (category === "transactional") return { allowed: true };
  if (suppression.global) return { allowed: false, reason: "suppressed_global" };
  if (EMAIL_POLICY[category].requiresConfirmedConsent && !hasConfirmedConsent) return { allowed: false, reason: "no_consent" };
  if (suppression.categories.includes(category)) return { allowed: false, reason: "suppressed_category" };
  return { allowed: true };
}

const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");

export function recipientHash(email: string): string {
  return sha256(email.trim().toLowerCase()).slice(0, 16);
}

/** Stable key built from exactly the parts EMAIL_POLICY lists for the category, in that order. Throws if a part is missing. */
export function idempotencyKey(category: EmailCategory, parts: Record<string, string>): string {
  const names = EMAIL_POLICY[category].idempotencyKeyParts;
  const vals = names.map((n) => {
    const v = parts[n];
    if (typeof v !== "string" || v.length === 0) throw new Error(`idempotencyKey(${category}): missing part "${n}"`);
    return v;
  });
  return sha256([category, ...vals].join("\u0000"));
}

/** Resend free tier allows 100/day; DAILY_SEND_CAP keeps headroom. Transactional may use the headroom. */
export const HARD_SEND_CAP = 100;

export type BudgetItem<T> = { category: EmailCategory; item: T };

/** Orders by SEND_PRIORITY (stable) then spends the budget; lower priorities are deferred first. */
export function sendBudget<T>(items: BudgetItem<T>[], alreadySentToday: number, cap: number = DAILY_SEND_CAP, hardCap: number = HARD_SEND_CAP): { send: BudgetItem<T>[]; defer: BudgetItem<T>[] } {
  const ordered = items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => SEND_PRIORITY.indexOf(a.it.category) - SEND_PRIORITY.indexOf(b.it.category) || a.i - b.i)
    .map((x) => x.it);
  const send: BudgetItem<T>[] = [];
  const defer: BudgetItem<T>[] = [];
  let used = alreadySentToday;
  for (const it of ordered) {
    const limit = it.category === "transactional" ? hardCap : cap;
    if (used < limit) { send.push(it); used++; } else defer.push(it);
  }
  return { send, defer };
}
