import "server-only";
import type { Repo } from "@/contract/repo";
import { ok } from "@/contract/result";
import * as E from "@/lib/engine";
import { track } from "@/lib/server/analytics";
import { loadState } from "./shared";

export const systemOps = {
  async getHealth(ctx) {
    return ok({ status: "ok", mode: ctx.mode, adapter: "fixture", commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7), time: ctx.now });
  },
  async recordEvent(ctx, input) {
    await track(ctx, input.name, input.props); // unknown names / extra props are dropped silently (never an error to the client)
    return ok({ recorded: true as const });
  },
  async runDailyJobs(ctx) {
    const st = await loadState(ctx);
    const hidden = st.ds.listings.filter((l) => !l.hidden && !l.softDeletedAt && E.deriveFreshness(l, ctx.now) === "stale").length;
    return ok({ alertsQueued: st.overlay.alerts.filter((a) => a.confirmed).length, remindersQueued: 0, hidden });
  },
  async dispatchOutbox() { return ok({ sent: 0, skipped: 0 }); },
} satisfies Partial<Repo>;
