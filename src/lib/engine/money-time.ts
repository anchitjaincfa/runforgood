import type { Currency, Iso } from "@/contract";

export const DAY_MS = 86_400_000;

/**
 * Integer minor units -> "$2,500" / "£2,000" / "$2,500.50". Whole amounts have no decimals, non-whole show 2.
 * Negative values are formatted with a leading "-" (guarded: never throws, non-finite becomes 0).
 */
export function formatMoney(minor: number, currency: Currency, locale = "en-US"): string {
  const safe = Number.isFinite(minor) ? Math.round(minor) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const whole = abs % 100 === 0;
  const fmt = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
  const out = fmt.format(abs / 100).replace(/ /g, " ");
  return neg ? `-${out}` : out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Format an ISO instant in an IANA timezone, DST-correct. Output is built from formatToParts so it does not
 * depend on ICU punctuation: "Nov 1, 2026" or, with withTime, "Nov 1, 2026, 1:30 AM EDT".
 * Ambiguity note: on a fall-back night the same wall-clock time occurs twice; we always format the exact
 * instant, and the tz abbreviation (EDT vs EST) disambiguates. 2026-11-01T05:30:00Z is 1:30 AM EDT (first pass).
 */
export function formatInTz(iso: Iso, timeZone: string, opts?: { withTime?: boolean }): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const withTime = !!opts?.withTime;
  let parts: Intl.DateTimeFormatPart[];
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      ...(withTime ? { hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" as const } : {}),
    });
    parts = fmt.formatToParts(new Date(ms));
  } catch {
    return iso;
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const month = MONTHS[Number(get("month")) - 1] ?? get("month");
  const date = `${month} ${get("day")}, ${get("year")}`;
  if (!withTime) return date;
  return `${date}, ${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()} ${get("timeZoneName")}`;
}

/** Whole days from a to b (signed, truncated toward zero). */
export function daysBetween(a: Iso, b: Iso): number {
  const d = (Date.parse(b) - Date.parse(a)) / DAY_MS;
  return Number.isFinite(d) ? Math.trunc(d) : 0;
}

/** Month number (1-12) of an instant in a timezone. */
export function monthInTz(iso: Iso, timeZone: string): number {
  try {
    return Number(new Intl.DateTimeFormat("en-US", { timeZone, month: "numeric" }).format(new Date(iso)));
  } catch {
    return new Date(iso).getUTCMonth() + 1;
  }
}
