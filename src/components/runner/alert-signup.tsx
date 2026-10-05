"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Honeypot, Input, Select } from "@/components/ui/field";
import { Banner } from "@/components/ui/banner";
import { ConsentNote, SimulatedNotice } from "@/components/system/page-header";
import type { ListingQuery } from "@/contract/query";
import { alertSignupAction } from "./actions";
import { fieldError, IDLE, summariseQuery, type FormState } from "./logic";

export function AlertSignup({ query }: { query?: Partial<ListingQuery> }) {
  const [state, action, pending] = useActionState<FormState, FormData>(alertSignupAction, IDLE);
  const q = query ?? {};
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4" aria-labelledby="alert-signup-h">
      <h3 id="alert-signup-h" className="text-base font-semibold">Get email alerts</h3>
      <p className="text-sm">You will be alerted about: <strong>{summariseQuery(q)}</strong>.</p>
      <input type="hidden" name="query" value={JSON.stringify(q)} />
      <Field id="alert-email" label="Email" error={fieldError(state, "email")}>
        <Input id="alert-email" name="email" type="email" required maxLength={200} autoComplete="email" />
      </Field>
      <Field id="alert-frequency" label="How often" error={fieldError(state, "frequency")}>
        <Select id="alert-frequency" name="frequency" defaultValue="weekly"><option value="daily">Daily</option><option value="weekly">Weekly</option></Select>
      </Field>
      <Field id="alert-tz" label="Timezone" hint="An IANA name such as America/New_York." error={fieldError(state, "timezone")}>
        <Input id="alert-tz" name="timezone" defaultValue="UTC" maxLength={64} />
      </Field>
      <div className="space-y-1">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="consent" required className="mt-1 size-4" />
          <span>I agree to receive these alert emails and to the privacy policy. I can unsubscribe at any time.</span>
        </label>
        {fieldError(state, "consent") ? <p role="alert" className="text-xs text-bad">Please tick the box to agree before signing up.</p> : null}
      </div>
      <Honeypot />
      <ConsentNote />
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Signing up…" : "Sign up for alerts"}</Button>
      {state.status === "ok" ? <Banner tone="ok">{state.message}</Banner> : null}
      {state.status === "error" ? <Banner tone="bad">{state.message}</Banner> : null}
      <SimulatedNotice simulated={state.simulated} />
    </form>
  );
}
