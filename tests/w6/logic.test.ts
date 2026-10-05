import { describe, expect, it } from "vitest";
import { FIT_REASON, OUTCOME, REPORT_REASON } from "@/contract/enums";
import { inquiryAndFriends } from "./_x";
import { FIT_TEMPLATES, FIT_WEIGHTS } from "@/lib/engine/guidance";
import {
  FIT_REASON_LABEL, OUTCOME_CHOICES, REPORT_REASON_LABEL, alertFromForm, inquiryFromForm, maskEmail, missingReasonLabels, missingReportLabels,
  outcomeFromForm, plannerFromParams, prefsFromForm, progressPct, reportFromForm, signedWeight, spotFinderFromParams, summariseQuery, toFormState,
} from "@/components/runner/logic";

describe("reason code tripwires", () => {
  it("every FIT_REASON has human label text", () => {
    expect(missingReasonLabels()).toEqual([]);
    expect(Object.keys(FIT_REASON_LABEL).sort()).toEqual([...FIT_REASON].sort());
  });
  it("engine weights and templates cover the same codes (so the rules list is complete)", () => {
    expect(Object.keys(FIT_WEIGHTS).sort()).toEqual([...FIT_REASON].sort());
    expect(Object.keys(FIT_TEMPLATES).sort()).toEqual([...FIT_REASON].sort());
  });
  it("every report reason has a label", () => {
    expect(missingReportLabels()).toEqual([]);
    expect(Object.keys(REPORT_REASON_LABEL).sort()).toEqual([...REPORT_REASON].sort());
  });
  it("outcome choices map to real reportable outcomes and never to inferred ones", () => {
    for (const c of OUTCOME_CHOICES) expect(OUTCOME as readonly string[]).toContain(c.outcome);
    expect(OUTCOME_CHOICES.map((c) => c.outcome)).not.toContain("outbound_clicked");
    expect(OUTCOME_CHOICES.map((c) => c.value)).toEqual(["applied", "accepted", "rejected", "waitlisted", "withdrawn"]);
  });
  it("signedWeight uses a real minus sign", () => {
    expect(signedWeight(20)).toBe("+20");
    expect(signedWeight(-5)).toBe("−5");
    expect(signedWeight(0)).toBe("0");
  });
});

describe("spotFinderFromParams", () => {
  it("is not submitted without go", () => {
    expect(spotFinderFromParams(new URLSearchParams("")).submitted).toBe(false);
  });
  it("maps the whole quiz to the command", () => {
    const { command, submitted } = spotFinderFromParams(new URLSearchParams("go=1&budget=2,500&currency=GBP&home=London&cause=health&cause=youth&cause=bogus&beginner=1&coaching=1&days=30&race=nyc-marathon&race="));
    expect(submitted).toBe(true);
    expect(command).toEqual({ budgetMinor: 250000, currency: "GBP", home: "London", causes: ["health", "youth"], beginner: true, wantsCoaching: true, maxDeadlineDays: 30, race: ["nyc-marathon"] });
  });
  it("falls back safely on junk", () => {
    const { command } = spotFinderFromParams(new URLSearchParams("go=1&budget=abc&currency=XXX&days=9999"));
    expect(command.currency).toBe("USD");
    expect(command.budgetMinor).toBeUndefined();
    expect(command.maxDeadlineDays).toBe(365);
    expect(command.beginner).toBe(false);
  });
});

describe("plannerFromParams", () => {
  it("defaults and clamps", () => {
    const p = plannerFromParams(new URLSearchParams("listing=gold-fresh-confirmed&weeks=999&network=0&gift=25&travel=1,000&raised=100"));
    expect(p).toMatchObject({ slug: "gold-fresh-confirmed", weeks: 52, network: 1, giftMinor: 2500, travelMinor: 100000, raisedMinor: 10000, submitted: true });
    const d = plannerFromParams(new URLSearchParams(""));
    expect(d).toMatchObject({ weeks: 12, network: 50, giftMinor: 5000, submitted: false });
    expect(d.slug).toBeUndefined();
  });
  it("rejects unsafe slugs", () => {
    expect(plannerFromParams(new URLSearchParams("listing=../etc")).slug).toBeUndefined();
  });
  it("progressPct clamps and handles a zero goal", () => {
    expect(progressPct(0, 1000)).toBe(0);
    expect(progressPct(500, 1000)).toBe(50);
    expect(progressPct(5000, 1000)).toBe(100);
    expect(progressPct(5, 0)).toBe(0);
  });
});

describe("form mappers", () => {
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
  it("report", () => {
    expect(reportFromForm(fd({ listingId: "l1", reason: "stale", details: " old ", reporterEmail: "", hp: "" }))).toEqual({ listingId: "l1", reason: "stale", details: "old", hp: "" });
  });
  it("inquiry requires the checkbox to be literally on", () => {
    expect(inquiryFromForm(fd({ runnerName: "A", runnerEmail: "a@b.co", message: "hi", consentShare: "on" }), "l1")).toMatchObject({ listingId: "l1", consentShare: true });
    expect(inquiryFromForm(fd({ runnerName: "A", runnerEmail: "a@b.co", message: "hi" }), "l1").consentShare).toBe(false);
  });
  it("outcome maps the applied radio to runner_reported_applied", () => {
    expect(outcomeFromForm(fd({ outcome: "applied", note: "n" }), "l1")).toEqual({ listingId: "l1", outcome: "runner_reported_applied", note: "n" });
    expect(outcomeFromForm(fd({ outcome: "hacked" }), "l1").outcome).toBe("");
  });
  it("alert stamps consent with the policy version and the supplied time", () => {
    const a = alertFromForm(fd({ email: "a@b.co", frequency: "daily", consent: "on", query: JSON.stringify({ cause: ["health"] }) }), "2026-10-05T00:00:00.000Z");
    expect(a).toMatchObject({ email: "a@b.co", frequency: "daily", timezone: "UTC", query: { cause: ["health"] }, consent: { acceptedAt: "2026-10-05T00:00:00.000Z" } });
    expect((a.consent as { policyVersion: string }).policyVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(alertFromForm(fd({ email: "a@b.co", query: "{bad" }), "x").consent).toBeUndefined();
    expect(alertFromForm(fd({ email: "a@b.co", query: "{bad" }), "x").query).toEqual({});
  });
  it("prefs: quiet hours only when a start is chosen", () => {
    expect(prefsFromForm(fd({ frequency: "weekly", quietStart: "22", quietEnd: "7", timezone: "Europe/London" }), "t")).toEqual({ token: "t", frequency: "weekly", quietHours: { startHour: 22, endHour: 7 }, timezone: "Europe/London" });
    expect(prefsFromForm(fd({ quietStart: "none", quietEnd: "7" }), "t")).toEqual({ token: "t" });
  });
});

describe("toFormState / misc", () => {
  it("friendly rate-limit message and simulated flag", () => {
    expect(toFormState({ ok: false, error: { code: "RATE_LIMITED", message: "x" } }, "ok").message).toMatch(/wait a few minutes/);
    expect(toFormState({ ok: true, data: { id: "rp-1" }, meta: { simulated: true } }, "done")).toEqual({ status: "ok", message: "done", simulated: true, id: "rp-1" });
    expect(toFormState({ ok: false, error: { code: "VALIDATION", message: "m", fieldErrors: { reason: ["bad"] } } }, "ok").fieldErrors).toEqual({ reason: ["bad"] });
  });
  it("summariseQuery speaks plain words", () => {
    expect(summariseQuery({})).toBe("Every listing on the board");
    expect(summariseQuery({ cause: ["health"], location: "Boston", coaching: true })).toContain("Boston");
  });
  it("maskEmail", () => {
    expect(maskEmail("demo-runner@example.com")).toBe("d***@example.com");
    expect(maskEmail("nonsense")).toBe("your email address");
  });
  it("placeholder", () => { expect(inquiryAndFriends).toBe(true); });
});
