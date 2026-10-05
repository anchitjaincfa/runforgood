import { describe, expect, it } from "vitest";
import { formatMoney, formatInTz, daysBetween } from "@/lib/engine";

describe("formatMoney", () => {
  it("whole amounts have no decimals", () => {
    expect(formatMoney(250000, "USD")).toBe("$2,500");
    expect(formatMoney(200000, "GBP")).toBe("£2,000");
    expect(formatMoney(150000, "EUR")).toBe("€1,500");
    expect(formatMoney(0, "USD")).toBe("$0");
  });
  it("non-whole amounts show two decimals", () => {
    expect(formatMoney(250050, "USD")).toBe("$2,500.50");
    expect(formatMoney(1, "USD")).toBe("$0.01");
  });
  it("negative and non-finite are guarded", () => {
    expect(formatMoney(-5000, "USD")).toBe("-$50");
    expect(formatMoney(Number.NaN, "USD")).toBe("$0");
  });
});

describe("formatInTz", () => {
  it("date only", () => {
    expect(formatInTz("2026-10-05T12:00:00.000Z", "America/New_York")).toBe("Oct 5, 2026");
  });
  it("date rolls back across timezones", () => {
    expect(formatInTz("2026-10-06T02:00:00.000Z", "America/Los_Angeles")).toBe("Oct 5, 2026");
    expect(formatInTz("2026-10-06T02:00:00.000Z", "America/Los_Angeles", { withTime: true })).toBe("Oct 5, 2026, 7:00 PM PDT");
  });
  it("DST boundary: the same wall time exists twice; the abbreviation disambiguates", () => {
    // US fall back 2026-11-01 at 06:00Z. 05:30Z is 1:30 AM EDT (first pass); 06:30Z is 1:30 AM EST (second pass).
    expect(formatInTz("2026-11-01T05:30:00.000Z", "America/New_York", { withTime: true })).toBe("Nov 1, 2026, 1:30 AM EDT");
    expect(formatInTz("2026-11-01T06:30:00.000Z", "America/New_York", { withTime: true })).toBe("Nov 1, 2026, 1:30 AM EST");
  });
  it("noon uses PM and invalid input is returned unchanged", () => {
    expect(formatInTz("2026-10-05T16:00:00.000Z", "America/New_York", { withTime: true })).toBe("Oct 5, 2026, 12:00 PM EDT");
    expect(formatInTz("not-a-date", "UTC")).toBe("not-a-date");
  });
});

describe("daysBetween", () => {
  it("whole signed days", () => {
    expect(daysBetween("2026-10-01T00:00:00.000Z", "2026-10-05T12:00:00.000Z")).toBe(4);
    expect(daysBetween("2026-10-05T12:00:00.000Z", "2026-10-01T00:00:00.000Z")).toBe(-4);
    expect(daysBetween("2026-10-05T12:00:00.000Z", "2026-10-05T12:00:00.000Z")).toBe(0);
  });
});
