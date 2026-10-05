import type { EmailCategory } from "./enums";

export type EmailPolicy = {
  requiresConfirmedConsent: boolean;
  suppression: "none" | "category" | "global"; // what an unsubscribe/suppression blocks
  honorsGlobalSuppression: boolean;
  retentionDays: number;
  sender: string;
  idempotencyKeyParts: string[];
  autoSend: boolean; // manual_outreach is DRAFT-ONLY
};
export const EMAIL_POLICY: Record<EmailCategory, EmailPolicy> = {
  transactional: { requiresConfirmedConsent: false, suppression: "none", honorsGlobalSuppression: false, retentionDays: 30, sender: "Run for Good <no-reply@runforgood.example>", idempotencyKeyParts: ["template", "recipientHash", "refId"], autoSend: true },
  service: { requiresConfirmedConsent: false, suppression: "category", honorsGlobalSuppression: true, retentionDays: 90, sender: "Run for Good <hello@runforgood.example>", idempotencyKeyParts: ["template", "recipientHash", "refId", "day"], autoSend: true },
  subscription: { requiresConfirmedConsent: true, suppression: "category", honorsGlobalSuppression: true, retentionDays: 365, sender: "Run for Good Alerts <alerts@runforgood.example>", idempotencyKeyParts: ["alertId", "day"], autoSend: true },
  marketing: { requiresConfirmedConsent: true, suppression: "global", honorsGlobalSuppression: true, retentionDays: 365, sender: "Run for Good <news@runforgood.example>", idempotencyKeyParts: ["campaign", "recipientHash"], autoSend: false },
  manual_outreach: { requiresConfirmedConsent: false, suppression: "global", honorsGlobalSuppression: true, retentionDays: 365, sender: "(drafted for human to send)", idempotencyKeyParts: ["outreachId"], autoSend: false },
};
export const EMAIL_TEMPLATES = [
  { id: "magic-link", category: "transactional" }, { id: "inquiry-receipt", category: "transactional" },
  { id: "alert-confirm", category: "transactional" }, { id: "confirm-listing-request", category: "service" },
  { id: "listing-expiry-reminder", category: "service" }, { id: "report-resolution", category: "service" },
  { id: "alert-daily-digest", category: "subscription" }, { id: "alert-deadline-digest", category: "subscription" },
  { id: "outreach-charity-intro", category: "manual_outreach" },
] as const satisfies readonly { id: string; category: EmailCategory }[];
export const DAILY_SEND_CAP = 90; // Resend free = 100/day; keep headroom
export const SEND_PRIORITY: EmailCategory[] = ["transactional", "service", "subscription", "marketing", "manual_outreach"];
