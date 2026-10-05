// Pure helpers for system components.
import type { ErrorCode } from "@/contract/result";

export const THEME_KEY = "rf-theme";
export type Theme = "system" | "light" | "dark";
export function nextTheme(t: Theme): Theme { return t === "system" ? "light" : t === "light" ? "dark" : "system"; }
export function parseTheme(v: string | null | undefined): Theme { return v === "light" || v === "dark" ? v : "system"; }
export function themeLabel(t: Theme): string { return `Theme: ${t}. Switch to ${nextTheme(t)}.`; }

export const NAV_LINKS_DEF = [
  { key: "spots", label: "Spots" }, { key: "races", label: "Races" }, { key: "charities", label: "Charities" },
  { key: "spotFinder", label: "Spot Finder" }, { key: "guides", label: "Guides" },
] as const;

export const FRIENDLY_ERROR: Record<ErrorCode, string> = {
  VALIDATION: "Some of the information was not valid. Check the highlighted fields and try again.",
  UNAUTHENTICATED: "You need to sign in to do that.",
  FORBIDDEN: "Your account does not have access to this.",
  NOT_FOUND: "We could not find what you were looking for.",
  CONFLICT: "That changed while you were working. Reload and try again.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  PREVIEW_SIMULATED: "This was a preview. Nothing was saved.",
  INTERNAL: "Something went wrong on our side.",
};
export function retryHint(retryable: boolean): string | undefined { return retryable ? "This is usually temporary. Please try again in a few moments." : undefined; }
/** True when `pathname` is the nav target or beneath it (so /spots/abc highlights Spots). */
export function isActivePath(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false;
  const base = href.split("?")[0] ?? href;
  return base === "/" ? pathname === "/" : pathname === base || pathname.startsWith(base + "/");
}
