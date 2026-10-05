import type { ApiResult } from "./result";
import type { Iso } from "./ids";
import type { OperationMap, OperationName } from "./operations";
import type { Role } from "./enums";

export type Ctx = {
  role: Role;
  userId?: string;
  charityIds: string[]; // charities where the user is a member
  sessionId: string; // anonymous session id (analytics, saved items, preview overlay)
  mode: "demo" | "live";
  now: Iso; // injected clock for deterministic tests
  clientKey?: string; // server-derived salted hash of the client IP (never the raw IP); rate-limit key
};

export type Repo = { [K in OperationName]: (ctx: Ctx, input: OperationMap[K]["input"]) => Promise<ApiResult<OperationMap[K]["output"]>> };
export type RepoKind = "fixture" | "supabase";
