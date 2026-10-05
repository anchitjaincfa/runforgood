import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetCookies } from "../repos/cookie-mock";
import { listingInput, updateListingCommand, claimCharityCommand, confirmListingCommand } from "@/contract/commands";
import {
  formToCreateInput, formToUpdateInput, formToListingBody, listingToFormValues, mapFieldErrors, localToIso, isoToLocal, majorToMinor, minorToMajor,
  needsNudge, nudgeText, filledSummary, eventOptions, buildReply, barPct, funnelRows, embedSnippets, parseEmbedParams, csvTemplate,
  IMPORT_COLUMNS, IMPORT_REQUIRED, claimToInput, confirmInput, explainFailedExtraction, SAMPLE_EXTRACT_URL, confidenceLabel, rowSummary, NUDGE_DAYS,
} from "@/components/charity/logic";
import { buildDataset, FIXTURE_NOW } from "@/fixtures";
import { raceIndex, indexDataset } from "@/lib/engine";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
beforeEach(() => resetCookies());

const base = { eventId: "ev-x", listingKind: "application_required", currency: "USD", applicationStatus: "accepting", inventoryLevel: "available", shortfallPolicy: "unknown" };

describe("money conversion", () => {
  it("converts major units to integer minor units", () => {
    expect(majorToMinor("2500")).toBe(250000);
    expect(majorToMinor("2,500.50")).toBe(250050);
    expect(majorToMinor("19.99")).toBe(1999);
    expect(majorToMinor("0.1")).toBe(10);
    expect(majorToMinor("")).toBeUndefined();
    expect(majorToMinor("abc")).toBeUndefined();
    expect(majorToMinor("-5")).toBeUndefined();
  });
  it("round trips minor -> major -> minor", () => {
    for (const m of [0, 1, 99, 100, 250000, 250050, 1999, 12345678]) expect(majorToMinor(minorToMajor(m))).toBe(m);
  });
});

describe("listing form -> command", () => {
  it("builds a create body that the contract accepts, with minor units", () => {
    const r = formToCreateInput({ ...base, minimum: "2500", registrationFee: "150.5", liability: "yes", deadlineAt: "2027-01-15T17:00", applyUrl: "https://a.example/apply", perks: "Jersey\n\n Coach call ", commitments: "", coaching: "on", minimumAge: "18", residency: "US, CA", trainingGeography: "" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ eventId: "ev-x", minimumMinor: 250000, registrationFeeMinor: 15050, fundraisingIsLiability: true, deadlineAt: "2027-01-15T17:00:00.000Z", perks: ["Jersey", "Coach call"], coaching: true, experienceRequired: false, minimumAge: 18, residency: ["US", "CA"] });
    expect(listingInput.safeParse(r.value).success).toBe(true);
  });
  it("reports field errors for bad money / date / age / missing event", () => {
    const r = formToCreateInput({ ...base, eventId: "", minimum: "lots", deadlineAt: "nope", minimumAge: "200" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.fieldErrors).sort()).toEqual(["deadlineAt", "eventId", "minimum", "minimumAge"]);
  });
  it("update input omits eventId and wraps in {id, patch} accepted by the contract", () => {
    const r = formToUpdateInput("ls-1", { ...base, minimum: "100", coaching: "" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.patch).not.toHaveProperty("eventId");
    expect(r.value.patch.coaching).toBe(false);
    expect(updateListingCommand.safeParse(r.value).success).toBe(true);
  });
  it("liability 'no' is explicit false and blank is omitted", () => {
    const no = formToListingBody({ ...base, liability: "no" }, "create");
    const blank = formToListingBody({ ...base, liability: "" }, "create");
    expect(no.ok && no.value.fundraisingIsLiability).toBe(false);
    expect(blank.ok && "fundraisingIsLiability" in blank.value).toBe(false);
  });
  it("maps server fieldErrors back to form field names", () => {
    expect(mapFieldErrors({ minimumMinor: ["bad"], "patch.registrationFeeMinor": ["bad2"], applyUrl: ["bad3"], "perks.0": ["long"] })).toEqual({ minimum: ["bad"], registrationFee: ["bad2"], applyUrl: ["bad3"], perks: ["long"] });
  });
  it("datetime helpers", () => {
    expect(localToIso("2027-01-15T17:00")).toBe("2027-01-15T17:00:00.000Z");
    expect(localToIso("")).toBeUndefined();
    expect(localToIso("garbage")).toBeNull();
    expect(isoToLocal("2027-01-15T17:00:00.000Z")).toBe("2027-01-15T17:00");
  });
});

describe("tripwire: every fixture listing round-trips through the form mappers", () => {
  it("detail -> form values -> patch preserves money and flags (minor units exact)", async () => {
    const { ctxFor, as } = await import("../repos/helpers");
    const list = await as("charity_owner", "listMyListings", { limit: 50 });
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    expect(list.data.items.length).toBeGreaterThan(0);
    for (const row of list.data.items) {
      const d = await as("charity_owner", "getMyListing", { id: row.id }, undefined, ctxFor("charity_owner"));
      expect(d.ok).toBe(true);
      if (!d.ok) continue;
      const form = listingToFormValues(d.data);
      const m = formToUpdateInput(row.id, form);
      expect(m.ok, row.id).toBe(true);
      if (!m.ok) continue;
      expect(m.value.patch.minimumMinor, row.id).toBe(d.data.money.minimumMinor);
      expect(m.value.patch.registrationFeeMinor, row.id).toBe(d.data.money.registrationFeeMinor);
      expect(m.value.patch.coaching).toBe(d.data.capabilities.coaching);
      expect(m.value.patch.applicationStatus).toBe(d.data.applicationStatus);
      expect(updateListingCommand.safeParse(m.value).success, row.id).toBe(true);
    }
  });
});

describe("nudges and summaries", () => {
  it("nudges after more than the threshold or when never confirmed", () => {
    const ago = (d: number) => new Date(Date.parse(FIXTURE_NOW) - d * 86_400_000).toISOString();
    expect(needsNudge(ago(3), FIXTURE_NOW)).toBe(false);
    expect(needsNudge(ago(NUDGE_DAYS), FIXTURE_NOW)).toBe(false);
    expect(needsNudge(ago(NUDGE_DAYS + 1), FIXTURE_NOW)).toBe(true);
    expect(needsNudge(undefined, FIXTURE_NOW)).toBe(true);
    expect(nudgeText(ago(1), FIXTURE_NOW)).toBe("Last confirmed 1 day ago");
    expect(nudgeText(undefined, FIXTURE_NOW)).toBe("Never confirmed");
  });
  it("filled counter", () => {
    expect(filledSummary([{ applicationStatus: "filled" }, { applicationStatus: "accepting" }, { applicationStatus: "closed" }])).toEqual({ filled: 1, total: 3, open: 1 });
  });
});

describe("event options (real event ids from the read model)", () => {
  it("every option id is the real event id from the dataset in the fixture dataset (tripwire for the id-format assumption)", () => {
    const ds = buildDataset();
    const ids = new Set(ds.events.map((e) => e.id));
    const opts = eventOptions(raceIndex(indexDataset(ds), FIXTURE_NOW));
    expect(opts.length).toBeGreaterThan(0);
    for (const o of opts) expect(ids.has(o.id), o.id).toBe(true);
    expect(opts.every((o) => o.label.includes(" — "))).toBe(true);
  });
});

describe("replies, bars, embed", () => {
  it("builds a reply with first name and signature", () => {
    expect(buildReply({ id: "t", name: "n", body: " Body. " }, { runnerName: "Sam Q Runner" }, "Demo Charity Alpha")).toBe("Hi Sam,\n\nBody.\n\n— Demo Charity Alpha");
  });
  it("bar widths are bounded and zero-safe", () => {
    expect(barPct(0, 10)).toBe(0); expect(barPct(5, 0)).toBe(0); expect(barPct(10, 10)).toBe(100); expect(barPct(1, 1000)).toBe(2); expect(barPct(50, 100)).toBe(50);
    expect(funnelRows({ views: 1, saves: 2, outboundClicks: 3, inquiries: 4, outcomesReported: 5 }).map((r) => r.value)).toEqual([1, 2, 3, 4, 5]);
  });
  it("snippets and params", () => {
    const s = embedSnippets("https://x.example/", "demo-charity-alpha", "dark", 4);
    expect(s.src).toBe("https://x.example/embed/demo-charity-alpha?theme=dark&max=4");
    expect(s.iframe).toContain(`src="${s.src}"`);
    expect(s.link).toContain(s.src);
    expect(parseEmbedParams({})).toEqual({ theme: "light", max: 6 });
    expect(parseEmbedParams({ theme: "dark", max: "3" })).toEqual({ theme: "dark", max: 3 });
    expect(parseEmbedParams({ theme: "x", max: "99" })).toEqual({ theme: "light", max: 6 });
  });
});

describe("claim / confirm / extraction helpers", () => {
  it("claim mapper output satisfies the contract", () => {
    const r = claimToInput({ charityName: " Demo Charity Z ", website: "https://z.example", contactEmail: "a@z.example", einLike: "12-3456789", mission: "" });
    expect(r.ok && claimCharityCommand.safeParse(r.value).success).toBe(true);
    expect(claimToInput({ charityName: "", website: "", contactEmail: "" }).ok).toBe(false);
  });
  it("confirm mapper output satisfies the contract", () => {
    const r = confirmInput("confirm-ls-1-demo0001", "filled", { deadlineAt: "2027-02-01T10:00", inventoryLevel: "unavailable" });
    expect(r.ok && confirmListingCommand.safeParse(r.value).success).toBe(true);
    expect(confirmInput("t", "filled", { deadlineAt: "bad" }).ok).toBe(false);
  });
  it("blocked-url explanation is friendly and offers the sample", () => {
    expect(explainFailedExtraction("https://real-charity.org/run")).toContain(SAMPLE_EXTRACT_URL);
    expect(explainFailedExtraction("https://real-charity.org/run")).toContain("real-charity.org");
    expect(explainFailedExtraction("https://a.example/x")).toContain("robots.txt");
    expect(confidenceLabel(0.9)).toBe("Higher"); expect(confidenceLabel(0.5)).toBe("Medium"); expect(confidenceLabel(0.1)).toBe("Low");
    expect(rowSummary([{ errors: [] }, { errors: ["x"] }])).toEqual({ valid: 1, invalid: 1 });
  });
});

describe("CSV template vs the repo parser", () => {
  it("template header contains the required columns and every column the parser validates", () => {
    const header = csvTemplate().split("\n")[0]!.split(",");
    for (const c of IMPORT_REQUIRED) expect(header).toContain(c);
    expect(header).toEqual([...IMPORT_COLUMNS]);
  });
  it("stageImport accepts the template row with no errors/warnings and flags problems", async () => {
    const { as } = await import("../repos/helpers");
    const evId = buildDataset().events[0]!.id;
    const ok = await as("charity_owner", "stageImport", { csv: csvTemplate(evId) });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.data.rows).toHaveLength(1);
    expect(ok.data.rows[0]!.errors).toEqual([]);
    expect(ok.data.rows[0]!.warnings).toEqual([]);
    for (const c of IMPORT_COLUMNS) expect(Object.keys(ok.data.rows[0]!.listing)).toContain(c.toLowerCase());
    const bad = await as("charity_owner", "stageImport", { csv: "eventId,currency,minimumMinor\n,USD,12.5\n" });
    expect(bad.ok && bad.data.rows[0]!.errors.length).toBe(2);
  });
});
