import "server-only";
import type { Repo } from "@/contract/repo";
import { publicOps } from "./public";
import { runnerOps } from "./runner";
import { charityOps } from "./charity";
import { adminOps } from "./admin";
import { systemOps } from "./system";

/** Fixture adapter. The `Repo` annotation makes a missing OperationName a compile error. */
export const FixtureRepo: Repo = { ...publicOps, ...runnerOps, ...charityOps, ...adminOps, ...systemOps };
