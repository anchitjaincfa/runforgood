import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader, SectionHeading, StatCounter } from "@/components/system";
import { ActionForm, CAMPAIGN_TARGET, CopyButton, OpError, RowTh, fmtWhen, outreachFunnel } from "@/components/admin";
import { OUTREACH_STATUS } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { upsertOutreachAction } from "../actions";

export const metadata: Metadata = { title: "Outreach CRM" };

export default async function AdminOutreachPage() {
  const res = await call("adminListOutreach", {});
  return (
    <>
      <PageHeader title="Outreach CRM" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Outreach" }]}
        subtitle={`Tracking the ${CAMPAIGN_TARGET}-charity outreach campaign. All charities here are fictional demo entries.`} />
      <div className="space-y-6 px-4 pb-10">
        <Banner tone="warn"><strong>Drafts only — nothing is ever sent automatically.</strong> Copy a draft and send it yourself from your own mail client. The app never emails these contacts.</Banner>
        {!res.ok ? <OpError error={res.error} /> : (
          <>
            <section aria-labelledby="funnel-h" className="space-y-3">
              <SectionHeading id="funnel-h">Funnel ({res.data.length} of {CAMPAIGN_TARGET} targets tracked)</SectionHeading>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {outreachFunnel(res.data, OUTREACH_STATUS).map((f) => <StatCounter key={f.status} label={f.status.replace(/_/g, " ")} value={f.count} />)}
              </div>
            </section>
            <section aria-labelledby="rows-h" className="space-y-3">
              <SectionHeading id="rows-h">Contacts</SectionHeading>
              {res.data.length === 0 ? <EmptyState title="No outreach rows yet" body="Add the first charity below." /> : (
                <Table caption="Outreach contacts, status and drafts">
                  <thead><tr><Th className="sticky left-0">Charity</Th><Th>Status</Th><Th>Edit</Th></tr></thead>
                  <tbody>
                    {res.data.map((o) => (
                      <tr key={o.id}>
                        <RowTh>{o.charityName}<p className="text-xs font-normal text-muted">{o.contactEmail ?? "no email yet"}</p><p className="text-xs font-normal text-muted">Updated {fmtWhen(o.updatedAt)}</p></RowTh>
                        <Td><Badge>{o.status.replace(/_/g, " ")}</Badge></Td>
                        <Td className="min-w-80">
                          <OutreachForm row={o} />
                          {o.draft ? <div className="mt-2"><CopyButton text={o.draft} /></div> : null}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </section>
            <section aria-labelledby="new-h" className="space-y-3">
              <SectionHeading id="new-h">Add a charity</SectionHeading>
              <div className="rounded-xl border border-border bg-surface p-4"><OutreachForm /></div>
            </section>
          </>
        )}
      </div>
    </>
  );
}

function OutreachForm({ row }: { row?: { id: string; charityName: string; contactEmail?: string; status: string; draft?: string; notes?: string } }) {
  const k = row?.id ?? "new";
  return (
    <ActionForm action={upsertOutreachAction} submitLabel={row ? "Save row" : "Add row"} variant="secondary">
      {row ? <input type="hidden" name="id" value={row.id} /> : null}
      <Field id={`oc-${k}`} label="Charity name"><Input id={`oc-${k}`} name="charityName" defaultValue={row?.charityName} required /></Field>
      <Field id={`oe-${k}`} label="Contact email (optional)"><Input id={`oe-${k}`} name="contactEmail" type="email" defaultValue={row?.contactEmail} /></Field>
      <Field id={`os-${k}`} label="Status"><Select id={`os-${k}`} name="status" defaultValue={row?.status ?? "not_contacted"}>{OUTREACH_STATUS.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}</Select></Field>
      <Field id={`od-${k}`} label="Draft message (not sent)" hint="Max 2000 characters. A human sends it."><Textarea id={`od-${k}`} name="draft" maxLength={2000} defaultValue={row?.draft} /></Field>
      <Field id={`on-${k}`} label="Notes"><Input id={`on-${k}`} name="notes" maxLength={1000} defaultValue={row?.notes} /></Field>
    </ActionForm>
  );
}
