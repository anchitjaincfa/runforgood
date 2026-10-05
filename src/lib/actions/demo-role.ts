"use server";
import { cookies } from "next/headers";
import type { Role } from "@/contract/enums";
import { fail, ok, type ApiResult } from "@/contract/result";
import { getRuntime } from "@/lib/env";
import { OVERLAY_COOKIE } from "@/lib/server/overlay";
import { DEMO_ROLE_COOKIE, DEMO_ROLE_MAX_AGE_S, isDemoRole } from "./roles";

const NOT_DEMO = "Role switching is only available in demo mode. Live sign-in uses email magic links, which are not configured in this build.";

/** Sets the rf_demo_role cookie. Refuses (and sets nothing) unless runtime.mode === "demo". */
export async function setDemoRoleAction(role: string): Promise<ApiResult<{ role: Role }>> {
  if (getRuntime().mode !== "demo") return fail("FORBIDDEN", NOT_DEMO);
  if (!isDemoRole(role)) return fail("VALIDATION", "Unknown role", { fieldErrors: { role: ["Choose one of the listed roles"] } });
  const jar = await cookies();
  jar.set(DEMO_ROLE_COOKIE, role, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DEMO_ROLE_MAX_AGE_S });
  return ok({ role });
}

export async function clearDemoRoleAction(): Promise<ApiResult<{ role: Role }>> {
  const jar = await cookies();
  jar.delete(DEMO_ROLE_COOKIE);
  return ok({ role: "anon" as Role });
}

/** Clears the signed rf_preview overlay cookie (simulated saves, reports, confirmations). */
export async function resetPreviewDataAction(): Promise<ApiResult<{ reset: true }>> {
  const jar = await cookies();
  jar.delete(OVERLAY_COOKIE);
  return ok({ reset: true as const });
}
