import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
const rt = vi.hoisted(() => ({ mode: "demo" as "demo" | "live" }));
vi.mock("@/lib/env", () => ({ getRuntime: () => ({ adapter: "fixture", writeCapable: false, mode: rt.mode, mail: "sink", cronEnabled: false, llm: false, reasons: [] }) }));
import { renderToStaticMarkup } from "react-dom/server";
import { clearDemoRoleAction, resetPreviewDataAction, setDemoRoleAction } from "@/lib/actions/demo-role";
import { ROLE_CARDS, isDemoRole } from "@/lib/actions/roles";
import { getCtx } from "@/lib/server/ctx";
import { OVERLAY_COOKIE } from "@/lib/server/overlay";
import SignInPage from "@/app/sign-in/page";
import { getCookie, resetCookies, setCookie } from "../repos/cookie-mock";

beforeEach(() => { resetCookies(); rt.mode = "demo"; });

describe("demo role actions", () => {
  it("sets the cookie in demo mode and ctx honours it", async () => {
    const r = await setDemoRoleAction("moderator");
    expect(r.ok).toBe(true);
    expect(getCookie("rf_demo_role")).toBe("moderator");
    expect((await getCtx()).role).toBe("moderator");
  });
  it("TRIPWIRE: never sets the role cookie when mode !== demo", async () => {
    rt.mode = "live";
    for (const role of ROLE_CARDS.map((c) => c.role)) {
      const r = await setDemoRoleAction(role);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("FORBIDDEN");
    }
    expect(getCookie("rf_demo_role")).toBeUndefined();
  });
  it("rejects unknown roles (including service)", async () => {
    for (const bad of ["service", "root", "", "__proto__"]) {
      const r = await setDemoRoleAction(bad);
      expect(r.ok).toBe(false);
    }
    expect(getCookie("rf_demo_role")).toBeUndefined();
    expect(isDemoRole("service")).toBe(false);
  });
  it("clear and reset", async () => {
    setCookie("rf_demo_role", "admin");
    setCookie(OVERLAY_COOKIE, "x.y");
    expect((await clearDemoRoleAction()).ok).toBe(true);
    expect(getCookie("rf_demo_role")).toBeUndefined();
    expect((await resetPreviewDataAction()).ok).toBe(true);
    expect(getCookie(OVERLAY_COOKIE)).toBeUndefined();
  });
});

describe("sign-in page", () => {
  it("demo mode renders a card per role, current role and reset button", async () => {
    setCookie("rf_demo_role", "runner");
    const html = renderToStaticMarkup(await SignInPage());
    for (const c of ROLE_CARDS) expect(html).toContain(c.title);
    expect(html).toContain("Current role");
    expect(html).toContain("Reset preview data");
  });
  it("non-demo mode explains magic links and renders no role forms", async () => {
    rt.mode = "live";
    const html = renderToStaticMarkup(await SignInPage());
    expect(html).toContain("magic links");
    expect(html).not.toContain("Use this role");
  });
});
