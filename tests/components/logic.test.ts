import { describe, expect, it } from "vitest";
import { listingQuerySchema } from "@/contract/query";
import {
  activeChips, ariaSortFor, chipHref, compareLabel, costRows, countActiveFilters, defaultQuery, failedMessage, isFailedResult, listingsHref, majorToMinor, minorToMajor,
  moneyLines, nextFocusIndex, removeChip, resetFilters, resultsMessage, saveLabel, sortHref, statusChips, viewHref, withBool, withMinFundraisingMajor, withScalar, withSort,
  withToggled, applyFormValues, monthLabel, eventLabel,
} from "@/components/listings/logic";
import { isActivePath, nextTheme, parseTheme, retryHint, FRIENDLY_ERROR } from "@/components/system/logic";
import { ERROR_CODES } from "@/contract/result";
import { DETAIL, SUMMARY } from "./_fixtures";

const fmt = (m: number, c: string) => `${c}${m / 100}`;
// tiny deterministic serializer standing in for the engine's
const ser = (q: Record<string, unknown>) => Object.entries(q).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0) && v !== false && v !== "deadline_asc" && v !== "cards" && v !== 20)
  .flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => `${k}=${x}`) : [`${k}=${v}`])).sort().join("&");

describe("query manipulation", () => {
  const base = defaultQuery();
  it("toggles array values on and off, clearing cursor", () => {
    const a = withToggled({ ...base, cursor: "abc" }, "cause", "health", true);
    expect(a.cause).toEqual(["health"]); expect(a.cursor).toBeUndefined();
    expect(withToggled(a, "cause", "youth", true).cause).toEqual(["health", "youth"]);
    expect(withToggled(a, "cause", "health", false).cause).toEqual([]);
    expect(withToggled(a, "cause", "health", true).cause).toEqual(["health"]);
    expect(withToggled(base, "year", 2027, true).year).toEqual([2027]);
  });
  it("booleans", () => {
    expect(withBool(base, "coaching", true).coaching).toBe(true);
    expect(withBool(base, "coaching", false).coaching).toBeUndefined();
    expect(withBool(base, "availableOnly", false).availableOnly).toBe(false);
  });
  it("major to minor", () => {
    expect(majorToMinor("2500")).toBe(250000);
    expect(majorToMinor("2,500.50")).toBe(250050);
    expect(majorToMinor("")).toBeUndefined();
    expect(majorToMinor("abc")).toBeUndefined();
    expect(majorToMinor("-5")).toBeUndefined();
    expect(majorToMinor(null)).toBeUndefined();
    expect(minorToMajor(250000)).toBe("2500");
    expect(minorToMajor(250050)).toBe("2500.50");
    expect(minorToMajor(undefined)).toBe("");
  });
  it("scalars trim and clear", () => {
    expect(withScalar(base, "q", "  hello ").q).toBe("hello");
    expect(withScalar({ ...base, q: "x" }, "q", "  ").q).toBeUndefined();
    expect(withMinFundraisingMajor(base, "1000").minFundraisingMax).toBe(100000);
    const f = applyFormValues(base, { q: "a", location: "b", deadlineBefore: "2026-12-01", minFundraisingMax: "10" });
    expect(f).toMatchObject({ q: "a", location: "b", deadlineBefore: "2026-12-01", minFundraisingMax: 1000 });
  });
  it("sort/view hrefs", () => {
    expect(sortHref("/spots", base, "minimum_asc", ser)).toBe("/spots?sort=minimum_asc");
    expect(viewHref("/spots", base, "table", ser)).toBe("/spots?view=table");
    expect(listingsHref("/spots", base, ser)).toBe("/spots");
    expect(withSort({ ...base, cursor: "z" }, "availability").cursor).toBeUndefined();
  });
  it("reset keeps sort/view/limit only", () => {
    const q = { ...withToggled(base, "cause", "health", true), sort: "minimum_asc" as const, view: "table" as const, q: "x", availableOnly: true };
    const r = resetFilters(q);
    expect(r.sort).toBe("minimum_asc"); expect(r.view).toBe("table"); expect(r.cause).toEqual([]); expect(r.q).toBeUndefined(); expect(r.availableOnly).toBe(false);
    expect(countActiveFilters(r)).toBe(0);
  });
  it("chips are built and removable one at a time", () => {
    const q = listingQuerySchema.parse({ cause: ["health", "youth"], year: [2027], coaching: true, minFundraisingMax: 250000, q: "park", month: [4], availableOnly: true, race: ["boston"] });
    const chips = activeChips(q, { races: [{ slug: "boston", name: "Boston Marathon" }] });
    expect(chips.map((c) => c.label)).toEqual(expect.arrayContaining(["Race: Boston Marathon", "Cause: Health", "Cause: Youth", "Year: 2027", "Month: April", "Coaching offered", "Search: park", "Minimum up to 2,500", "Confirmed available only"]));
    expect(chips.length).toBe(9);
    const noCause = removeChip(q, { key: "cause", value: "health" });
    expect(noCause.cause).toEqual(["youth"]);
    expect(removeChip(q, { key: "coaching" }).coaching).toBeUndefined();
    expect(removeChip(q, { key: "availableOnly" }).availableOnly).toBe(false);
    expect(removeChip(q, { key: "q" }).q).toBeUndefined();
    expect(removeChip(q, { key: "minFundraisingMax" }).minFundraisingMax).toBeUndefined();
    expect(chipHref("/spots", q, { key: "year", value: 2027 }, ser)).not.toContain("year=");
    for (const c of chips) expect(countActiveFilters(removeChip(q, c))).toBe(chips.length - 1);
  });
});

describe("labels and aria", () => {
  it("aria-sort", () => {
    expect(ariaSortFor("deadline_asc", "deadline_asc")).toBe("ascending");
    expect(ariaSortFor("freshness_desc", "freshness_desc")).toBe("descending");
    expect(ariaSortFor("availability", "availability")).toBe("other");
    expect(ariaSortFor("minimum_asc", "deadline_asc")).toBe("none");
  });
  it("results message", () => {
    expect(resultsMessage(0)).toBe("0 results"); expect(resultsMessage(1)).toBe("1 result"); expect(resultsMessage(12)).toBe("12 results"); expect(resultsMessage(undefined)).toBe("");
  });
  it("focus trap wraps", () => {
    expect(nextFocusIndex(3, 2, false)).toBe(0); expect(nextFocusIndex(3, 0, true)).toBe(2); expect(nextFocusIndex(3, 1, false)).toBe(2);
    expect(nextFocusIndex(0, 0, false)).toBe(-1); expect(nextFocusIndex(3, -1, false)).toBe(0); expect(nextFocusIndex(3, -1, true)).toBe(2);
  });
  it("labels", () => {
    expect(saveLabel(true, "X")).toContain("Remove"); expect(saveLabel(false, "X")).toContain("Save"); expect(compareLabel("X")).toContain("comparison");
    expect(monthLabel(1)).toBe("January"); expect(eventLabel("10k")).toBe("10K"); expect(eventLabel("weird")).toBe("weird");
  });
  it("status chips use text for every state", () => {
    const c = statusChips({ applicationStatus: "filled", inventoryLevel: "unknown", listingKind: "official_roster_only" });
    expect(c.map((x) => x.label)).toEqual(["Filled", "Spots unknown", "Official roster only"]);
  });
  it("action result helpers", () => {
    expect(isFailedResult({ ok: false })).toBe(true); expect(isFailedResult({ ok: true })).toBe(false); expect(isFailedResult(undefined)).toBe(false);
    expect(failedMessage({ ok: false, error: { message: "nope" } }, "fb")).toBe("nope"); expect(failedMessage(null, "fb")).toBe("fb");
  });
});

describe("money and cost", () => {
  it("money lines never hide unknowns", () => {
    expect(moneyLines(SUMMARY.money, fmt)).toEqual({ minimum: "USD2500 minimum", fee: "USD200 registration fee", liability: "Shortfall is your liability" });
    expect(moneyLines({ currency: "GBP" }, fmt)).toEqual({ minimum: "Minimum unknown", fee: "Registration fee unknown", liability: "Shortfall policy unknown" });
    expect(moneyLines({ currency: "GBP", fundraisingIsLiability: false }, fmt).liability).toBe("No shortfall liability");
  });
  it("cost rows show Unknown explicitly", () => {
    const rows = costRows(DETAIL, fmt);
    expect(rows.find((r) => r.label === "Transfer policy")).toMatchObject({ value: "Unknown", unknown: true });
    expect(rows.find((r) => r.label === "Refund policy")).toMatchObject({ value: "No refunds", unknown: false });
    expect(rows.find((r) => r.label === "Shortfall policy")?.value).toMatch(/charged to your card/);
    const empty = costRows({ money: { currency: "USD" }, policies: { shortfall: "unknown" } }, fmt);
    expect(empty.filter((r) => r.unknown).length).toBe(7);
  });
});

describe("system logic", () => {
  it("theme cycle", () => { expect(nextTheme("system")).toBe("light"); expect(nextTheme("light")).toBe("dark"); expect(nextTheme("dark")).toBe("system"); expect(parseTheme("x")).toBe("system"); expect(parseTheme("dark")).toBe("dark"); expect(parseTheme(null)).toBe("system"); });
  it("active path", () => { expect(isActivePath("/spots/x", "/spots")).toBe(true); expect(isActivePath("/spotsy", "/spots")).toBe(false); expect(isActivePath("/", "/")).toBe(true); expect(isActivePath("/a", "/")).toBe(false); expect(isActivePath(null, "/spots")).toBe(false); });
  it("every error code has friendly text", () => { for (const c of ERROR_CODES) expect(FRIENDLY_ERROR[c].length).toBeGreaterThan(5); expect(retryHint(true)).toBeTruthy(); expect(retryHint(false)).toBeUndefined(); });
});
