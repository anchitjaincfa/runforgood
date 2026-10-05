import type { Metadata } from "next";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, LoadMoreLink, PageHeader } from "@/components/system";
import { FilterForm, OpError, RowTh, fmtWhen } from "@/components/admin";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Audit log" };

export default async function AdminAuditPage(props: PageProps<"/admin/audit">) {
  const sp = await props.searchParams;
  const status = typeof sp.status === "string" && sp.status ? sp.status : undefined;
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const res = await call("adminListAudit", { status, cursor, limit: 20 });
  return (
    <>
      <PageHeader title="Audit log" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Audit log" }]} subtitle="Append-only record of staff and system actions. Admin only." />
      <div className="space-y-4 px-4 pb-10">
        {!res.ok ? <OpError error={res.error} adminOnly /> : (
          <>
            <FilterForm action={ROUTES.admin.audit()} name="status" label="Action contains" value={status} text />
            {res.data.items.length === 0 ? <EmptyState title="No entries" body="Nothing matches this filter." /> : (
              <Table caption="Audit log entries, newest first">
                <thead><tr><Th className="sticky left-0">When</Th><Th>Actor</Th><Th>Action</Th><Th>Target</Th><Th>Detail</Th></tr></thead>
                <tbody>{res.data.items.map((a) => <tr key={a.id}><RowTh>{fmtWhen(a.at)}</RowTh><Td>{a.actor}</Td><Td><code className="text-xs">{a.action}</code></Td><Td>{a.target}</Td><Td className="text-xs text-muted">{a.detail ?? "-"}</Td></tr>)}</tbody>
              </Table>
            )}
            {res.meta?.nextCursor ? <LoadMoreLink label="Load more entries" href={`${ROUTES.admin.audit()}?${new URLSearchParams({ ...(status ? { status } : {}), cursor: res.meta.nextCursor })}`} /> : null}
          </>
        )}
      </div>
    </>
  );
}
