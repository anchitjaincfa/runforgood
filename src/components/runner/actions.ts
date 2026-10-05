"use server";
// W6 server actions for the runner components. Every action goes through call(): validation, rate limit, preview simulation.
import { call } from "@/lib/repos";
import { alertFromForm, inquiryFromForm, outcomeFromForm, toFormState, type FormState } from "./logic";
import type { ListingSignal } from "@/contract/enums";

/** For ApplyBox.outboundAction. Never blocks navigation; returns the raw ApiResult. */
export async function recordOutboundAction(listingId: string): Promise<unknown> {
  return call("recordOutbound", { listingId: String(listingId) });
}

export async function inquiryAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const listingId = typeof fd.get("listingId") === "string" ? (fd.get("listingId") as string) : "";
  return toFormState(await call("createInquiry", inquiryFromForm(fd, listingId)), "Your message was sent to the charity. They reply to the email you gave.");
}

export async function outcomeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const listingId = typeof fd.get("listingId") === "string" ? (fd.get("listingId") as string) : "";
  return toFormState(await call("reportOutcome", outcomeFromForm(fd, listingId)), "Thanks. Your outcome was recorded as self-reported.");
}

export async function postSignalAction(listingId: string, signal: ListingSignal): Promise<unknown> {
  return call("postSignal", { listingId: String(listingId), signal });
}

export async function alertSignupAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const r = await call("createAlert", alertFromForm(fd, new Date().toISOString()));
  return toFormState(r, "Check your inbox. We sent a confirmation link; alerts only start once you confirm.");
}
