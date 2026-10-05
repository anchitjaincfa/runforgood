"use client";
import { useActionState, type ReactNode } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SimulatedNotice } from "@/components/system/page-header";
import { flattenFieldErrors, type ActionState } from "./logic";

export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Generic mutation form: pending state, field errors, success + simulated notice (announced politely). */
export function ActionForm({ action, submitLabel, children, className, variant = "primary" }: {
  action: FormAction; submitLabel: string; children: ReactNode; className?: string; variant?: "primary" | "secondary" | "danger";
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const errors = state && !state.ok ? flattenFieldErrors(state.fieldErrors) : [];
  return (
    <form action={formAction} className={cn("space-y-3", className)}>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant={variant} disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
      </div>
      <div aria-live="polite" className="space-y-2">
        {state?.ok ? <><Banner tone="ok">Saved: {state.message}</Banner><SimulatedNotice simulated={state.simulated} /></> : null}
        {state && !state.ok ? (
          <Banner tone="bad">
            <p>Not saved: {state.message}</p>
            {errors.length ? <ul className="mt-1 list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul> : null}
          </Banner>
        ) : null}
      </div>
    </form>
  );
}
