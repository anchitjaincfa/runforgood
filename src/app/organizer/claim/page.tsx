import type { Metadata } from "next";
import { Field, Honeypot, Input, Select, Textarea } from "@/components/ui/field";
import { ConsentNote, ErrorState, FormShell, PageHeader } from "@/components/system";
import { ActionForm } from "@/components/admin";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { organizerClaimAction } from "../actions";

export const metadata: Metadata = { title: "Claim your race" };

export default async function OrganizerClaimPage() {
  const races = await call("listRaces", {});
  return (
    <>
      <PageHeader title="Claim your race" breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Race organizers" }]}
        subtitle="Race organizers can ask to manage how their event appears. An admin reviews every claim; nothing changes until it is approved." />
      {!races.ok ? <div className="mx-auto max-w-2xl px-4"><ErrorState error={races.error} /></div> : (
        <FormShell title="Organizer claim" description="Use an email address on your event's official domain where possible.">
          <ActionForm action={organizerClaimAction} submitLabel="Submit claim">
            <Honeypot />
            <Field id="seriesSlug" label="Race series">
              <Select id="seriesSlug" name="seriesSlug" required defaultValue="">
                <option value="" disabled>Choose a race</option>
                {races.data.map((r) => <option key={r.seriesSlug} value={r.seriesSlug}>{r.name} ({r.city})</option>)}
              </Select>
            </Field>
            <Field id="contactEmail" label="Contact email"><Input id="contactEmail" name="contactEmail" type="email" required autoComplete="email" /></Field>
            <Field id="role" label="Your role" hint="For example Race director"><Input id="role" name="role" required maxLength={80} /></Field>
            <Field id="note" label="Note (optional)"><Textarea id="note" name="note" maxLength={500} /></Field>
            <ConsentNote />
          </ActionForm>
        </FormShell>
      )}
    </>
  );
}
