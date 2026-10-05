"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SimulatedNotice } from "@/components/system/page-header";
import { IDLE, type FormState } from "@/components/runner/logic";
import { confirmAlertAction } from "../../actions";

export function ConfirmForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(confirmAlertAction, IDLE);
  if (state.status === "ok") {
    return (
      <div className="space-y-3">
        <Banner tone="ok">{state.message} You will get alerts at the frequency you chose.</Banner>
        <SimulatedNotice simulated={state.simulated} />
        {typeof state.data === "string" ? <Link href={state.data} className="inline-flex min-h-10 items-center text-info underline">Manage your alert preferences</Link> : null}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <p className="text-sm">Press the button to confirm that you asked for these emails. Until you do, we send nothing.</p>
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Confirming…" : "Confirm my alerts"}</Button>
      {state.status === "error" ? <Banner tone="bad">{state.message}</Banner> : null}
    </form>
  );
}
