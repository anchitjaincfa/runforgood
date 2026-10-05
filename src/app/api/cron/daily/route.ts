import { NextResponse } from "next/server";
import { HTTP_STATUS, fail, ok, type ApiResult } from "@/contract/result";
import type { Ctx } from "@/contract/repo";
import { getRuntime } from "@/lib/env";
import { callWith, getRepo } from "@/lib/repos";
import { fixtureLimiter } from "@/lib/server/limiter";
import { runOncePerDay, safeEqual } from "@/lib/jobs/lock";

export const dynamic = "force-dynamic";

const json = (r: ApiResult<unknown>, status?: number) =>
  NextResponse.json(r, { status: status ?? (r.ok ? 200 : HTTP_STATUS[r.error.code]), headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const runtime = getRuntime();
  if (!secret || !runtime.cronEnabled) return json(fail("INTERNAL", "Cron is not enabled in this environment"), 503);

  const header = req.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${secret}`)) return json(fail("UNAUTHENTICATED", "Invalid cron credentials"), 401);

  const now = new Date().toISOString();
  const ctx: Ctx = { role: "service", charityIds: [], sessionId: "cron", mode: runtime.mode, now };
  const deps = { repo: getRepo(), limiter: fixtureLimiter, runtime };

  const { result, alreadyRan } = await runOncePerDay(now.slice(0, 10), async () => {
    const jobs = await callWith(deps, ctx, "runDailyJobs", {});
    if (!jobs.ok) return jobs as ApiResult<unknown>;
    const outbox = await callWith(deps, ctx, "dispatchOutbox", {});
    if (!outbox.ok) return outbox as ApiResult<unknown>;
    return ok({ date: now.slice(0, 10), jobs: jobs.data, outbox: outbox.data }, { simulated: jobs.meta?.simulated || outbox.meta?.simulated });
  });
  if (!result.ok) return json(result);
  return json(alreadyRan ? ok({ ...(result.data as object), alreadyRan: true }) : result);
}
