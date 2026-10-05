import { beforeEach, describe, expect, it, vi } from "vitest";

const runtime = { cronEnabled: true, mode: "demo", writeCapable: false, adapter: "fixture", mail: "sink", llm: false, reasons: [] as string[] };
vi.mock("@/lib/env", () => ({ getRuntime: () => runtime }));
vi.mock("@/lib/server/limiter", () => ({ fixtureLimiter: {} }));
const callWith = vi.fn(async (_d: unknown, _c: unknown, op: string) => ({ ok: true, data: op === "runDailyJobs" ? { alertsQueued: 1, remindersQueued: 0, hidden: 2 } : { sent: 0, skipped: 0 }, meta: { requestId: "r", simulated: true } }));
vi.mock("@/lib/repos", () => ({ callWith: (...a: unknown[]) => (callWith as unknown as (...x: unknown[]) => unknown)(...a), getRepo: () => ({}) }));

import { GET } from "@/app/api/cron/daily/route";
import { resetRunLocks, safeEqual } from "@/lib/jobs/lock";

const req = (auth?: string) => new Request("http://x/api/cron/daily", { headers: auth ? { authorization: auth } : {} });

beforeEach(() => { resetRunLocks(); callWith.mockClear(); runtime.cronEnabled = true; process.env.CRON_SECRET = "s3cret-value"; });

describe("cron route", () => {
  it("503 when secret unset or cron disabled", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req("Bearer x"))).status).toBe(503);
    process.env.CRON_SECRET = "s";
    runtime.cronEnabled = false;
    expect((await GET(req("Bearer s"))).status).toBe(503);
  });
  it("401 without or with wrong secret", async () => {
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("Bearer nope"))).status).toBe(401);
    expect(callWith).not.toHaveBeenCalled();
  });
  it("200 with secret, runs both ops once per UTC day", async () => {
    const res = await GET(req("Bearer s3cret-value"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.jobs.hidden).toBe(2);
    expect(callWith).toHaveBeenCalledTimes(2);
    const again = await (await GET(req("Bearer s3cret-value"))).json();
    expect(again.data.alreadyRan).toBe(true);
    expect(callWith).toHaveBeenCalledTimes(2);
  });
  it("safeEqual", () => { expect(safeEqual("a", "a")).toBe(true); expect(safeEqual("a", "ab")).toBe(false); });
});
