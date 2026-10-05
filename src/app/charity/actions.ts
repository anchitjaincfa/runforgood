"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/repos";
import { ROUTES } from "@/contract/routes";
import { fail, type ApiResult } from "@/contract/result";
import { claimToInput, confirmInput, type FormValues } from "@/components/charity/logic";

export async function claimCharityAction(values: FormValues, honeypot?: string): Promise<ApiResult<unknown>> {
  const m = claimToInput(values);
  if (!m.ok) return fail("VALIDATION", "Some fields need attention", { fieldErrors: m.fieldErrors });
  return call("claimCharity", { ...m.value, ...(honeypot ? { hp: honeypot } : {}) });
}

export async function confirmListingAction(token: string, status: string, extra: { deadlineAt?: string; inventoryLevel?: string }): Promise<ApiResult<unknown>> {
  const m = confirmInput(token, status, extra);
  if (!m.ok) return fail("VALIDATION", "Some fields need attention", { fieldErrors: m.fieldErrors });
  const r = await call("confirmListingByToken", m.value);
  if (r.ok) revalidatePath(ROUTES.confirmListing(token));
  return r;
}
