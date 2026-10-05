"use client";
import { useActionState, useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { SimulatedNotice } from "@/components/system/page-header";
import type { AlertPrefs } from "@/contract/read-models";
import { HOURS, IDLE, fieldError, hourLabel, type FormState } from "@/components/runner/logic";
import { deleteAction, exportAction, unsubscribeAction, updatePrefsAction } from "../../actions";

function Result({ s }: { s: FormState }) {
  return (
    <>
      {s.status === "ok" ? <Banner tone="ok">{s.message}</Banner> : null}
      {s.status === "error" ? <Banner tone="bad">{s.message}</Banner> : null}
      <SimulatedNotice simulated={s.simulated} />
    </>
  );
}

export function PrefsForm({ token, prefs }: { token: string; prefs: AlertPrefs }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePrefsAction, IDLE);
  const q = prefs.quietHours;
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4" aria-labelledby="pf-h">
      <h2 id="pf-h" className="text-lg font-semibold">Preferences</h2>
      <input type="hidden" name="token" value={token} />
      <Field id="pf-freq" label="How often" error={fieldError(state, "frequency")}>
        <Select id="pf-freq" name="frequency" defaultValue={prefs.frequency}><option value="daily">Daily</option><option value="weekly">Weekly</option></Select>
      </Field>
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="text-sm font-medium">Quiet hours (no emails in this window)</legend>
        <Field id="pf-qs" label="From"><Select id="pf-qs" name="quietStart" defaultValue={q ? String(q.startHour) : "none"}><option value="none">No quiet hours</option>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</Select></Field>
        <Field id="pf-qe" label="Until"><Select id="pf-qe" name="quietEnd" defaultValue={q ? String(q.endHour) : "7"}>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</Select></Field>
      </fieldset>
      <Field id="pf-tz" label="Timezone" hint="An IANA name such as Europe/London." error={fieldError(state, "timezone")}>
        <Input id="pf-tz" name="timezone" defaultValue={prefs.timezone} maxLength={64} />
      </Field>
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Saving…" : "Save preferences"}</Button>
      <Result s={state} />
    </form>
  );
}

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(unsubscribeAction, IDLE);
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4" aria-labelledby="un-h">
      <h2 id="un-h" className="text-lg font-semibold">Unsubscribe</h2>
      <p className="text-sm text-muted">Stops all alert emails right away.</p>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Working…" : "Unsubscribe me"}</Button>
      <Result s={state} />
    </form>
  );
}

export function ExportPanel({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(exportAction, IDLE);
  const json = typeof state.data === "string" ? state.data : undefined;
  function download() {
    if (!json) return;
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "run-for-good-my-data.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4" aria-labelledby="ex-h">
      <h2 id="ex-h" className="text-lg font-semibold">Export my data</h2>
      <p className="text-sm text-muted">A JSON copy of what we hold for you: alerts, saved spots, presets and the outcomes you reported.</p>
      <input type="hidden" name="token" value={token} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Preparing…" : "Prepare my export"}</Button>
        {json ? <Button type="button" onClick={download}>Download JSON</Button> : null}
      </div>
      <Result s={state} />
      {json ? <pre tabIndex={0} aria-label="Data export preview" className="max-h-72 overflow-auto rounded-lg bg-surface2 p-3 text-xs">{json}</pre> : null}
    </form>
  );
}

export function DeletePanel({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  return (
    <form action={action} className="space-y-3 rounded-xl border border-border bg-surface p-4" aria-labelledby="del-h">
      <h2 id="del-h" className="text-lg font-semibold">Delete my data</h2>
      <p className="text-sm text-muted">Removes your alerts, saved spots, presets and reported outcomes. This cannot be undone.</p>
      <input type="hidden" name="token" value={token} />
      {state.status === "ok" ? null : !confirming ? (
        <Button type="button" variant="danger" onClick={() => setConfirming(true)}>Delete my data…</Button>
      ) : (
        <div role="group" aria-label="Confirm deletion" className="space-y-2 rounded-lg border border-border bg-badbg p-3 text-bad">
          <p className="text-sm font-medium">Are you sure? Everything above will be permanently removed.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" disabled={pending}>{pending ? "Deleting…" : "Yes, delete everything"}</Button>
            <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
        </div>
      )}
      <Result s={state} />
    </form>
  );
}
