import { ROUTES } from "@/contract/routes";
import type { Role } from "@/contract/enums";

export const DEMO_ROLE_COOKIE = "rf_demo_role";
export const DEMO_ROLE_MAX_AGE_S = 8 * 60 * 60;

export type RoleCard = { role: Role; title: string; summary: string; can: string[]; href: string; linkLabel: string };

export const ROLE_CARDS: RoleCard[] = [
  { role: "anon", title: "Visitor (not signed in)", summary: "The default public experience.", can: ["Browse, filter and compare spots", "Use the spot finder and planner", "Request alerts and report problems"], href: ROUTES.spots(), linkLabel: "Go to the board" },
  { role: "runner", title: "Runner", summary: "A signed-in runner with saved items.", can: ["Everything a visitor can do", "Save spots and filter presets", "Review your saved list"], href: ROUTES.saved(), linkLabel: "Go to saved spots" },
  { role: "charity_member", title: "Charity member", summary: "Staff at Demo Charity 01.", can: ["View and edit your charity's listings", "Answer runner inquiries", "Cannot delete listings or invite members"], href: ROUTES.dash.inquiries(), linkLabel: "Go to inquiries" },
  { role: "charity_owner", title: "Charity owner", summary: "Owner of Demo Charity 01.", can: ["Everything a member can do", "Create, delete and confirm listings", "Invite members and manage the embed widget"], href: ROUTES.dash.listings(), linkLabel: "Go to your listings" },
  { role: "moderator", title: "Moderator", summary: "Trust and safety reviewer.", can: ["Review reports and duplicates", "Moderate listings", "Verify charities"], href: ROUTES.admin.reports(), linkLabel: "Go to reports" },
  { role: "admin", title: "Admin", summary: "Full operator access.", can: ["Everything a moderator can do", "Manage races, sources and the audit log", "See KPIs and email previews"], href: ROUTES.admin.root(), linkLabel: "Go to admin" },
];

export const isDemoRole = (v: unknown): v is Role => typeof v === "string" && ROLE_CARDS.some((c) => c.role === v);
