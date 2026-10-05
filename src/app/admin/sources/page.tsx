import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Field, Input } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader, SectionHeading } from "@/components/system";
import { ActionForm, ForbiddenState, OpError, RowTh, fmtWhen } from "@/components/admin";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { getCtx } from "@/lib/server/ctx";
import { upsertSourceAction } from "../actions";

export const metadata: Metadata = { title: "Sources" };

export default async function AdminSourcesPage() {
  const ctx = await getCtx();
  const res = await call("adminListSources", {});
  return (
    <>
      <PageHeader title="Sources" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Sources" }]} subtitle="Domains the extraction tools may read. Change detection compares page hashes." />
      <div className="space-y-6 px-4 pb-10">
        <Banner tone="info">Demo build: no pages are fetched. Hashes and check times are illustrative fixtures.</Banner>
        {!res.ok ? <OpError error={res.error} /> : res.data.length === 0 ? <EmptyState title="No sources" /> : (
          <Table caption="Source allowlist with robots and change status">
            <thead><tr><Th className="sticky left-0">Domain</Th><Th>Allowlisted</Th><Th>robots.txt</Th><Th>Last checked</Th><Th>Last hash</Th><Th>Changed</Th></tr></thead>
            <tbody>
              {res.data.map((s) => (
                <tr key={s.id}>
                  <RowTh>{s.domain}</RowTh>
                  <Td><Badge tone={s.allowed ? "ok" : "bad"}>{s.allowed ? "allowed" : "blocked"}</Badge></Td>
                  <Td>{s.robotsOk === undefined ? "unknown" : s.robotsOk ? "permits" : "disallows"}</Td>
                  <Td>{fmtWhen(s.lastCheckedAt)}</Td><Td><code className="text-xs">{s.lastHash ?? "-"}</code></Td>
                  <Td>{s.changed === undefined ? "-" : s.changed ? <Badge tone="warn">changed</Badge> : "unchanged"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <section aria-labelledby="src-h" className="space-y-3">
          <SectionHeading id="src-h">Add or change a source</SectionHeading>
          {ctx.role !== "admin" ? <ForbiddenState what="Editing the source allowlist is admin-only." /> : (
            <div className="rounded-xl border border-border bg-surface p-4">
              <ActionForm action={upsertSourceAction} submitLabel="Save source">
                <Field id="src-domain" label="Domain" hint="For example example.org"><Input id="src-domain" name="domain" required minLength={3} maxLength={120} /></Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allowed" defaultChecked /> Allowlisted</label>
              </ActionForm>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
