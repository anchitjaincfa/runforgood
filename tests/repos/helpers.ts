import { callWith, getRepo, type CallDeps } from "@/lib/repos";
import { createLimiter } from "@/lib/server/limiter";
import type { Ctx } from "@/contract/repo";
import type { Role } from "@/contract/enums";
import type { OperationName } from "@/contract/operations";
import type { Runtime } from "@/contract/env";
import { FIXTURE_NOW } from "@/fixtures";

export const PREVIEW_RUNTIME: Runtime = { adapter: "fixture", writeCapable: false, mode: "demo", mail: "sink", cronEnabled: false, llm: false, reasons: ["not-production"] };
let n = 0;
export function ctxFor(role: Role, over: Partial<Ctx> = {}): Ctx {
  const charity = role === "charity_member" || role === "charity_owner";
  return { role, userId: role === "anon" ? undefined : `u-${role}`, charityIds: charity ? ["ch-01"] : [], sessionId: `sess-${role}-${++n}`, mode: "demo", now: FIXTURE_NOW, ...over };
}
export function mkDeps(over: Partial<CallDeps> = {}): CallDeps {
  return { repo: getRepo(), limiter: createLimiter(() => 0), runtime: PREVIEW_RUNTIME, ...over };
}
/** call an op as `role` with a fresh limiter by default */
export function as<K extends OperationName>(role: Role, op: K, input: unknown, deps: CallDeps = mkDeps(), ctx: Ctx = ctxFor(role)) {
  return callWith(deps, ctx, op, input);
}
