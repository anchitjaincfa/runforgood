import "server-only";
import { resolveRuntime, type RuntimeEnv, type Runtime } from "@/contract/env";

let cached: Runtime | undefined;
export function getRuntime(): Runtime {
  cached ??= resolveRuntime(process.env as unknown as RuntimeEnv);
  return cached;
}
