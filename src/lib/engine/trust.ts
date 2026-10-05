import type { FreshnessStatus, Iso, ListingKind } from "@/contract";
import type { ListingRow } from "@/contract/models";
import { daysBetween } from "./money-time";

/**
 * expired if deadlineAt < now; else by age of lastConfirmedAt: <=14d fresh, 15-30d aging, >30d stale.
 * Never confirmed => stale, EXCEPT official_roster_only which is never "fresh" (unconfirmed => "aging").
 */
export function deriveFreshness(
  l: { lastConfirmedAt?: string; deadlineAt?: string; listingKind: ListingKind },
  now: Iso,
): FreshnessStatus {
  if (l.deadlineAt && Date.parse(l.deadlineAt) < Date.parse(now)) return "expired";
  const roster = l.listingKind === "official_roster_only";
  if (!l.lastConfirmedAt) return roster ? "aging" : "stale";
  const age = daysBetween(l.lastConfirmedAt, now);
  if (age > 30) return "stale";
  if (roster) return "aging";
  return age <= 14 ? "fresh" : "aging";
}

function agoText(from: string, now: Iso): string {
  const d = daysBetween(from, now);
  return d <= 0 ? "today" : `${d}d ago`;
}

/** The ONLY place trust labels are computed. */
export function trustLabel(
  l: Pick<ListingRow, "verificationStatus" | "lastConfirmedAt" | "listingKind" | "disputed" | "isDemo">,
  freshness: FreshnessStatus,
  now: Iso,
): string {
  const ago = l.lastConfirmedAt ? ` · ${agoText(l.lastConfirmedAt, now)}` : "";
  let base: string;
  let suffix = "";
  if (l.disputed || l.verificationStatus === "disputed") {
    base = "Disputed — under review";
  } else if (l.listingKind === "official_roster_only") {
    base = "Partner listed; current applications unknown";
  } else {
    switch (l.verificationStatus) {
      case "charity_confirmed": base = `Confirmed by charity${ago}`; break;
      case "admin_verified": base = `Verified by Run for Good${ago}`; break;
      case "source_verified": base = `Verified from public source${ago}`; break;
      default: base = "Unconfirmed";
    }
    if (freshness === "stale") suffix = " · may be out of date";
    else if (freshness === "expired") suffix = " · deadline passed";
  }
  return `${l.isDemo ? "Demo · " : ""}${base}${suffix}`;
}

/**
 * Visibility on the public board. Hidden / soft-deleted: never. Roster-only: visible (until hidden).
 * Expired listings (deadline < now) are hidden from the default board unless includeStale (treated as "old data").
 * Stale (>30d since confirmation, or never confirmed non-roster) hidden unless includeStale.
 */
export function isPublicVisible(l: ListingRow, now: Iso, includeStale: boolean): boolean {
  if (l.hidden || l.softDeletedAt) return false;
  if (includeStale) return true;
  const f = deriveFreshness(l, now);
  if (f === "expired") return false;
  if (l.listingKind === "official_roster_only") return true;
  return f !== "stale";
}

export const isConfirmedVerification = (l: Pick<ListingRow, "verificationStatus">) =>
  l.verificationStatus === "charity_confirmed" || l.verificationStatus === "admin_verified";

/** Counts toward confirmedAcceptingCount (caller checks visibility). Roster-only never. */
export function isConfirmedAccepting(l: ListingRow, now: Iso): boolean {
  return (
    l.applicationStatus === "accepting" &&
    l.listingKind !== "official_roster_only" &&
    !l.disputed &&
    isConfirmedVerification(l) &&
    (l.inventoryLevel === "available" || l.inventoryLevel === "limited") &&
    deriveFreshness(l, now) !== "expired"
  );
}

export function isUnknownPartner(l: ListingRow): boolean {
  return l.listingKind === "official_roster_only" || (l.inventoryLevel === "unknown" && !isConfirmedVerification(l));
}

type ActionableCore = {
  disputed: boolean;
  listingKind: ListingRow["listingKind"];
  applicationStatus: ListingRow["applicationStatus"];
  inventoryLevel: ListingRow["inventoryLevel"];
  freshness: FreshnessStatus;
};
function actionableCore(c: ActionableCore): boolean {
  return (
    !c.disputed &&
    c.listingKind !== "official_roster_only" &&
    (c.applicationStatus === "accepting" || c.applicationStatus === "waitlist") &&
    (c.inventoryLevel === "available" || c.inventoryLevel === "limited") &&
    (c.freshness === "fresh" || c.freshness === "aging")
  );
}

/**
 * THE single "may be presented as currently actionable" predicate (digests, closing-soon, charity open count, feeds, calendar files).
 * Not hidden/soft-deleted, not disputed, not roster-only, accepting|waitlist, inventory available|limited, freshness fresh|aging
 * (freshness "expired" already means the deadline has passed). Demo handling is separate (callers decide).
 */
export function isActionableAvailability(l: ListingRow, now: Iso): boolean {
  if (l.hidden || l.softDeletedAt) return false;
  return actionableCore({
    disputed: l.disputed || l.verificationStatus === "disputed", listingKind: l.listingKind, applicationStatus: l.applicationStatus,
    inventoryLevel: l.inventoryLevel, freshness: deriveFreshness(l, now),
  });
}

/** Same predicate for already-built summaries (freshness is already computed against the request clock). Disputed is read from the trust label, which is only produced by trustLabel(). */
export function isActionableSummary(s: {
  listingKind: ListingRow["listingKind"]; applicationStatus: ListingRow["applicationStatus"]; inventoryLevel: ListingRow["inventoryLevel"];
  trust: { verificationStatus: ListingRow["verificationStatus"]; freshnessStatus: FreshnessStatus; label: string };
}): boolean {
  return actionableCore({
    disputed: s.trust.verificationStatus === "disputed" || s.trust.label.includes("Disputed"), listingKind: s.listingKind,
    applicationStatus: s.applicationStatus, inventoryLevel: s.inventoryLevel, freshness: s.trust.freshnessStatus,
  });
}
