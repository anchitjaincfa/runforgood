"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Honeypot, Input, Textarea } from "@/components/ui/field";
import { ConsentNote, SimulatedNotice } from "@/components/system/page-header";
import { claimCharityAction } from "@/app/charity/actions";
import { ROUTES } from "@/contract/routes";
import type { ApiResult } from "@/contract/result";
import { EIN_HINT, VERIFICATION_LABEL, VERIFICATION_TIERS, type FormValues } from "./logic";

export function VerificationTiers({ current }: { current?: string }) {
  return (
    <ol className="space-y-2" aria-label="Verification tiers">
      {VERIFICATION_TIERS.map((t, i) => (
        <li key={t.key} className="rounded-lg border border-border bg-surface p-3 text-sm">
          <p className="font-medium">Step {i + 1}: {t.title}{current === t.key ? " (you are here)" : ""}</p>
          <p className="text-muted">{t.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function ClaimForm() {
  const [result, setResult] = useState<ApiResult<unknown>>();
  const [pending, start] = useTransition();
  const fe = result && !result.ok ? result.error.fieldErrors ?? {} : {};
  if (result?.ok) {
    const d = result.data as { charityId: string; verification: string };
    return (
      <div className="space-y-4" role="status">
        <Banner tone="ok">Thanks — your claim for this charity is recorded as <strong>{VERIFICATION_LABEL[d.verification] ?? d.verification}</strong>.</Banner>
        <SimulatedNotice simulated={result.meta?.simulated} />
        <VerificationTiers current={d.verification} />
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Next steps</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Check the inbox of the contact email you gave for a confirmation message (in the demo no email is sent).</li>
            <li>A reviewer compares your email domain with your website to reach step 2, then checks public sources for step 3.</li>
            <li>Meanwhile, explore the workspace with a demo role: <Link href={ROUTES.signIn()} className="underline">sign in as a charity owner</Link>.</li>
          </ol>
          <ButtonLink href={ROUTES.dash.listings()} variant="secondary">Go to the charity workspace</ButtonLink>
        </section>
      </div>
    );
  }
  return (
    <form
      className="space-y-4"
      aria-label="Claim your charity"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const values: FormValues = {};
        fd.forEach((v, k) => { if (typeof v === "string") values[k] = v; });
        const hp = values.hp; delete values.hp;
        start(async () => {
          try { setResult(await claimCharityAction(values, hp)); } catch { setResult({ ok: false, error: { code: "INTERNAL", message: "Could not submit your claim.", requestId: "client", retryable: true } }); }
        });
      }}
    >
      <Field id="charityName" label="Charity name" error={fe.charityName?.[0]}><Input id="charityName" name="charityName" required minLength={2} maxLength={120} autoComplete="organization" /></Field>
      <Field id="website" label="Charity website" hint="Your official site, starting with https://" error={fe.website?.[0]}><Input id="website" name="website" type="url" required placeholder="https://" autoComplete="url" /></Field>
      <Field id="contactEmail" label="Contact email" hint="Use an address on your charity's own domain for the email-match tier." error={fe.contactEmail?.[0]}><Input id="contactEmail" name="contactEmail" type="email" required autoComplete="email" /></Field>
      <Field id="einLike" label="Registration number (optional)" hint={EIN_HINT} error={fe.einLike?.[0] ? "Use the format 12-3456789 (two digits, a dash, seven digits)." : undefined}><Input id="einLike" name="einLike" inputMode="numeric" placeholder="12-3456789" /></Field>
      <Field id="mission" label="Mission (optional)" error={fe.mission?.[0]}><Textarea id="mission" name="mission" maxLength={600} /></Field>
      <Honeypot />
      {result && !result.ok ? <Banner tone="bad">{result.error.message || "Please check the form."}</Banner> : null}
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Submitting…" : "Submit claim"}</Button>
      <ConsentNote />
    </form>
  );
}
