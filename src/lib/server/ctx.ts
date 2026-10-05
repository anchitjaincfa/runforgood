import "server-only";
import { cookies } from "next/headers";
import type { Ctx } from "@/contract/repo";
import type { Role } from "@/contract/enums";
import { FIXTURE_NOW } from "@/fixtures";
import { getRuntime } from "@/lib/env";

const DEMO_ROLES: Role[] = ["anon", "runner", "charity_member", "charity_owner", "moderator", "admin"];
export function demoRoles(): Role[] { return [...DEMO_ROLES]; }

export const FALLBACK_SESSION_ID = "anon-session";
const SID_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** Reads cookies: rf_sid (anonymous session), rf_demo_role (honoured ONLY in demo mode). Never throws. */
export async function getCtx(): Promise<Ctx> {
  const runtime = getRuntime();
  let sid: string | undefined;
  let roleCookie: string | undefined;
  try {
    const jar = await cookies();
    const v = jar.get("rf_sid")?.value;
    if (v && SID_RE.test(v)) sid = v;
    roleCookie = jar.get("rf_demo_role")?.value;
    if (!sid) {
      const fresh = "s_" + crypto.randomUUID().replace(/-/g, "");
      try {
        jar.set("rf_sid", fresh, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
        sid = fresh; // set succeeded (route handler / server action)
      } catch {
        /* render phase: cookies are read-only */
      }
    }
  } catch {
    /* outside a request scope */
  }
  const role: Role = runtime.mode === "demo" && roleCookie && (DEMO_ROLES as string[]).includes(roleCookie) ? (roleCookie as Role) : "anon";
  const charityRole = role === "charity_member" || role === "charity_owner";
  return {
    role,
    userId: role === "anon" ? undefined : `demo-user-${role}`,
    charityIds: charityRole ? ["ch-01"] : [],
    sessionId: sid ?? FALLBACK_SESSION_ID,
    mode: runtime.mode,
    now: runtime.adapter === "fixture" ? FIXTURE_NOW : new Date().toISOString(),
  };
}
