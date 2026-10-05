import type { Metadata } from "next";
import { Field, Input, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/system";
import { ActionForm, OpError, RowTh, fmtWhen } from "@/components/admin";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { listingSlugById } from "@/components/admin/lookup";
import Link from "next/link";
import { resolveConflictAction } from "../actions";

export const metadata: Metadata = { title: "Evidence conflicts" };

export default async function AdminConflictsPage() {
  const res = await call("adminListConflicts", {});
  return (
    <>
      <PageHeader title="Evidence conflicts" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Conflicts" }]} subtitle="Sources disagree about a field. Choose the value to trust and leave a note." />
      <div className="space-y-4 px-4 pb-10">
        {!res.ok ? <OpError error={res.error} /> : res.data.length === 0 ? <EmptyState title="No conflicts" body="Resolved conflicts disappear from this queue." /> : (
          <Table caption="Evidence conflicts by listing and field">
            <thead><tr><Th className="sticky left-0">Listing and field</Th><Th>Conflicting values</Th><Th>Resolve</Th></tr></thead>
            <tbody>
              {res.data.map((c) => {
                const slug = listingSlugById(c.listingId);
                return (
                  <tr key={c.id}>
                    <RowTh>{slug ? <Link href={ROUTES.spot(slug)} className="underline">{slug}</Link> : c.listingId}<p className="text-xs font-normal text-muted">Field: {c.field}</p></RowTh>
                    <Td><ul className="space-y-0.5 text-xs">{c.values.map((v, i) => <li key={i}><strong>{v.value}</strong> from {v.sourceType.replace(/_/g, " ")}, observed {fmtWhen(v.observedAt)}</li>)}</ul></Td>
                    <Td className="min-w-64">
                      <ActionForm action={resolveConflictAction} submitLabel="Resolve" variant="secondary">
                        <input type="hidden" name="id" value={c.id} />
                        <Field id={`cv-${c.id}`} label="Value to keep"><Select id={`cv-${c.id}`} name="chosenValue">{[...new Set(c.values.map((v) => v.value))].map((v) => <option key={v} value={v}>{v}</option>)}</Select></Field>
                        <Field id={`cn-${c.id}`} label="Note"><Input id={`cn-${c.id}`} name="note" /></Field>
                      </ActionForm>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </div>
    </>
  );
}
