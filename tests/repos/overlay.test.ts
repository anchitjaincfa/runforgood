import { describe, it, expect, beforeEach, vi } from "vitest";
import { buildDataset, GOLDEN } from "@/fixtures";
import { applyOverlay, decodeOverlay, emptyOverlay, encodeOverlay, readOverlay, writeOverlay, OVERLAY_COOKIE, OVERLAY_MAX_BYTES, OVERLAY_TTL_MS } from "@/lib/server/overlay";
import { getCookie, resetCookies, setCookie, setReadonly } from "./cookie-mock";

vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
beforeEach(() => resetCookies());

describe("overlay codec", () => {
  it("round-trips", () => {
    const o = emptyOverlay(1000); o.saved = ["a", "b"]; o.alerts = [{ id: "al-1", confirmed: true }];
    const back = decodeOverlay(encodeOverlay(o), 2000);
    expect(back.saved).toEqual(["a", "b"]);
    expect(back.alerts).toEqual([{ id: "al-1", confirmed: true }]);
  });
  it("tamper => empty overlay", () => {
    const o = emptyOverlay(1000); o.saved = ["a"];
    const enc = encodeOverlay(o);
    const [p, m] = enc.split(".");
    const forged = Buffer.from(JSON.stringify({ ...o, saved: ["evil"] })).toString("base64url");
    expect(decodeOverlay(`${forged}.${m}`, 2000).saved).toEqual([]);
    expect(decodeOverlay(`${p}.AAAA`, 2000).saved).toEqual([]);
    expect(decodeOverlay("garbage", 2000).saved).toEqual([]);
    expect(decodeOverlay(undefined, 2000).saved).toEqual([]);
    expect(decodeOverlay(enc, 2000, "other-secret").saved).toEqual([]);
  });
  it("expires after the TTL", () => {
    const o = emptyOverlay(1000); o.saved = ["a"];
    const enc = encodeOverlay(o);
    expect(decodeOverlay(enc, 1000 + OVERLAY_TTL_MS - 1).saved).toEqual(["a"]);
    expect(decodeOverlay(enc, 1000 + OVERLAY_TTL_MS + 1).saved).toEqual([]);
    expect(OVERLAY_TTL_MS).toBe(30 * 60 * 1000);
  });
  it("evicts oldest entries to stay within the size cap", () => {
    const o = emptyOverlay(1000);
    for (let i = 0; i < 200; i++) o.reports.push({ id: `rp-${i}`, listingId: `ls-${String(i).padStart(3, "0")}`, reason: "stale", at: "2026-10-05T12:00:00.000Z" });
    const enc = encodeOverlay(o);
    expect(enc.length).toBeLessThanOrEqual(OVERLAY_MAX_BYTES);
    const back = decodeOverlay(enc, 2000);
    expect(back.reports.length).toBeGreaterThan(5);
    expect(back.reports.length).toBeLessThan(200);
    expect(back.reports[back.reports.length - 1].id).toBe("rp-199"); // newest kept
    expect(back.reports.some((r) => r.id === "rp-0")).toBe(false); // oldest evicted
    expect(o.reports.length).toBe(200); // input not mutated
  });
  it("evicts record collections too", () => {
    const o = emptyOverlay(1000);
    for (let i = 0; i < 150; i++) o.adminDecisions[`listing:ls-${i}`] = "hide";
    const back = decodeOverlay(encodeOverlay(o), 2000);
    expect(JSON.stringify(back).length).toBeLessThan(OVERLAY_MAX_BYTES * 2);
    expect(Object.keys(back.adminDecisions)).not.toContain("listing:ls-0");
    expect(Object.keys(back.adminDecisions)).toContain("listing:ls-149");
  });
});

describe("overlay cookie IO", () => {
  it("write then read", async () => {
    const o = emptyOverlay(); o.saved = ["x"];
    await writeOverlay(o);
    expect(getCookie(OVERLAY_COOKIE)).toBeTruthy();
    expect((await readOverlay()).saved).toEqual(["x"]);
  });
  it("write is a no-op (no throw) when cookies are read-only; read tolerates a forged cookie", async () => {
    setReadonly(true);
    await expect(writeOverlay(emptyOverlay())).resolves.toBeUndefined();
    setReadonly(false);
    setCookie(OVERLAY_COOKIE, "forged.value");
    expect((await readOverlay()).saved).toEqual([]);
  });
});

describe("applyOverlay", () => {
  const ds = buildDataset();
  it("returns the same dataset when nothing to patch", () => {
    expect(applyOverlay(ds, emptyOverlay())).toBe(ds);
  });
  it("patches status / lastConfirmedAt / deadline and promotes verification", () => {
    const o = emptyOverlay();
    o.listingPatches[GOLDEN.staleHidden] = { applicationStatus: "filled", lastConfirmedAt: "2026-10-05T12:00:00.000Z", inventoryLevel: "limited", deadlineAt: "2026-12-01T00:00:00.000Z" };
    const out = applyOverlay(ds, o);
    const l = out.listings.find((x) => x.id === GOLDEN.staleHidden)!;
    expect(l).toMatchObject({ applicationStatus: "filled", inventoryLevel: "limited", lastConfirmedAt: "2026-10-05T12:00:00.000Z", deadlineAt: "2026-12-01T00:00:00.000Z", verificationStatus: "charity_confirmed" });
    expect(ds.listings.find((x) => x.id === GOLDEN.staleHidden)!.applicationStatus).toBe("accepting"); // pure
  });
  it("applies moderation and charity decisions", () => {
    const o = emptyOverlay();
    o.adminDecisions[`listing:${GOLDEN.freshConfirmed}`] = "hide";
    o.adminDecisions[`listing:${GOLDEN.expired}`] = "mark_disputed";
    o.adminDecisions["charity:ch-04"] = "admin_verified:11";
    const out = applyOverlay(ds, o);
    expect(out.listings.find((x) => x.id === GOLDEN.freshConfirmed)!.hidden).toBe(true);
    expect(out.listings.find((x) => x.id === GOLDEN.expired)).toMatchObject({ disputed: true, verificationStatus: "disputed" });
    expect(out.charities.find((x) => x.id === "ch-04")).toMatchObject({ verification: "admin_verified", identityVerified: true, officialPartnerVerified: true });
  });
});
