import { describe, expect, it } from "vitest";
import { fail, ok } from "@/contract/result";
import {
  ADMIN_NAV, availableActions, flattenFieldErrors, guardrailRows, outreachFunnel, pageAccess, toActionState, canEnterAdmin, fmtWhen,
} from "@/components/admin/logic";
import { OUTREACH_STATUS, ROLE } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";

describe("role gate decision", () => {
  it("only moderator and admin enter the admin area", () => {
    for (const r of ROLE) expect(canEnterAdmin(r)).toBe(r === "moderator" || r === "admin");
    expect(pageAccess("anon", "/admin")).toBe("denied");
    expect(pageAccess("charity_owner", "/admin")).toBe("denied");
    expect(pageAccess("runner", "/admin/audit")).toBe("denied");
  });
  it("moderators are forbidden from admin-only pages and read-only on write-restricted pages", () => {
    expect(pageAccess("moderator", "/admin/audit")).toBe("forbidden");
    expect(pageAccess("moderator", "/admin/races")).toBe("readonly");
    expect(pageAccess("moderator", "/admin/sources")).toBe("readonly");
    expect(pageAccess("moderator", "/admin/reports")).toBe("allow");
    expect(pageAccess("admin", "/admin/audit")).toBe("allow");
  });
  it("nav covers every admin route exactly once", () => {
    const hrefs = ADMIN_NAV.map((n) => n.href).sort();
    const want = [ROUTES.admin.root(), ...Object.values(ROUTES.admin).filter((f) => f !== ROUTES.admin.root).map((f) => f())].sort();
    expect([...new Set(hrefs)]).toEqual([...new Set(want)]);
    expect(hrefs.length).toBe(new Set(hrefs).size);
  });
});

describe("moderation actions", () => {
  it("offers only state-appropriate actions", () => {
    expect(availableActions({ hidden: false, disputed: false, softDeleted: false })).toEqual(["hide", "mark_disputed", "soft_delete"]);
    expect(availableActions({ hidden: true, disputed: true, softDeleted: false })).toEqual(["unhide", "clear_dispute", "soft_delete"]);
    expect(availableActions({ hidden: false, disputed: false, softDeleted: true })).toEqual(["restore"]);
  });
});

describe("guardrail rows", () => {
  const g = { requiredListings: 30, haveListings: 12, requiredEditions: 8, haveEditions: 8, auditPassPct: 90, auditRequiredPct: 95, medianAgeDays: 6, maxMedianAgeDays: 14, pass: false };
  it("shows have / need per threshold with pass flags", () => {
    const rows = guardrailRows(g);
    expect(rows.map((r) => r.pass)).toEqual([false, true, false, true]);
    expect(rows[0]).toMatchObject({ have: "12", need: "at least 30" });
    expect(rows[2]).toMatchObject({ have: "90%", need: "at least 95%" });
    expect(rows[3]).toMatchObject({ need: "at most 14" });
  });
});

describe("action state", () => {
  it("maps ok, simulated and errors", () => {
    expect(toActionState(ok({ id: "x" }, { simulated: true }), "done")).toEqual({ ok: true, message: "done", simulated: true });
    expect(toActionState(ok({ id: "x" }), "done")?.simulated).toBe(false);
    const bad = toActionState(fail("VALIDATION", "Invalid", { fieldErrors: { "series.slug": ["Required"] } }), "x");
    expect(bad?.ok).toBe(false);
    expect(flattenFieldErrors(bad?.fieldErrors)).toEqual(["series.slug: Required"]);
    expect(toActionState(fail("FORBIDDEN", "no"), "x")?.message).toMatch(/Forbidden/);
  });
});

describe("misc", () => {
  it("funnel counts every status, zero included", () => {
    const f = outreachFunnel([{ status: "drafted" }, { status: "drafted" }, { status: "listed" }], OUTREACH_STATUS);
    expect(f.length).toBe(OUTREACH_STATUS.length);
    expect(f.find((x) => x.status === "drafted")?.count).toBe(2);
    expect(f.find((x) => x.status === "declined")?.count).toBe(0);
  });
  it("formats UTC timestamps", () => {
    expect(fmtWhen("2026-10-05T12:30:00.000Z")).toBe("2026-10-05 12:30 UTC");
    expect(fmtWhen(undefined)).toBe("-");
  });
});
