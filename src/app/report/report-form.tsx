"use client";
import { useActionState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field, Honeypot, Input, Select, Textarea } from "@/components/ui/field";
import { ConsentNote, SimulatedNotice } from "@/components/system/page-header";
import { REPORT_REASON } from "@/contract/enums";
import { fieldError, IDLE, REPORT_REASON_LABEL, type FormState } from "@/components/runner/logic";
import { reportAction } from "./actions";

export type ListingOption = { id: string; label: string };

export function ReportForm({ listingId, options }: { listingId?: string; options: ListingOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(reportAction, IDLE);
  if (state.status === "ok") {
    return (
      <div className="space-y-3">
        <Banner tone="ok">{state.message} {state.id ? <>Your reference is <code>{state.id}</code>.</> : null}</Banner>
        <SimulatedNotice simulated={state.simulated} />
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {listingId ? <input type="hidden" name="listingId" value={listingId} /> : (
        <Field id="rp-listing" label="Which listing?" error={fieldError(state, "listingId")}>
          <Select id="rp-listing" name="listingId" required defaultValue=""><option value="" disabled>Choose a listing</option>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select>
        </Field>
      )}
      <Field id="rp-reason" label="What is wrong?" error={fieldError(state, "reason")}>
        <Select id="rp-reason" name="reason" required defaultValue=""><option value="" disabled>Choose a reason</option>{REPORT_REASON.map((r) => <option key={r} value={r}>{REPORT_REASON_LABEL[r]}</option>)}</Select>
      </Field>
      <Field id="rp-details" label="Details (optional, up to 1000 characters)" error={fieldError(state, "details")}>
        <Textarea id="rp-details" name="details" maxLength={1000} />
      </Field>
      <Field id="rp-email" label="Your email (optional)" hint="Only if you want us to follow up." error={fieldError(state, "reporterEmail")}>
        <Input id="rp-email" name="reporterEmail" type="email" maxLength={200} autoComplete="email" />
      </Field>
      <Honeypot />
      <ConsentNote />
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Sending…" : "Send report"}</Button>
      {state.status === "error" ? <Banner tone="bad">{state.message}</Banner> : null}
    </form>
  );
}
