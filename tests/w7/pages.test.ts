import { describe, it, expect, beforeEach, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resetCookies, setCookie } from "../repos/cookie-mock";
import { buildDataset } from "@/fixtures";
import { confirmTokenFor } from "@/lib/repos/tokens";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard/charity/listings", redirect: vi.fn() }));

const html = async (el: unknown) => renderToStaticMarkup((await el) as never);
const props = (params: Record<string, string> = {}, search: Record<string, string> = {}) => ({ params: Promise.resolve(params), searchParams: Promise.resolve(search) }) as never;
const role = (r: string) => { resetCookies(); setCookie("rf_demo_role", r); };

const ds = buildDataset();
const charityOf = (l: { programId: string }) => ds.programs.find((p) => p.id === l.programId)!.charityId;
const own = ds.listings.find((l) => charityOf(l) === "ch-01" && !l.softDeletedAt)!;
const other = ds.listings.find((l) => charityOf(l) !== "ch-01" && !l.softDeletedAt)!;
const ownerSlug = ds.charities.find((c) => c.id === "ch-01")!.slug;

beforeEach(() => resetCookies());

describe("dashboard layout", () => {
  it("anon and runner see the Unauthorized state with demo-role guidance, never children", async () => {
    const { default: Layout } = await import("@/app/dashboard/charity/layout");
    for (const r of ["anon", "runner"]) {
      role(r);
      const out = await html(Layout({ children: createElement("p", null, "SECRET-CHILD") } as never));
      expect(out).toContain("Sign in required");
      expect(out).toContain("charity member");
      expect(out).toContain("/sign-in");
      expect(out).not.toContain("SECRET-CHILD");
    }
  });
  it("charity_owner sees the charity name, verification chips, tabs and children", async () => {
    const { default: Layout } = await import("@/app/dashboard/charity/layout");
    role("charity_owner");
    const out = await html(Layout({ children: createElement("p", null, "CHILD-OK") } as never));
    expect(out).toContain(ds.charities.find((c) => c.id === "ch-01")!.name);
    expect(out).toContain("Verification:");
    for (const t of ["Listings", "Inquiries", "Analytics", "Embed", "Import"]) expect(out).toContain(t);
    expect(out).toContain("CHILD-OK");
  });
});

describe("dashboard pages", () => {
  it("listings page: anon => Unauthorized; owner => table, counters, invite form", async () => {
    const { default: Page } = await import("@/app/dashboard/charity/listings/page");
    role("anon");
    expect(await html(Page(props()))).toContain("Sign in required");
    role("charity_owner");
    const out = await html(Page(props()));
    expect(out).toContain("My listings");
    expect(out).toContain("Spots filled");
    expect(out).toContain("Send me a confirmation link");
    expect(out).toContain(confirmTokenFor(own.id));
    expect(out).toContain("Invite someone");
  });
  it("members cannot invite", async () => {
    const { default: Page } = await import("@/app/dashboard/charity/listings/page");
    role("charity_member");
    const out = await html(Page(props()));
    expect(out).not.toContain("Invite someone");
    expect(out).toContain("Only charity owners can invite members");
  });
  it("edit page: own listing => form; cross-charity => forbidden state; unknown => not found; anon => Unauthorized", async () => {
    const { default: Page } = await import("@/app/dashboard/charity/listings/[listingId]/page");
    role("charity_owner");
    const okOut = await html(Page(props({ listingId: own.id })));
    expect(okOut).toContain("Edit:");
    expect(okOut).toContain("charity confirmed");
    expect(okOut).toContain("Delete this listing");
    const bad = await html(Page(props({ listingId: other.id })));
    expect(bad).toContain("belongs to another charity");
    expect(bad).not.toContain("Sign in required");
    expect(await html(Page(props({ listingId: "does-not-exist" })))).toContain("Not found");
    role("charity_member");
    expect(await html(Page(props({ listingId: own.id })))).toContain("Only a charity owner can delete");
    role("anon");
    expect(await html(Page(props({ listingId: own.id })))).toContain("Sign in required");
  });
  it("new page lists events; other pages render content for owner and Unauthorized for anon", async () => {
    type Mod = { default: (p: never) => unknown };
    const pages: [string, () => Promise<Mod>, string][] = [
      ["new", () => import("@/app/dashboard/charity/listings/new/page") as Promise<Mod>, "Add a listing"],
      ["inquiries", () => import("@/app/dashboard/charity/inquiries/page") as Promise<Mod>, "Message templates"],
      ["analytics", () => import("@/app/dashboard/charity/analytics/page") as Promise<Mod>, "Show as a table"],
      ["embed", () => import("@/app/dashboard/charity/embed/page") as Promise<Mod>, "iframe snippet"],
      ["import", () => import("@/app/dashboard/charity/import/page") as Promise<Mod>, "Assisted extraction from a URL"],
    ];
    for (const [name, load, needle] of pages) {
      const mod = await load();
      role("anon");
      expect(await html(mod.default(props())), name).toContain("Sign in required");
      role("charity_owner");
      expect(await html(mod.default(props())), name).toContain(needle);
    }
  });
  it("inquiries show retention note and only consented fields", async () => {
    const { default: Page } = await import("@/app/dashboard/charity/inquiries/page");
    role("charity_owner");
    const out = await html(Page());
    expect(out).toContain("90 days after the race edition closes");
    expect(out).toContain("shared with consent");
  });
  it("import page shows CANDIDATE warning and the sample URL", async () => {
    const { default: Page } = await import("@/app/dashboard/charity/import/page");
    role("charity_owner");
    const out = await html(Page());
    expect(out).toContain("CANDIDATE");
    expect(out).toContain("https://demo-charity-alpha.example/run-2027");
    expect(out).toContain("Download CSV template");
  });
});

describe("public pages", () => {
  it("claim page explains tiers and the format-only EIN check", async () => {
    const { default: Page } = await import("@/app/charity/claim/page");
    const out = await html(Page());
    expect(out).toContain("Email domain match");
    expect(out).toContain("Admin verified");
    expect(out).toContain("We only check the format");
  });
  it("confirm page: valid token => summary + three buttons; invalid => friendly empty state", async () => {
    const { default: Page } = await import("@/app/charity/confirm/[token]/page");
    const out = await html(Page(props({ token: confirmTokenFor(own.id) })));
    for (const l of ["Still accepting", "Filled", "Closed"]) expect(out).toContain(l);
    const bad = await html(Page(props({ token: "garbage-token-0000000" })));
    expect(bad).toContain("not valid");
  });
  it("embed page renders compact list, demo flag and attribution; unknown charity is friendly", async () => {
    const { default: Page } = await import("@/app/embed/[charitySlug]/page");
    const out = await html(Page(props({ charitySlug: ownerSlug }, { max: "3", theme: "dark" })));
    expect(out).toContain("Powered by Run for Good");
    expect(out).toContain("Demo");
    expect(out).toContain("--background");
    expect((out.match(/<li class="space-y-1/g) ?? []).length).toBeLessThanOrEqual(3);
    expect(await html(Page(props({ charitySlug: "nope-nope" })))).toContain("No charity found");
  });
});

describe("server actions", () => {
  it("createListingAction maps major->minor and succeeds as simulated; bad money => field error on the form field", async () => {
    const a = await import("@/app/dashboard/charity/actions");
    role("charity_owner");
    const evId = ds.events[0]!.id;
    const r = await a.createListingAction({ eventId: evId, listingKind: "application_required", currency: "USD", applicationStatus: "accepting", inventoryLevel: "available", minimum: "2500" });
    expect(r.ok).toBe(true);
    expect(r.ok && r.meta?.simulated).toBe(true);
    const bad = await a.createListingAction({ eventId: evId, listingKind: "application_required", currency: "USD", applicationStatus: "accepting", minimum: "x" });
    expect(!bad.ok && bad.error.fieldErrors?.minimum).toBeTruthy();
  });
  it("cross-charity update and role escalation are rejected by the repo/call pipeline", async () => {
    const a = await import("@/app/dashboard/charity/actions");
    role("charity_owner");
    const u = await a.updateListingAction(other.id, { listingKind: "application_required", currency: "USD", applicationStatus: "accepting" });
    expect(!u.ok && u.error.code).toBe("FORBIDDEN");
    role("charity_member");
    const d = await a.deleteListingAction(own.id);
    expect(!d.ok && d.error.code).toBe("FORBIDDEN");
    const i = await a.inviteMemberAction("x@y.example", "charity_member");
    expect(!i.ok && i.error.code).toBe("FORBIDDEN");
  });
  it("confirm and claim actions work without login", async () => {
    const pub = await import("@/app/charity/actions");
    role("anon");
    const c = await pub.confirmListingAction(confirmTokenFor(own.id), "filled", {});
    expect(c.ok && (c.data as { applicationStatus: string }).applicationStatus).toBe("filled");
    const claim = await pub.claimCharityAction({ charityName: "Demo Charity Zed", website: "https://zed.example", contactEmail: "a@zed.example", einLike: "12-3456789" });
    expect(claim.ok && (claim.data as { verification: string }).verification).toBe("pending");
    const badEin = await pub.claimCharityAction({ charityName: "Demo Charity Zed", website: "https://zed.example", contactEmail: "a@zed.example", einLike: "nope" });
    expect(!badEin.ok && badEin.error.fieldErrors?.einLike).toBeTruthy();
  });
  it("extraction: sample .example URL yields candidates, a real host is reported as failed", async () => {
    const a = await import("@/app/dashboard/charity/actions");
    role("charity_owner");
    const ok = await a.extractFromUrlAction("https://demo-charity-alpha.example/run-2027");
    expect(ok.ok && (ok.data as { status: string }).status).toBe("pending_review");
    const blocked = await a.extractFromUrlAction("https://real-charity.org/run");
    expect(blocked.ok && (blocked.data as { status: string }).status).toBe("failed");
  });
});
