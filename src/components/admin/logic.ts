// Pure helpers for the admin + organizer workstream (no server-only imports; safe in tests and client bundles).
import type { Role, ModerationAction } from "@/contract/enums";
import type { AdminListingRow, KpiView } from "@/contract/read-models";
import type { ApiResult } from "@/contract/result";
import { ROUTES } from "@/contract/routes";

export const STAFF_ROLES: Role[] = ["moderator", "admin"];
/** Pages whose operations are admin-only (moderators see a FORBIDDEN state). */
export const ADMIN_ONLY_PATHS: readonly string[] = ["/admin/audit"];
/** Pages where part of the page (writes) is admin-only. */
export const ADMIN_ONLY_WRITES: readonly string[] = ["/admin/races", "/admin/sources"];

export type PageAccess = "allow" | "readonly" | "forbidden" | "denied";
/** Role-gate decision for the admin area. denied = not staff at all (Unauthorized); forbidden = staff but admin-only page. */
export function pageAccess(role: Role, path: string): PageAccess {
  if (!STAFF_ROLES.includes(role)) return "denied";
  if (role === "admin") return "allow";
  if (ADMIN_ONLY_PATHS.includes(path)) return "forbidden";
  if (ADMIN_ONLY_WRITES.includes(path)) return "readonly";
  return "allow";
}
export const canEnterAdmin = (role: Role): boolean => STAFF_ROLES.includes(role);

export type AdminNavItem = { href: string; label: string; adminOnly?: boolean };
export const ADMIN_NAV: AdminNavItem[] = [
  { href: ROUTES.admin.root(), label: "Overview" },
  { href: ROUTES.admin.charities(), label: "Charities" },
  { href: ROUTES.admin.listings(), label: "Listings" },
  { href: ROUTES.admin.reports(), label: "Reports" },
  { href: ROUTES.admin.races(), label: "Races and claims" },
  { href: ROUTES.admin.duplicates(), label: "Duplicates" },
  { href: ROUTES.admin.conflicts(), label: "Conflicts" },
  { href: ROUTES.admin.triage(), label: "Triage" },
  { href: ROUTES.admin.freshness(), label: "Freshness" },
  { href: ROUTES.admin.sources(), label: "Sources" },
  { href: ROUTES.admin.emails(), label: "Emails" },
  { href: ROUTES.admin.outreach(), label: "Outreach" },
  { href: ROUTES.admin.kpis(), label: "KPIs" },
  { href: ROUTES.admin.audit(), label: "Audit log", adminOnly: true },
];

export function roleBannerText(role: Role): string {
  if (role === "admin") return "Signed in as admin (demo): full access.";
  if (role === "moderator") return "Signed in as moderator (demo): read access plus moderation. Race edits, source allowlist edits, claim decisions and the audit log are admin-only.";
  return "No staff access.";
}

/** Serializable result of a server action. */
export type ActionState = { ok: boolean; message: string; fieldErrors?: Record<string, string[]>; simulated?: boolean } | null;
export function toActionState(res: ApiResult<unknown>, okMessage: string): ActionState {
  if (res.ok) return { ok: true, message: okMessage, simulated: res.meta?.simulated === true };
  return { ok: false, message: res.error.code === "FORBIDDEN" ? "Forbidden: your role may not do this." : res.error.code === "UNAUTHENTICATED" ? "Sign in required." : res.error.message, ...(res.error.fieldErrors ? { fieldErrors: res.error.fieldErrors } : {}) };
}
export function flattenFieldErrors(fe: Record<string, string[]> | undefined): string[] {
  if (!fe) return [];
  return Object.entries(fe).flatMap(([k, v]) => v.map((m) => `${k === "_" ? "form" : k}: ${m}`));
}

export const MODERATION_LABEL: Record<ModerationAction, string> = {
  hide: "Hide from public", unhide: "Unhide", mark_disputed: "Mark disputed", clear_dispute: "Clear dispute", soft_delete: "Soft delete", restore: "Restore",
};
/** Only the moderation actions that make sense for the row's current state. */
export function availableActions(row: Pick<AdminListingRow, "hidden" | "disputed" | "softDeleted">): ModerationAction[] {
  if (row.softDeleted) return ["restore"];
  return [row.hidden ? "unhide" : "hide", row.disputed ? "clear_dispute" : "mark_disputed", "soft_delete"];
}

export type GuardrailRow = { label: string; have: string; need: string; pass: boolean };
export function guardrailRows(g: KpiView["liveModeGuardrail"]): GuardrailRow[] {
  return [
    { label: "Verified listings", have: String(g.haveListings), need: `at least ${g.requiredListings}`, pass: g.haveListings >= g.requiredListings },
    { label: "Race editions covered", have: String(g.haveEditions), need: `at least ${g.requiredEditions}`, pass: g.haveEditions >= g.requiredEditions },
    { label: "Accuracy audit pass rate", have: `${g.auditPassPct}%`, need: `at least ${g.auditRequiredPct}%`, pass: g.auditPassPct >= g.auditRequiredPct },
    { label: "Median confirmation age (days)", have: String(g.medianAgeDays), need: `at most ${g.maxMedianAgeDays}`, pass: g.medianAgeDays <= g.maxMedianAgeDays },
  ];
}

export function fmtWhen(iso?: string): string { return iso ? `${iso.slice(0, 16).replace("T", " ")} UTC` : "-"; }

export const COMMON_TIMEZONES = [
  "UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto", "America/Vancouver", "America/Sao_Paulo",
  "Europe/London", "Europe/Dublin", "Europe/Paris", "Europe/Berlin", "Europe/Madrid", "Europe/Amsterdam", "Europe/Rome",
  "Asia/Tokyo", "Asia/Seoul", "Asia/Singapore", "Asia/Dubai", "Australia/Sydney", "Australia/Melbourne", "Pacific/Auckland",
] as const;

/** Outreach funnel: counts by status for the 50-charity campaign. */
export const CAMPAIGN_TARGET = 50;
export function outreachFunnel(rows: { status: string }[], statuses: readonly string[]): { status: string; count: number }[] {
  return statuses.map((s) => ({ status: s, count: rows.filter((r) => r.status === s).length }));
}
