"use client";
import { useState, useTransition } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { SimulatedNotice } from "@/components/system/page-header";
import { confirmListingAction } from "@/app/charity/actions";
import { INVENTORY_LEVEL } from "@/contract/enums";
import type { ApiResult } from "@/contract/result";
import { INVENTORY_LABEL } from "@/components/listings/logic";
import { CONFIRM_ACTIONS, STATUS_LABEL } from "./logic";

export function ConfirmForm({ token }: { token: string }) {
  const [result, setResult] = useState<ApiResult<unknown>>();
  const [chosen, setChosen] = useState<string>();
  const [extra, setExtra] = useState<{ deadlineAt?: string; inventoryLevel?: string }>({});
  const [pending, start] = useTransition();
  function send(status: string) {
    setChosen(status);
    start(async () => {
      try { setResult(await confirmListingAction(token, status, extra)); } catch { setResult({ ok: false, error: { code: "INTERNAL", message: "Could not record your answer.", requestId: "client", retryable: true } }); }
    });
  }
  if (result?.ok) {
    const d = result.data as { applicationStatus: string };
    return (
      <div className="space-y-3" role="status">
        <Banner tone="ok"><strong>Thank you.</strong> Recorded as <strong>{STATUS_LABEL[d.applicationStatus] ?? d.applicationStatus}</strong>. The listing summary above now shows its updated trust state. Confirmations fade as they age, so please confirm again whenever things change.</Banner>
        <SimulatedNotice simulated={result.meta?.simulated} />
        <p className="text-sm text-muted">You can close this page, or use the buttons again if something changes.</p>
        <Button type="button" variant="secondary" onClick={() => setResult(undefined)}>Update again</Button>
      </div>
    );
  }
  const fe = result && !result.ok ? result.error.fieldErrors ?? {} : {};
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {CONFIRM_ACTIONS.map((a) => (
          <Button key={a.status} type="button" variant={a.status === "still_accepting" ? "primary" : "secondary"} className="min-h-16 flex-col text-base" disabled={pending} aria-busy={pending && chosen === a.status ? true : undefined} onClick={() => send(a.status)}>
            <span>{a.label}</span><span className="text-xs font-normal opacity-80">{a.hint}</span>
          </Button>
        ))}
      </div>
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Also update the deadline or places left (optional)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field id="cf-deadline" label="New deadline (UTC)" error={fe.deadlineAt?.[0]}><Input id="cf-deadline" type="datetime-local" onChange={(e) => setExtra((c) => ({ ...c, deadlineAt: e.target.value }))} /></Field>
          <Field id="cf-inv" label="Places left"><Select id="cf-inv" defaultValue="" onChange={(e) => setExtra((c) => ({ ...c, inventoryLevel: e.target.value }))}><option value="">No change</option>{INVENTORY_LEVEL.map((l) => <option key={l} value={l}>{INVENTORY_LABEL[l]}</option>)}</Select></Field>
        </div>
        <p className="mt-2 text-xs text-muted">These apply to whichever button you press.</p>
      </details>
      {result && !result.ok ? <Banner tone="bad">{result.error.message}</Banner> : null}
    </div>
  );
}
