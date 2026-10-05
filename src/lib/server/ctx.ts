import "server-only";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { Ctx } from "@/contract/repo";
import type { Role } from "@/contract/enums";
import { FIXTURE_NOW } from "@/fixtures";
import { getRuntime } from "@/lib/env";

const DEMO_ROLES: Role[] = ["anon", "runner", "charity_member", "charity_owner", "moderator", "admin"];
export function demoRoles(): Role[] { return [...DEMO_ROLES]; }

export const FALLBACK_SESSION_ID = "anon-session";
const SID_RE = /^[A-Za-z0-9_-]{8,64}$/;

const IP_RE = /^[0-9a-fA-F:.]{3,45}$/;
/** First hop of x-vercel-forwarded-for, else x-forwarded-for, else x-real-ip. Returns undefined when absent/malformed. */
export function clientIpOf(h: Headers): string | undefined {
  const candidates = [h.get("x-vercel-forwarded-for"), h.get("x-forwarded-for")?.split(",")[0], h.get("x-real-ip")];
  for (const c of candidates) {
    const v = c?.trim();
    if (v && IP_RE.test(v)) return v;
  }
  return undefined;
}
/** sha256(UTC-date salt | ip), truncated. The raw IP is never stored; the salt rotates daily so keys cannot be correlated across days. */
export function deriveClientKey(h: Headers, now: Date = new Date()): string | undefined {
  const ip = clientIpOf(h);
  if (!ip) return undefined;
  return createHash("sha256").update(`rfg-client|${now.toISOString().slice(0, 10)}|${ip}`).digest("hex").slice(0, 32);
}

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
  let clientKey: string | undefined;
  try { clientKey = deriveClientKey(await headers()); } catch { /* outside a request scope */ }
  const role: Role = runtime.mode === "demo" && roleCookie && (DEMO_ROLES as string[]).includes(roleCookie) ? (roleCookie as Role) : "anon";
  const charityRole = role === "charity_member" || role === "charity_owner";
  return {
    role,
    userId: role === "anon" ? undefined : `demo-user-${role}`,
    charityIds: charityRole ? ["ch-01"] : [],
    sessionId: sid ?? FALLBACK_SESSION_ID,
    ...(clientKey ? { clientKey } : {}),
    mode: runtime.mode,
    now: runtime.adapter === "fixture" ? FIXTURE_NOW : new Date().toISOString(),
  };
}
