"use server";
import { call } from "@/lib/repos";
import { alertTokenFor } from "@/lib/repos/tokens";
import { ROUTES } from "@/contract/routes";
import { prefsFromForm, toFormState, type FormState } from "@/components/runner/logic";

function tokenOf(fd: FormData): string { const t = fd.get("token"); return typeof t === "string" ? t.slice(0, 200) : ""; }

export async function confirmAlertAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const r = await call("confirmAlert", { token: tokenOf(fd) });
  const s = toFormState(r, "Your alerts are confirmed.");
  if (r.ok) return { ...s, data: ROUTES.alertManage(alertTokenFor(r.data.id)) };
  return s;
}

export async function updatePrefsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return toFormState(await call("updateAlertPrefs", prefsFromForm(fd, tokenOf(fd))), "Your preferences were saved.");
}

export async function unsubscribeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return toFormState(await call("unsubscribeAlert", { token: tokenOf(fd) }), "You are unsubscribed. No more alert emails will be sent.");
}

export async function exportAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const r = await call("exportMyData", { token: tokenOf(fd) });
  const s = toFormState(r, "Your data export is ready.");
  if (r.ok) return { ...s, data: JSON.stringify(r.data, null, 2) };
  return s;
}

export async function deleteAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return toFormState(await call("deleteMyData", { token: tokenOf(fd) }), "Your data was deleted.");
}
