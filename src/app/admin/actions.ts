"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/repos";
import { toActionState, type ActionState } from "@/components/admin/logic";
import {
  decideClaimFromForm, moderateFromForm, outreachFromForm, raceFromForm, resolveConflictFromForm, resolveDuplicateFromForm,
  resolveReportFromForm, sourceFromForm, verifyFromForm,
} from "@/components/admin/mappers";

function done(state: ActionState): ActionState {
  revalidatePath("/admin", "layout"); // overlay-persisted decisions must show on the next render
  return state;
}

export async function verifyCharityAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminVerifyCharity", verifyFromForm(fd));
  return done(toActionState(res, "charity verification updated"));
}
export async function moderateListingAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminModerateListing", moderateFromForm(fd));
  return done(toActionState(res, "moderation action applied"));
}
export async function resolveReportAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminResolveReport", resolveReportFromForm(fd));
  return done(toActionState(res, "report updated"));
}
export async function upsertRaceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminUpsertRace", raceFromForm(fd));
  return done(toActionState(res, res.ok ? `race ${res.data.seriesSlug} validated` : ""));
}
export async function resolveDuplicateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminResolveDuplicate", resolveDuplicateFromForm(fd));
  return done(toActionState(res, "duplicate resolved"));
}
export async function resolveConflictAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminResolveConflict", resolveConflictFromForm(fd));
  return done(toActionState(res, "conflict resolved"));
}
export async function upsertOutreachAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminUpsertOutreach", outreachFromForm(fd));
  return done(toActionState(res, "outreach row saved (draft only, nothing is sent)"));
}
export async function upsertSourceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminUpsertSource", sourceFromForm(fd));
  return done(toActionState(res, "source allowlist updated"));
}
export async function decideClaimAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await call("adminDecideOrganizerClaim", decideClaimFromForm(fd));
  return done(toActionState(res, "organizer claim decided"));
}
