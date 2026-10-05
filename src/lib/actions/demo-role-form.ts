"use server";
import { clearDemoRoleAction, resetPreviewDataAction, setDemoRoleAction } from "./demo-role";

/** <form action> wrappers (must return void). The page re-renders after the cookie change. */
export async function chooseRoleFormAction(formData: FormData): Promise<void> {
  await setDemoRoleAction(String(formData.get("role") ?? ""));
}
export async function clearRoleFormAction(): Promise<void> {
  await clearDemoRoleAction();
}
export async function resetPreviewFormAction(): Promise<void> {
  await resetPreviewDataAction();
}
