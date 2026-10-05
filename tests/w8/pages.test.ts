import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/contract/enums";
import { buildDataset } from "@/fixtures";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

import { resetCookies, setCookie } from "../repos/cookie-mock";
import AdminLayout from "@/app/admin/layout";
import AdminOverview from "@/app/admin/page";
import CharitiesPage from "@/app/admin/charities/page";
import ListingsPage from "@/app/admin/listings/page";
import ReportsPage from "@/app/admin/reports/page";
import RacesPage from "@/app/admin/races/page";
import DuplicatesPage from "@/app/admin/duplicates/page";
import ConflictsPage from "@/app/admin/conflicts/page";
import FreshnessPage from "@/app/admin/freshness/page";
import AuditPage from "@/app/admin/audit/page";
import EmailsPage from "@/app/admin/emails/page";
import OutreachPage from "@/app/admin/outreach/page";
import SourcesPage from "@/app/admin/sources/page";
import TriagePage from "@/app/admin/triage/page";
import KpisPage from "@/app/admin/kpis/page";
import OrganizerClaimPage from "@/app/organizer/claim/page";
import { moderateListingAction, upsertRaceAction, verifyCharityAction } from "@/app/admin/actions";
import { organizerClaimAction } from "@/app/organizer/actions";

const props = { searchParams: Promise.resolve({}), params: Promise.resolve({}) } as never;
const render = async (el: ReactElement | Promise<ReactElement>) => renderToStaticMarkup(await el);
const as = (role: Role) => { resetCookies(); setCookie("rf_demo_role", role); };
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

beforeEach(() => { resetCookies(); revalidatePath.mockClear(); });

describe("admin layout role gate", () => {
  for (const role of ["anon", "runner", "charity_owner", "charity_member"] as Role[]) {
    it(`${role} sees Unauthorized, never the children`, async () => {
      as(role);
      const html = await render(AdminLayout({ children: h("p", null, "SECRET-CHILD") } as never));
      expect(html).toContain("Sign in required");
      expect(html).not.toContain("SECRET-CHILD");
    });
  }
  for (const role of ["moderator", "admin"] as Role[]) {
    it(`${role} gets the nav and the children`, async () => {
      as(role);
      const html = await render(AdminLayout({ children: h("p", null, "CHILD") } as never));
      expect(html).toContain("CHILD");
      expect(html).toContain("Admin sections");
    });
  }
});

describe("admin pages as admin", () => {
  beforeEach(() => as("admin"));
  const pages: [string, () => Promise<ReactElement>, string][] = [
    ["overview", () => AdminOverview(), "Live-mode guardrail"],
    ["charities", () => CharitiesPage(props), "Official partner verified"],
    ["listings", () => ListingsPage(props), "Decision trace"],
    ["reports", () => ReportsPage(props), "Reports"],
    ["races", () => RacesPage(), "Add or update a race"],
    ["duplicates", () => DuplicatesPage(), "Duplicates"],
    ["conflicts", () => ConflictsPage(), "Evidence conflicts"],
    ["freshness", () => FreshnessPage(), "Days since"],
    ["audit", () => AuditPage(props), "Audit log"],
    ["emails", () => EmailsPage(), "sandbox"],
    ["outreach", () => OutreachPage(), "nothing is ever sent automatically"],
    ["sources", () => SourcesPage(), "Allowlisted"],
    ["triage", () => TriagePage(), "Intake triage"],
    ["kpis", () => KpisPage(), "have / need"],
  ];
  for (const [name, page, needle] of pages) {
    it(`${name} renders`, async () => {
      const html = await render(page());
      expect(html).toContain(needle);
      expect(html).not.toContain("Sign in required");
    });
  }
  it("overview states live mode stays off", async () => {
    expect(await render(AdminOverview())).toContain("Live mode stays OFF by default");
  });
  it("emails shows every template in a sandboxed iframe", async () => {
    const html = await render(EmailsPage());
    expect((html.match(/<iframe/g) ?? []).length).toBe(9);
    expect(html).not.toMatch(/<iframe(?![^>]*sandbox)/);
  });
});

describe("moderator access", () => {
  beforeEach(() => as("moderator"));
  it("audit page is FORBIDDEN", async () => { expect(await render(AuditPage(props))).toContain("Forbidden"); });
  it("races show a forbidden state for the edit form but still list races", async () => {
    const html = await render(RacesPage());
    expect(html).toContain("admin-only");
    expect(html).toContain("Race series");
    expect(html).not.toContain('name="series_slug"');
  });
  it("sources hide the upsert form", async () => { expect(await render(SourcesPage())).not.toContain('name="domain"'); });
  it("can read reports and listings", async () => {
    expect(await render(ReportsPage(props))).not.toContain("Forbidden");
    expect(await render(ListingsPage(props))).not.toContain("Forbidden");
  });
});

describe("non-staff hitting a page directly get Unauthorized or error, never data", () => {
  for (const role of ["anon", "charity_owner"] as Role[]) {
    it(role, async () => {
      as(role);
      const html = await render(ReportsPage(props));
      expect(html).toMatch(/Sign in required|Forbidden|not have access/);
    });
  }
});

describe("organizer claim (public)", () => {
  it("anon sees the form with a series select, honeypot and consent note", async () => {
    as("anon");
    const html = await render(OrganizerClaimPage());
    expect(html).toContain("Race series");
    expect(html).toContain('name="hp"');
    expect(html).toContain("Privacy policy");
  });
  it("submitting simulates and revalidates admin", async () => {
    as("anon");
    const r = await organizerClaimAction(null, fd({ seriesSlug: "nyc-half", contactEmail: "o@race.example", role: "Director" }));
    expect(r?.ok).toBe(true);
    expect(r?.simulated).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });
  it("honeypot is dropped without calling the op", async () => {
    as("anon");
    expect((await organizerClaimAction(null, fd({ hp: "bot" })))?.ok).toBe(true);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("validation errors come back as field errors", async () => {
    as("anon");
    const r = await organizerClaimAction(null, fd({ seriesSlug: "nyc-half", contactEmail: "nope", role: "x" }));
    expect(r?.ok).toBe(false);
    expect(r?.fieldErrors?.contactEmail).toBeTruthy();
  });
});

describe("admin actions", () => {
  it("moderation as admin succeeds, is simulated and revalidates the admin layout", async () => {
    as("admin");
    const id = buildDataset().listings[0]!.id;
    const r = await moderateListingAction(null, fd({ id, action: "hide", note: "test" }));
    expect(r).toMatchObject({ ok: true, simulated: true });
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });
  it("moderator may verify charities but not upsert races", async () => {
    as("moderator");
    expect((await verifyCharityAction(null, fd({ charityId: "ch-01", identityVerified: "on", verification: "admin_verified" })))?.ok).toBe(true);
    const r = await upsertRaceAction(null, fd({ series_slug: "x" }));
    expect(r?.ok).toBe(false);
    expect(r?.message).toMatch(/Forbidden/);
  });
  it("anon cannot moderate", async () => {
    as("anon");
    expect((await moderateListingAction(null, fd({ id: "x", action: "hide" })))?.ok).toBe(false);
  });
});
