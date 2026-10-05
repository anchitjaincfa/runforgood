import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
import { OVERLAY_COOKIE, decodeOverlay, emptyOverlay, encodeOverlay, overlayStatus, readOverlay, writeOverlay } from "@/lib/server/overlay";
import { confirmTokenFor } from "@/lib/repos/tokens";
import { GOLDEN } from "@/fixtures";
import { getCookie, resetCookies } from "./cookie-mock";
import { as } from "./helpers";

beforeEach(() => resetCookies());
afterEach(() => vi.unstubAllEnvs());

describe("overlay secret (E)", () => {
  it("test/dev: fallback secret is enabled", () => {
    expect(overlayStatus()).toBe("enabled");
  });
  it("deployed (preview/production) without RFG_PREVIEW_SECRET: disabled, reads empty, writes no-op", async () => {
    const o = emptyOverlay(); o.saved = ["x"];
    const enc = encodeOverlay(o); // signed with the dev fallback
    for (const env of ["preview", "production"]) {
      resetCookies();
      vi.stubEnv("VERCEL_ENV", env);
      vi.stubEnv("RFG_PREVIEW_SECRET", "");
      expect(overlayStatus()).toBe("disabled:no-secret");
      await writeOverlay(o);
      expect(getCookie(OVERLAY_COOKIE)).toBeUndefined();
      resetCookies();
      // a cookie forged with the repo's hard-coded fallback is NOT honoured
      const jar = await import("./cookie-mock");
      jar.setCookie(OVERLAY_COOKIE, enc);
      expect((await readOverlay()).saved).toEqual([]);
      expect(decodeOverlay(enc).saved).toEqual([]);
    }
  });
  it("deployed with a secret: enabled and round-trips", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("RFG_PREVIEW_SECRET", "a-long-random-secret-value-for-tests");
    expect(overlayStatus()).toBe("enabled");
    const o = emptyOverlay(); o.saved = ["y"];
    await writeOverlay(o);
    expect((await readOverlay()).saved).toEqual(["y"]);
  });
});

describe("overlay schema bounds (E)", () => {
  const roundtrip = (patch: Record<string, unknown>) => {
    const o = { ...emptyOverlay(1000), ...patch } as never;
    return decodeOverlay(encodeOverlay(o), 2000);
  };
  it("accepts a normal overlay", () => {
    expect(roundtrip({ saved: ["a"] }).saved).toEqual(["a"]);
  });
  it("drops overlays with oversize strings, oversize arrays, wrong types or unknown keys", () => {
    expect(roundtrip({ saved: ["x".repeat(500)] }).saved).toEqual([]);
    expect(roundtrip({ saved: Array.from({ length: 300 }, (_, i) => `s${i}`) }).saved).toEqual([]);
    expect(roundtrip({ alerts: [{ id: "a", confirmed: "yes" }] }).alerts).toEqual([]);
    expect(roundtrip({ evil: 1 }).saved).toEqual([]);
    expect(roundtrip({ adminDecisions: { "listing:x": "y".repeat(200) } }).adminDecisions).toEqual({});
  });
});

describe("one-time confirmation tokens (G)", () => {
  it("second use of the same token is CONFLICT with generic wording; other tokens still work", async () => {
    const token = confirmTokenFor(GOLDEN.freshConfirmed);
    const first = await as("anon", "confirmListingByToken", { token, status: "filled" });
    expect(first.ok).toBe(true);
    const second = await as("anon", "confirmListingByToken", { token, status: "still_accepting" });
    expect(!second.ok && second.error.code).toBe("CONFLICT");
    expect(!second.ok && second.error.message).toBe("This link was already used");
    const other = await as("anon", "confirmListingByToken", { token: confirmTokenFor(GOLDEN.staleHidden), status: "still_accepting" });
    expect(other.ok).toBe(true);
  });
  it("replay cannot flip a closed listing back to accepting", async () => {
    const token = confirmTokenFor(GOLDEN.freshConfirmed);
    await as("anon", "confirmListingByToken", { token, status: "filled" });
    await as("anon", "confirmListingByToken", { token, status: "still_accepting" });
    const l = await as("anon", "getListing", { slug: GOLDEN.freshConfirmed });
    expect(l.ok && l.data.applicationStatus).toBe("filled");
  });
  it("alert confirm is idempotent", async () => {
    const token = "alert-al-0123abcd-demo0001";
    expect((await as("anon", "confirmAlert", { token })).ok).toBe(true);
    expect((await as("anon", "confirmAlert", { token })).ok).toBe(true);
  });
});
