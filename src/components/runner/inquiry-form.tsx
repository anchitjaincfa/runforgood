"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Honeypot, Input, Textarea } from "@/components/ui/field";
import { Banner } from "@/components/ui/banner";
import { ConsentNote, SimulatedNotice } from "@/components/system/page-header";
import { inquiryAction } from "./actions";
import { fieldError, IDLE, INQUIRY_MAX, remaining, type FormState } from "./logic";

export function InquiryForm({ listingId, listingSlug }: { listingId: string; listingSlug: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(inquiryAction, IDLE);
  const [text, setText] = useState("");
  const p = `inq-${listingSlug}`;
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4" aria-labelledby={`${p}-h`}>
      <h3 id={`${p}-h`} className="text-base font-semibold">Ask the charity a question</h3>
      <p className="text-xs text-muted">Your message goes to the charity only if you agree below. We do not take applications.</p>
      <input type="hidden" name="listingId" value={listingId} />
      <Field id={`${p}-name`} label="Your name" error={fieldError(state, "runnerName")}>
        <Input id={`${p}-name`} name="runnerName" required maxLength={80} autoComplete="name" />
      </Field>
      <Field id={`${p}-email`} label="Your email" hint="So the charity can reply." error={fieldError(state, "runnerEmail")}>
        <Input id={`${p}-email`} name="runnerEmail" type="email" required maxLength={200} autoComplete="email" />
      </Field>
      <Field id={`${p}-msg`} label="Message" error={fieldError(state, "message")}>
        <Textarea id={`${p}-msg`} name="message" required maxLength={INQUIRY_MAX} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={`${p}-count`} />
        <p id={`${p}-count`} className="text-xs text-muted" aria-live="polite">{remaining(text)} of {INQUIRY_MAX} characters left</p>
      </Field>
      <div className="space-y-1">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="consentShare" required className="mt-1 size-4" />
          <span>I agree to share my name, email and message with this charity so it can reply to me.</span>
        </label>
        {fieldError(state, "consentShare") ? <p role="alert" className="text-xs text-bad">Please tick the box to agree to share your details with the charity.</p> : null}
      </div>
      <Honeypot />
      <ConsentNote />
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Sending…" : "Send message"}</Button>
      {state.status === "ok" ? <Banner tone="ok">{state.message}</Banner> : null}
      {state.status === "error" ? <Banner tone="bad">{state.message}</Banner> : null}
      <SimulatedNotice simulated={state.simulated} />
    </form>
  );
}
