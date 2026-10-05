"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/repos";
import { ROUTES } from "@/contract/routes";
import type { ApiResult } from "@/contract/result";
import { formToCreateInput, formToUpdateInput, mapFieldErrors, type FormValues } from "@/components/charity/logic";
import { fail } from "@/contract/result";

type R = ApiResult<unknown>;
const refresh = (r: R, ...paths: string[]) => { if (r.ok) for (const p of paths) revalidatePath(p); return r; };
const remap = (r: R): R => (r.ok || !r.error.fieldErrors ? r : { ok: false, error: { ...r.error, fieldErrors: mapFieldErrors(r.error.fieldErrors) } });

export async function createListingAction(values: FormValues): Promise<R> {
  const m = formToCreateInput(values);
  if (!m.ok) return fail("VALIDATION", "Some fields need attention", { fieldErrors: m.fieldErrors });
  return refresh(remap(await call("createListing", m.value)), ROUTES.dash.listings());
}
export async function updateListingAction(id: string, values: FormValues): Promise<R> {
  const m = formToUpdateInput(id, values);
  if (!m.ok) return fail("VALIDATION", "Some fields need attention", { fieldErrors: m.fieldErrors });
  return refresh(remap(await call("updateListing", m.value)), ROUTES.dash.listings(), ROUTES.dash.listing(id));
}
export async function deleteListingAction(id: string): Promise<R> {
  return refresh(await call("deleteListing", { id }), ROUTES.dash.listings());
}
export async function setStatusAction(id: string, action: string, deadlineAt?: string): Promise<R> {
  return refresh(await call("setListingStatus", { id, action, ...(deadlineAt ? { deadlineAt } : {}) }), ROUTES.dash.listings(), ROUTES.dash.listing(id));
}
export async function inviteMemberAction(email: string, role: string): Promise<R> {
  return call("inviteMember", { email, role });
}
export async function updateInquiryStatusAction(id: string, status: string): Promise<R> {
  return refresh(await call("updateInquiryStatus", { id, status }), ROUTES.dash.inquiries());
}
export async function saveTemplateAction(name: string, body: string, id?: string): Promise<R> {
  return refresh(await call("saveTemplate", { name, body, ...(id ? { id } : {}) }), ROUTES.dash.inquiries());
}
export async function saveEmbedConfigAction(theme: string, maxItems: number): Promise<R> {
  return refresh(await call("saveEmbedConfig", { theme, maxItems }), ROUTES.dash.embed());
}
export async function stageImportAction(csv: string): Promise<R> { return call("stageImport", { csv }); }
export async function getImportAction(id: string): Promise<R> { return call("getImport", { id }); }
export async function commitImportAction(id: string): Promise<R> { return refresh(await call("commitImport", { id }), ROUTES.dash.listings()); }
export async function extractFromUrlAction(url: string): Promise<R> { return call("extractFromUrl", { url }); }
export async function reviewExtractionAction(id: string, decision: "approve" | "reject", edits?: Record<string, string>, eventId?: string): Promise<R> {
  return refresh(await call("reviewExtraction", { id, decision, ...(edits ? { edits } : {}), ...(eventId ? { eventId } : {}) }), ROUTES.dash.listings());
}
