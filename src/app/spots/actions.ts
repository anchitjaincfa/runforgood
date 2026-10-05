"use server";
import { call } from "@/lib/repos";

/** Save / unsave a listing (session overlay in the demo). Returns the ApiResult so clients can show errors. */
export async function toggleSaveAction(listingId: string, save: boolean) {
  return call(save ? "saveListing" : "unsaveListing", { listingId });
}
export async function savePresetAction(name: string, query: Record<string, unknown>) {
  return call("savePreset", { name, query });
}
export async function deletePresetAction(id: string) {
  return call("deletePreset", { id });
}
