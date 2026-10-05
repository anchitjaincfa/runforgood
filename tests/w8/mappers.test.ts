import { describe, expect, it } from "vitest";
import { COMMAND_SCHEMAS } from "@/lib/repos";
import {
  decideClaimFromForm, moderateFromForm, organizerClaimFromForm, outreachFromForm, raceFromForm, resolveConflictFromForm, resolveDuplicateFromForm,
  resolveReportFromForm, sourceFromForm, utcLocalToIso, verifyFromForm,
} from "@/components/admin/mappers";

const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const parse = (op: string, input: unknown) => COMMAND_SCHEMAS[op as keyof typeof COMMAND_SCHEMAS]!.safeParse(input);

describe("form -> command mappers", () => {
  it("verify keeps identity and official-partner as separate booleans", () => {
    const a = verifyFromForm(fd({ charityId: "ch-01", identityVerified: "on", verification: "admin_verified" }));
    expect(a).toMatchObject({ identityVerified: true, officialPartnerVerified: false, note: undefined });
    const b = verifyFromForm(fd({ charityId: "ch-01", officialPartnerVerified: "on", verification: "pending", note: " ok " }));
    expect(b).toMatchObject({ identityVerified: false, officialPartnerVerified: true, note: "ok" });
    expect(parse("adminVerifyCharity", b).success).toBe(true);
  });
  it("moderation, report, duplicate, conflict, claim decision validate", () => {
    expect(parse("adminModerateListing", moderateFromForm(fd({ id: "l1", action: "hide", note: "spam" }))).success).toBe(true);
    expect(parse("adminModerateListing", moderateFromForm(fd({ id: "l1", action: "nuke" }))).success).toBe(false);
    expect(parse("adminResolveReport", resolveReportFromForm(fd({ id: "r1", status: "dismissed" }))).success).toBe(true);
    expect(parse("adminResolveDuplicate", resolveDuplicateFromForm(fd({ id: "d1", decision: "merge" }))).success).toBe(true);
    expect(parse("adminResolveConflict", resolveConflictFromForm(fd({ id: "c1", chosenValue: "5000" }))).success).toBe(true);
    expect(parse("adminDecideOrganizerClaim", decideClaimFromForm(fd({ id: "oc1", status: "approved" }))).success).toBe(true);
    expect(parse("adminDecideOrganizerClaim", decideClaimFromForm(fd({ id: "oc1", status: "pending" }))).success).toBe(false);
  });
  it("outreach drops empty optionals", () => {
    const m = outreachFromForm(fd({ charityName: "Demo Charity Nu", contactEmail: "", status: "drafted", draft: "Hello" }));
    expect(m.contactEmail).toBeUndefined();
    expect(m.id).toBeUndefined();
    expect(parse("adminUpsertOutreach", m).success).toBe(true);
  });
  it("source lowercases the domain and reads the checkbox", () => {
    expect(sourceFromForm(fd({ domain: " Example.ORG ", allowed: "on" }))).toEqual({ domain: "example.org", allowed: true });
    expect(sourceFromForm(fd({ domain: "x.org" })).allowed).toBe(false);
  });
  it("organizer claim maps and validates; hp passes through for the action to drop", () => {
    const m = organizerClaimFromForm(fd({ seriesSlug: "nyc-half", contactEmail: "a@b.org", role: "Director" }));
    expect(parse("organizerClaim", m).success).toBe(true);
    expect(organizerClaimFromForm(fd({ hp: "bot" })).hp).toBe("bot");
  });
  it("race upsert builds events from filled rows only and converts UTC datetimes", () => {
    const m = raceFromForm(fd({
      series_slug: "demo-run", series_name: "Demo Run", series_city: "Springfield", series_country: "us", year: "2027", startAt: "2027-04-18T07:00", timezone: "America/New_York",
      lotteryOpensAt: "2026-12-01T09:00", ev_slug_0: "marathon", ev_kind_0: "marathon", ev_dist_0: "42195", ev_currency_0: "USD", ev_slug_1: "", ev_kind_1: "half",
    }));
    expect(m.events).toHaveLength(1);
    expect(m.series.countryCode).toBe("US");
    expect(m.edition.startAt).toBe("2027-04-18T07:00:00.000Z");
    expect(m.edition.lotteryClosesAt).toBeUndefined();
    expect(parse("adminUpsertRace", m).success).toBe(true);
  });
  it("race upsert with no events fails validation (not a throw)", () => {
    const r = parse("adminUpsertRace", raceFromForm(fd({ series_slug: "x", series_name: "X", series_city: "c", series_country: "us", year: "2027", startAt: "2027-01-01T00:00", timezone: "UTC" })));
    expect(r.success).toBe(false);
  });
  it("utcLocalToIso", () => {
    expect(utcLocalToIso("2027-04-18T07:00")).toBe("2027-04-18T07:00:00.000Z");
    expect(utcLocalToIso("2027-04-18T07:00:30")).toBe("2027-04-18T07:00:30.000Z");
    expect(utcLocalToIso("garbage")).toBe("garbage");
    expect(utcLocalToIso("")).toBeUndefined();
  });
});
