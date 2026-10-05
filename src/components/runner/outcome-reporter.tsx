"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Banner } from "@/components/ui/banner";
import { SimulatedNotice } from "@/components/system/page-header";
import { outcomeAction } from "./actions";
import { fieldError, IDLE, OUTCOME_CHOICES, type FormState } from "./logic";

export function OutcomeReporter({ listingId }: { listingId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(outcomeAction, IDLE);
  const p = `out-${listingId}`;
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <fieldset className="space-y-2">
        <legend className="text-base font-semibold">What happened with your application?</legend>
        <p className="text-xs text-muted">Self-reported, never inferred. We only record what you tell us, and we never guess an outcome from a click.</p>
        {OUTCOME_CHOICES.map((c) => (
          <label key={c.value} className="flex min-h-10 items-center gap-2 text-sm">
            <input type="radio" name="outcome" value={c.value} required className="size-4" />
            {c.label}
          </label>
        ))}
        {fieldError(state, "outcome") ? <p role="alert" className="text-xs text-bad">Choose one option.</p> : null}
      </fieldset>
      <input type="hidden" name="listingId" value={listingId} />
      <Field id={`${p}-note`} label="Note (optional, up to 300 characters)" error={fieldError(state, "note")}>
        <Input id={`${p}-note`} name="note" maxLength={300} />
      </Field>
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Saving…" : "Record my outcome"}</Button>
      {state.status === "ok" ? <Banner tone="ok">{state.message}</Banner> : null}
      {state.status === "error" ? <Banner tone="bad">{state.message}</Banner> : null}
      <SimulatedNotice simulated={state.simulated} />
    </form>
  );
}
