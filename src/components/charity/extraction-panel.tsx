"use client";
import { useState, useTransition } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/field";
import { SimulatedNotice } from "@/components/system/page-header";
import { extractFromUrlAction, reviewExtractionAction } from "@/app/dashboard/charity/actions";
import type { ApiResult } from "@/contract/result";
import type { ExtractionView } from "@/contract/read-models";
import { confidenceLabel, EXTRACT_FIELD_LABEL, explainFailedExtraction, SAMPLE_EXTRACT_URL, type EventOption } from "./logic";

export function ExtractionPanel({ events }: { events: EventOption[] }) {
  const [url, setUrl] = useState(SAMPLE_EXTRACT_URL);
  const [view, setView] = useState<ExtractionView>();
  const [sim, setSim] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [eventId, setEventId] = useState("");
  const [error, setError] = useState<string>();
  const [outcome, setOutcome] = useState<ApiResult<unknown>>();
  const [decision, setDecision] = useState<"approve" | "reject">();
  const [pending, start] = useTransition();

  function extract() {
    setError(undefined); setOutcome(undefined); setView(undefined); setDecision(undefined);
    start(async () => {
      try {
        const r = await extractFromUrlAction(url.trim());
        if (!r.ok) { setError(r.error.fieldErrors?.url?.[0] ?? r.error.message); return; }
        const v = r.data as ExtractionView;
        setView(v); setSim(!!r.meta?.simulated);
        setValues(Object.fromEntries(v.fields.map((f) => [f.field, f.value])));
      } catch { setError("Could not start the extraction. Please try again."); }
    });
  }
  function decide(d: "approve" | "reject") {
    if (!view) return;
    setDecision(d);
    start(async () => {
      try { setOutcome(await reviewExtractionAction(view.id, d, d === "approve" ? values : undefined, d === "approve" ? eventId || undefined : undefined)); } catch { setOutcome({ ok: false, error: { code: "INTERNAL", message: "Could not record your decision.", requestId: "client", retryable: true } }); }
    });
  }

  return (
    <div className="space-y-4">
      <Banner tone="warn"><strong>Extracted text is a CANDIDATE.</strong> A human must approve it. Nothing is marked verified automatically, and nothing is published until you approve.</Banner>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); extract(); }} aria-label="Extract from an official page">
        <Field id="ex-url" label="Official page URL" hint={`Preview mode: only hosts ending in .example work. Try ${SAMPLE_EXTRACT_URL}`} error={error}>
          <Input id="ex-url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <Button type="submit" disabled={pending}>{pending && !view ? "Reading…" : "Extract candidates"}</Button>
      </form>

      {view && view.status === "failed" ? <Banner tone="warn"><strong>We could not read that page.</strong> {explainFailedExtraction(view.sourceUrl || url)}</Banner> : null}
      {view && view.status !== "failed" ? (
        <section aria-labelledby="cand-h" className="space-y-4 rounded-xl border border-border bg-surface p-4">
          <h3 id="cand-h" className="text-base font-semibold">Review candidates</h3>
          <p className="text-xs text-muted">Source: <code className="break-all">{view.sourceUrl}</code> · source hash <code>{view.sourceHash}</code> · method: {view.method}</p>
          {view.fields.length === 0 ? <p className="text-sm">No candidate fields were found on that page. Enter the details by hand instead.</p> : (
            <ul className="space-y-4">
              {view.fields.map((f) => (
                <li key={f.field} className="space-y-1">
                  <Field id={`ex-${f.field}`} label={EXTRACT_FIELD_LABEL[f.field] ?? f.field}>
                    <Input id={`ex-${f.field}`} value={values[f.field] ?? ""} onChange={(e) => setValues((c) => ({ ...c, [f.field]: e.target.value }))} />
                  </Field>
                  <blockquote className="border-l-2 border-border pl-3 text-xs text-muted">&ldquo;{f.excerpt}&rdquo;</blockquote>
                  <p className="text-xs">Confidence: <Badge tone={f.confidence >= 0.7 ? "ok" : f.confidence >= 0.5 ? "warn" : "neutral"}>{confidenceLabel(f.confidence)} ({Math.round(f.confidence * 100)}%)</Badge> <span className="text-muted">— a heuristic guess, not a check.</span></p>
                </li>
              ))}
            </ul>
          )}
          <Field id="ex-event" label="Race event this belongs to" hint="Required to approve.">
            <Select id="ex-event" value={eventId} onChange={(e) => setEventId(e.target.value)}><option value="">Choose an event…</option>{events.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending || !!outcome?.ok} onClick={() => decide("approve")}>Approve as a draft listing</Button>
            <Button type="button" variant="secondary" disabled={pending || !!outcome?.ok} onClick={() => decide("reject")}>Reject</Button>
          </div>
          {outcome ? (outcome.ok ? <Banner tone="ok">{decision === "approve" ? "Approved. A draft listing was created for your review." : "Rejected. Nothing was created."}</Banner> : <Banner tone="bad">{outcome.error.message}</Banner>) : null}
          <SimulatedNotice simulated={sim || (outcome?.ok ? outcome.meta?.simulated : false)} />
        </section>
      ) : null}
    </div>
  );
}
