"use server";
import { call } from "@/lib/repos";
import { reportFromForm, toFormState, type FormState } from "@/components/runner/logic";

export async function reportAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return toFormState(await call("reportListing", reportFromForm(fd)), "Thank you. A moderator will look at your report.");
}
