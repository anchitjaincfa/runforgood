"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/repos";
import { toActionState, type ActionState } from "@/components/admin/logic";
import { organizerClaimFromForm } from "@/components/admin/mappers";

export async function organizerClaimAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  if (typeof fd.get("hp") === "string" && fd.get("hp") !== "") return { ok: true, message: "claim received; an admin will review it", simulated: true }; // honeypot: silently drop bots
  const res = await call("organizerClaim", organizerClaimFromForm(fd));
  revalidatePath("/organizer", "layout");
  revalidatePath("/admin", "layout");
  return toActionState(res, "claim received; an admin will review it");
}
