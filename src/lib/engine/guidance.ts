import type { z } from "zod";
import type { spotFinderCommand, plannerCommand, CostExposure, FitReason, FitResult, Iso, ListingDetail, PlannerOutput } from "@/contract";
import type { ListingRow } from "@/contract/models";
import { byDeadlineThenId, toListingDetail, toListingSummary } from "./builders";
import { ctxOf, type DatasetIndex } from "./dataset";
import { DAY_MS, formatInTz, formatMoney } from "./money-time";
import { tokenize } from "./search";
import { deriveFreshness, isConfirmedVerification, isPublicVisible } from "./trust";

type SpotFinderInput = z.output<typeof spotFinderCommand>;
type PlannerInput = z.output<typeof plannerCommand>;

export const FIT_WEIGHTS: Record<FitReason, number> = {
  WITHIN_BUDGET: 20, OVER_BUDGET: -25, DEADLINE_OK: 10, DEADLINE_RISK: -5, DEADLINE_PASSED: -100,
  GEOGRAPHY_MATCH: 15, GEOGRAPHY_MISMATCH: -5, LIABILITY_UNKNOWN: -5, LIABILITY_NONE: 8, COACHING_MATCH: 10,
  BEGINNER_OK: 10, EXPERIENCE_REQUIRED: -15, CAUSE_MATCH: 15, APPLICATIONS_UNKNOWN: -30, VERIFIED_RECENTLY: 10, STALE_DATA: -15,
};

export const FIT_TEMPLATES: Record<FitReason, string> = {
  WITHIN_BUDGET: "The fundraising minimum is within your budget.",
  OVER_BUDGET: "The fundraising minimum is above your budget.",
  DEADLINE_OK: "The application deadline leaves you time to apply.",
  DEADLINE_RISK: "The application deadline is within a week, so you would need to apply quickly.",
  DEADLINE_PASSED: "The application deadline has passed.",
  GEOGRAPHY_MATCH: "The race or charity is near where you said you are based.",
  GEOGRAPHY_MISMATCH: "The race is not in the area you said you are based.",
  LIABILITY_UNKNOWN: "It is not stated what happens if you fall short of the minimum, so check with the charity.",
  LIABILITY_NONE: "No personal liability for a fundraising shortfall is indicated.",
  COACHING_MATCH: "Coaching is offered, as you asked.",
  BEGINNER_OK: "No previous race experience is required.",
  EXPERIENCE_REQUIRED: "Previous race experience is required, which may not suit a beginner.",
  CAUSE_MATCH: "The charity supports a cause you selected.",
  APPLICATIONS_UNKNOWN: "This is a partner-roster entry; whether applications are open is unknown.",
  VERIFIED_RECENTLY: "The charity or Run for Good confirmed these details recently.",
  STALE_DATA: "These details have not been confirmed recently and may be out of date.",
};

function fitReasons(idx: DatasetIndex, l: ListingRow, a: SpotFinderInput, now: Iso): FitReason[] {
  const c = ctxOf(idx, l);
  const r: FitReason[] = [];
  const roster = l.listingKind === "official_roster_only";
  if (a.budgetMinor !== undefined && l.minimumMinor !== undefined && l.currency === a.currency) {
    r.push(l.minimumMinor <= a.budgetMinor ? "WITHIN_BUDGET" : "OVER_BUDGET");
  }
  if (l.deadlineAt) {
    const days = (Date.parse(l.deadlineAt) - Date.parse(now)) / DAY_MS;
    if (days < 0) r.push("DEADLINE_PASSED");
    else if (days < 7) r.push("DEADLINE_RISK");
    else if (a.maxDeadlineDays === undefined || days <= a.maxDeadlineDays) r.push("DEADLINE_OK");
  }
  if (a.home && a.home.trim()) {
    const hay = tokenize(`${c.series.city} ${c.series.region ?? ""} ${c.series.countryCode} ${c.charity.city ?? ""} ${l.trainingGeography.join(" ")}`);
    const want = tokenize(a.home);
    r.push(want.length && want.some((t) => hay.some((h) => h === t || (t.length >= 3 && h.startsWith(t)))) ? "GEOGRAPHY_MATCH" : "GEOGRAPHY_MISMATCH");
  }
  if (!roster) {
    if (l.shortfallPolicy === "none" || l.fundraisingIsLiability === false) r.push("LIABILITY_NONE");
    else if (l.fundraisingIsLiability === undefined || l.shortfallPolicy === "unknown") r.push("LIABILITY_UNKNOWN");
  }
  if (a.wantsCoaching && l.coaching) r.push("COACHING_MATCH");
  if (a.beginner) r.push(l.experienceRequired ? "EXPERIENCE_REQUIRED" : "BEGINNER_OK");
  if (a.causes.length && a.causes.some((x) => c.charity.causes.includes(x))) r.push("CAUSE_MATCH");
  if (roster) r.push("APPLICATIONS_UNKNOWN");
  const f = deriveFreshness(l, now);
  if (!roster && f === "fresh" && isConfirmedVerification(l)) r.push("VERIFIED_RECENTLY");
  if (f === "stale") r.push("STALE_DATA");
  return r;
}

/** Deterministic weighted reason-code ranking. Never LLM. Ties: deadline asc, then id. */
export function rankFit(idx: DatasetIndex, a: SpotFinderInput, now: Iso): FitResult[] {
  const out: { l: ListingRow; res: FitResult }[] = [];
  for (const l of idx.ds.listings) {
    if (!isPublicVisible(l, now, true)) continue; // hidden / soft-deleted excluded
    if (deriveFreshness(l, now) === "expired") continue;
    const roster = l.listingKind === "official_roster_only";
    if (!roster && l.applicationStatus !== "accepting" && l.applicationStatus !== "waitlist") continue; // closed, filled, paused
    const c = ctxOf(idx, l);
    if (a.race.length && !a.race.includes(c.series.slug)) continue;
    const reasons = fitReasons(idx, l, a, now);
    const score = reasons.reduce((s, x) => s + FIT_WEIGHTS[x], 0);
    out.push({ l, res: { listing: toListingSummary(idx, l, now), score, reasons, explanation: reasons.map((x) => FIT_TEMPLATES[x]) } });
  }
  out.sort((x, y) => y.res.score - x.res.score || byDeadlineThenId(x.l, y.l));
  return out.map((x) => x.res);
}

export function costExposure(l: ListingRow, input: { travelMinor?: number; raisedSoFarMinor?: number }): CostExposure {
  const unknowns: string[] = [];
  if (l.registrationFeeMinor === undefined) unknowns.push("Race registration fee is not published for this listing.");
  if (l.minimumMinor === undefined) unknowns.push("Fundraising minimum is not stated.");
  if (input.travelMinor === undefined) unknowns.push("Travel and accommodation cost was not provided.");
  const liable = l.fundraisingIsLiability === true && l.shortfallPolicy === "charged_to_card";
  const notLiable = l.fundraisingIsLiability === false || l.shortfallPolicy === "none";
  if (!liable && !notLiable) unknowns.push("It is unknown whether you are personally charged if you fall short of the fundraising minimum.");
  const best = (l.registrationFeeMinor ?? 0) + (input.travelMinor ?? 0);
  let worst: number | undefined;
  if (liable && l.minimumMinor !== undefined) worst = best + Math.max(0, l.minimumMinor - (input.raisedSoFarMinor ?? 0));
  else if (notLiable) worst = best;
  return {
    currency: l.currency,
    ...(l.minimumMinor !== undefined ? { minimumMinor: l.minimumMinor } : {}),
    ...(l.registrationFeeMinor !== undefined ? { registrationFeeMinor: l.registrationFeeMinor } : {}),
    ...(input.travelMinor !== undefined ? { travelMinor: input.travelMinor } : {}),
    bestCaseMinor: best,
    ...(worst !== undefined ? { worstCaseMinor: worst } : {}),
    unknowns,
  };
}

export function planFundraising(idx: DatasetIndex, input: PlannerInput, _now: Iso): PlannerOutput | undefined {
  const l = idx.listingById.get(input.listingId);
  if (!l || l.minimumMinor === undefined) return undefined;
  const min = l.minimumMinor;
  const weeks = input.weeksAvailable;
  const c = ctxOf(idx, l);
  const goal = formatMoney(min, l.currency);
  const gifts = input.avgGiftMinor > 0 ? Math.ceil(min / input.avgGiftMinor) : 0;
  const shares: { week: number; action: string; pct: number }[] = [
    { week: 1, action: "Launch: send your announcement email to your closest circle", pct: 0.3 },
    { week: Math.min(2, weeks), action: "Follow up with a personal text to those who have not replied", pct: 0.2 },
    { week: Math.max(1, Math.ceil(weeks / 2)), action: "Midpoint update: share training progress and your total so far", pct: 0.2 },
    { week: weeks, action: "Final push: thank donors and ask once more before the deadline", pct: 0.3 },
  ];
  let left = min;
  const byWeek = new Map<number, { actions: string[]; amount: number }>();
  shares.forEach((s, i) => {
    const amount = i === shares.length - 1 ? left : Math.floor(min * s.pct);
    left -= amount;
    const cur = byWeek.get(s.week) ?? { actions: [], amount: 0 };
    cur.actions.push(s.action);
    cur.amount += amount;
    byWeek.set(s.week, cur);
  });
  const asks = [...byWeek.entries()].sort((a, b) => a[0] - b[0]).map(([week, v]) => ({ week, action: v.actions.join("; "), targetMinor: v.amount }));
  const deadline = l.deadlineAt ? formatInTz(l.deadlineAt, c.edition.timezone) : "the deadline";
  const raceName = `${c.series.name} ${c.edition.year}`;
  const fill = (s: string) => s
    .replace(/\{charity\}/g, c.charity.name).replace(/\{race\}/g, raceName).replace(/\{goal\}/g, goal)
    .replace(/\{deadline\}/g, deadline).replace(/\{gift\}/g, formatMoney(input.avgGiftMinor, l.currency))
    .replace(/\{gifts\}/g, String(gifts)).replace(/\{network\}/g, String(input.networkSize));
  return {
    weeklyTargetMinor: Math.ceil(min / weeks), weeks, currency: l.currency, asks,
    templates: [
      { channel: "email", subject: fill("I'm running {race} for {charity}"), body: fill("Hi,\n\nI'm running {race} for {charity} and I have committed to raising {goal} by {deadline}. A gift of {gift} from about {gifts} people would get me there. Would you consider donating?\n\nThank you,") },
      { channel: "text", body: fill("Hi! I'm running {race} for {charity} and raising {goal}. Even {gift} helps. Can you chip in?") },
      { channel: "social", body: fill("I'm running {race} for {charity}! Goal: {goal}. Every {gift} gift counts.") },
    ],
    progressPage: { slug: `planner-${l.id}`, headline: fill("My {race} run for {charity}"), goalMinor: min, raisedMinor: 0, isMock: true },
  };
}

export function compareListings(idx: DatasetIndex, ids: string[], now: Iso): ListingDetail[] {
  const out: ListingDetail[] = [];
  for (const id of ids) {
    const l = idx.listingById.get(id);
    if (l && !l.hidden && !l.softDeletedAt) out.push(toListingDetail(idx, l, now));
  }
  return out;
}
