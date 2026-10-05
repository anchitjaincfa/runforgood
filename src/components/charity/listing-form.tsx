"use client";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Banner } from "@/components/ui/banner";
import { LiveRegion } from "@/components/system/live-region";
import { APPLICATION_LABEL, INVENTORY_LABEL, KIND_LABEL, SHORTFALL_LABEL } from "@/components/listings/logic";
import { createListingAction, deleteListingAction, updateListingAction } from "@/app/dashboard/charity/actions";
import type { ApiResult } from "@/contract/result";
import { LISTING_ENUMS, mapFieldErrors, type EventOption, type FieldErrors, type FormValues } from "./logic";
import { ResultNote } from "./result-note";

type Props = { mode: "create"; initial: FormValues; events: EventOption[] } | { mode: "update"; listingId: string; initial: FormValues; canDelete: boolean };

export function ListingForm(props: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<ApiResult<unknown>>();
  const [fe, setFe] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState<ApiResult<unknown>>();
  const [pending, start] = useTransition();
  const v = props.initial;
  const err = (n: string) => fe[n]?.[0];

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const values: FormValues = {};
    fd.forEach((val, k) => { if (typeof val === "string") values[k] = val; });
    start(async () => {
      setResult(undefined);
      try {
        const r = props.mode === "create" ? await createListingAction(values) : await updateListingAction(props.listingId, values);
        setResult(r);
        setFe(r.ok ? {} : mapFieldErrors(r.error.fieldErrors));
      } catch {
        setResult({ ok: false, error: { code: "INTERNAL", message: "Could not save. Please try again.", requestId: "client", retryable: true } });
      }
    });
  }
  function remove() {
    if (props.mode !== "update") return;
    start(async () => {
      try { setDeleted(await deleteListingAction(props.listingId)); } catch { setDeleted({ ok: false, error: { code: "INTERNAL", message: "Could not delete.", requestId: "client", retryable: true } }); }
    });
  }
  const summary = result && !result.ok ? "Some fields need attention. Check the highlighted fields below." : "";

  return (
    <div className="space-y-4">
      <form ref={formRef} onSubmit={submit} className="space-y-6" noValidate aria-label={props.mode === "create" ? "New listing" : "Edit listing"}>
        {props.mode === "create" ? (
          <Field id="eventId" label="Race event" hint="The race, year and distance this place is for." error={err("eventId")}>
            <Select id="eventId" name="eventId" required defaultValue="" aria-invalid={!!err("eventId") || undefined}>
              <option value="" disabled>Choose an event…</option>
              {props.events.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </Select>
          </Field>
        ) : null}

        <fieldset className="space-y-4">
          <legend className="text-base font-semibold">Type and status</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="listingKind" label="How people get this place" error={err("listingKind")}>
              <Select id="listingKind" name="listingKind" defaultValue={v.listingKind ?? "application_required"}>{LISTING_ENUMS.kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select>
            </Field>
            <Field id="applicationStatus" label="Application status" error={err("applicationStatus")}>
              <Select id="applicationStatus" name="applicationStatus" defaultValue={v.applicationStatus ?? "accepting"}>{LISTING_ENUMS.statuses.map((k) => <option key={k} value={k}>{APPLICATION_LABEL[k]}</option>)}</Select>
            </Field>
            <Field id="inventoryLevel" label="How many places are left" error={err("inventoryLevel")}>
              <Select id="inventoryLevel" name="inventoryLevel" defaultValue={v.inventoryLevel ?? "unknown"}>{LISTING_ENUMS.inventory.map((k) => <option key={k} value={k}>{INVENTORY_LABEL[k]}</option>)}</Select>
            </Field>
            <Field id="deadlineAt" label="Application deadline (UTC)" hint="Date and time in UTC. Leave blank if there is no published deadline." error={err("deadlineAt")}>
              <Input id="deadlineAt" name="deadlineAt" type="datetime-local" defaultValue={v.deadlineAt ?? ""} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-base font-semibold">Money</legend>
          <p className="text-sm text-muted">Enter amounts in whole currency units, for example 2500 or 2500.50. We store them as minor units (cents or pence) automatically.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="currency" label="Currency" error={err("currency")}>
              <Select id="currency" name="currency" defaultValue={v.currency ?? "USD"}>{LISTING_ENUMS.currencies.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
            </Field>
            <Field id="minimum" label="Fundraising minimum" error={err("minimum")}>
              <Input id="minimum" name="minimum" inputMode="decimal" defaultValue={v.minimum ?? ""} aria-invalid={!!err("minimum") || undefined} />
            </Field>
            <Field id="registrationFee" label="Registration fee (if any)" error={err("registrationFee")}>
              <Input id="registrationFee" name="registrationFee" inputMode="decimal" defaultValue={v.registrationFee ?? ""} aria-invalid={!!err("registrationFee") || undefined} />
            </Field>
            <Field id="liability" label="Is the minimum a personal liability?" hint="Whether a runner pays the shortfall themselves." error={err("liability")}>
              <Select id="liability" name="liability" defaultValue={v.liability ?? ""}><option value="">Not stated</option><option value="yes">Yes — runner covers a shortfall</option><option value="no">No</option></Select>
            </Field>
            <Field id="shortfallPolicy" label="Shortfall policy" error={err("shortfallPolicy")}>
              <Select id="shortfallPolicy" name="shortfallPolicy" defaultValue={v.shortfallPolicy ?? "unknown"}>{LISTING_ENUMS.shortfall.map((k) => <option key={k} value={k}>{SHORTFALL_LABEL[k]}</option>)}</Select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-base font-semibold">Details runners see</legend>
          <Field id="applyUrl" label="Apply URL" hint="Your own page where runners apply. https only." error={err("applyUrl")}>
            <Input id="applyUrl" name="applyUrl" type="url" defaultValue={v.applyUrl ?? ""} aria-invalid={!!err("applyUrl") || undefined} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="perks" label="Perks" hint="One per line (up to 12)." error={err("perks")}><Textarea id="perks" name="perks" defaultValue={v.perks ?? ""} /></Field>
            <Field id="commitments" label="Commitments" hint="One per line (up to 12)." error={err("commitments")}><Textarea id="commitments" name="commitments" defaultValue={v.commitments ?? ""} /></Field>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="inline-flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="coaching" defaultChecked={v.coaching === "on"} /> Coaching included</label>
            <label className="inline-flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="experienceRequired" defaultChecked={v.experienceRequired === "on"} /> Previous running experience required</label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="refund" label="Refund policy" error={err("refund")}><Textarea id="refund" name="refund" defaultValue={v.refund ?? ""} /></Field>
            <Field id="transfer" label="Transfer policy" error={err("transfer")}><Textarea id="transfer" name="transfer" defaultValue={v.transfer ?? ""} /></Field>
            <Field id="deferral" label="Deferral policy" error={err("deferral")}><Textarea id="deferral" name="deferral" defaultValue={v.deferral ?? ""} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="minimumAge" label="Minimum age" error={err("minimumAge")}><Input id="minimumAge" name="minimumAge" inputMode="numeric" defaultValue={v.minimumAge ?? ""} /></Field>
            <Field id="residency" label="Residency" hint="Comma separated." error={err("residency")}><Input id="residency" name="residency" defaultValue={v.residency ?? ""} /></Field>
            <Field id="trainingGeography" label="Training geography" hint="Comma separated." error={err("trainingGeography")}><Input id="trainingGeography" name="trainingGeography" defaultValue={v.trainingGeography ?? ""} /></Field>
          </div>
        </fieldset>

        <div className="space-y-3">
          {summary ? <Banner tone="bad">{summary}</Banner> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? "Saving…" : props.mode === "create" ? "Create listing" : "Save changes"}</Button>
          </div>
          <ResultNote result={result?.ok ? result : undefined} okText={props.mode === "create" ? "Listing saved as a draft-style record. It is shown to runners once reviewed." : "Changes saved. Remember: saving edits does not mark the listing confirmed."} />
          <LiveRegion message={result ? (result.ok ? "Saved." : "Could not save. Fix the highlighted fields.") : ""} />
        </div>
      </form>

      {props.mode === "update" ? (
        <section aria-label="Delete listing" className="space-y-2 rounded-xl border border-border p-4">
          <h2 className="text-base font-semibold">Delete listing</h2>
          {!props.canDelete ? <p className="text-sm text-muted">Only a charity owner can delete a listing. Ask an owner, or pause or close it instead.</p> : deleted?.ok ? (
            <ResultNote result={deleted} okText="Listing deleted." />
          ) : confirmDelete ? (
            <div className="space-y-2">
              <Banner tone="warn">This removes the listing from the board and cannot be undone. Are you sure?</Banner>
              <div className="flex gap-2">
                <Button type="button" variant="danger" disabled={pending} onClick={remove}>Yes, delete this listing</Button>
                <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </div>
              {deleted && !deleted.ok ? <Banner tone="bad">{deleted.error.message}</Banner> : null}
            </div>
          ) : (
            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(true)}>Delete this listing…</Button>
          )}
        </section>
      ) : null}
    </div>
  );
}
