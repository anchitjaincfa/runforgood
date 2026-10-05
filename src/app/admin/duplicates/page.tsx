import type { Metadata } from "next";
import Link from "next/link";
import { Field, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/system";
import { ActionForm, OpError, RowTh } from "@/components/admin";
import { DEDUPE_DECISION } from "@/contract/enums";
import type { ListingSummary } from "@/contract/read-models";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { resolveDuplicateAction } from "../actions";

export const metadata: Metadata = { title: "Duplicates" };
const side = (l: ListingSummary) => <><Link href={ROUTES.spot(l.slug)} className="underline">{l.charity.name}</Link><p className="text-xs text-muted">{l.race.name} {l.race.year}, {l.race.eventKind}</p></>;

export default async function AdminDuplicatesPage() {
  const res = await call("adminListDuplicates", {});
  return (
    <>
      <PageHeader title="Duplicates" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Duplicates" }]} subtitle="Likely duplicate listings. Merge, keep both, or dismiss." />
      <div className="space-y-4 px-4 pb-10">
        {!res.ok ? <OpError error={res.error} /> : res.data.length === 0 ? <EmptyState title="No duplicates to review" body="Resolved pairs disappear from this queue." /> : (
          <Table caption="Possible duplicate listing pairs">
            <thead><tr><Th className="sticky left-0">Listing A</Th><Th>Listing B</Th><Th>Similarity</Th><Th>Why</Th><Th>Decision</Th></tr></thead>
            <tbody>
              {res.data.map((d) => (
                <tr key={d.id}>
                  <RowTh>{side(d.a)}</RowTh><Td>{side(d.b)}</Td>
                  <Td className="tabular-nums">{Math.round(d.similarity * 100)}%</Td>
                  <Td><ul className="list-disc pl-4 text-xs">{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul></Td>
                  <Td className="min-w-48">
                    <ActionForm action={resolveDuplicateAction} submitLabel="Resolve" variant="secondary">
                      <input type="hidden" name="id" value={d.id} />
                      <Field id={`dd-${d.id}`} label="Decision"><Select id={`dd-${d.id}`} name="decision">{DEDUPE_DECISION.map((x) => <option key={x} value={x}>{x.replace(/_/g, " ")}</option>)}</Select></Field>
                    </ActionForm>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </>
  );
}
