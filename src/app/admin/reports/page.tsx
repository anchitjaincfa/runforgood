import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, LoadMoreLink, PageHeader } from "@/components/system";
import { ActionForm, FilterForm, OpError, RowTh, fmtWhen } from "@/components/admin";
import { REPORT_STATUS } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { resolveReportAction } from "../actions";

export const metadata: Metadata = { title: "Reports" };

export default async function AdminReportsPage(props: PageProps<"/admin/reports">) {
  const sp = await props.searchParams;
  const status = typeof sp.status === "string" && sp.status ? sp.status : undefined;
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const res = await call("adminListReports", { status, cursor, limit: 20 });
  return (
    <>
      <PageHeader title="Reports" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Reports" }]} subtitle="Problems reported by runners. Resolve or dismiss with a note." />
      <div className="space-y-4 px-4 pb-10">
        <FilterForm action={ROUTES.admin.reports()} name="status" label="Status" value={status} options={REPORT_STATUS} />
        {!res.ok ? <OpError error={res.error} /> : res.data.items.length === 0 ? <EmptyState title="No reports" body="Nothing in this queue." /> : (
          <>
            <Table caption="Reported listing problems">
              <thead><tr><Th className="sticky left-0">Listing</Th><Th>Reason</Th><Th>Status</Th><Th>Resolve</Th></tr></thead>
              <tbody>
                {res.data.items.map((r) => (
                  <tr key={r.id}>
                    <RowTh><Link href={ROUTES.spot(r.listingSlug)} className="underline">{r.listingSlug}</Link><p className="text-xs font-normal text-muted">{fmtWhen(r.createdAt)}</p></RowTh>
                    <Td><p>{r.reason.replace(/_/g, " ")}</p>{r.details ? <p className="text-xs text-muted">{r.details}</p> : null}</Td>
                    <Td><Badge tone={r.status === "open" ? "warn" : r.status === "resolved" ? "ok" : "neutral"}>{r.status}</Badge>{r.resolutionNote ? <p className="mt-1 text-xs text-muted">Note: {r.resolutionNote}</p> : null}</Td>
                    <Td className="min-w-64">
                      <ActionForm action={resolveReportAction} submitLabel="Save" variant="secondary">
                        <input type="hidden" name="id" value={r.id} />
                        <Field id={`rs-${r.id}`} label="Outcome">
                          <Select id={`rs-${r.id}`} name="status" defaultValue="resolved">{REPORT_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
                        </Field>
                        <Field id={`rn-${r.id}`} label="Resolution note"><Input id={`rn-${r.id}`} name="note" maxLength={500} /></Field>
                      </ActionForm>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {res.meta?.nextCursor ? <LoadMoreLink href={`${ROUTES.admin.reports()}?${new URLSearchParams({ ...(status ? { status } : {}), cursor: res.meta.nextCursor })}`} /> : null}
          </>
        )}
      </div>
    </>
  );
}
