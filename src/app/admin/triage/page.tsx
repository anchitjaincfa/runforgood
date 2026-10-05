import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/system";
import { OpError, RowTh } from "@/components/admin";
import { listingSlugById } from "@/components/admin/lookup";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Intake triage" };

export default async function AdminTriagePage() {
  const res = await call("adminListTriage", {});
  return (
    <>
      <PageHeader title="Intake triage" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Triage" }]} subtitle="Exceptions the checks could not settle on their own." />
      <div className="space-y-4 px-4 pb-10">
        {!res.ok ? <OpError error={res.error} /> : res.data.length === 0 ? <EmptyState title="Nothing to triage" body="No exceptions right now." /> : (
          <Table caption="Triage exception queue">
            <thead><tr><Th className="sticky left-0">Kind</Th><Th>Detail</Th><Th>Entity</Th></tr></thead>
            <tbody>
              {res.data.map((t) => {
                const slug = listingSlugById(t.listingId);
                return (
                  <tr key={t.id}>
                    <RowTh><Badge tone="warn">{t.kind.replace(/_/g, " ")}</Badge></RowTh>
                    <Td>{t.detail}</Td>
                    <Td>{slug ? <Link href={ROUTES.spot(slug)} className="underline">{slug}</Link> : t.listingId ? <span>{t.listingId}</span> : <Link href={ROUTES.admin.sources()} className="underline">Sources</Link>}</Td>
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
