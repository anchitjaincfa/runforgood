import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, LoadMoreLink, PageHeader } from "@/components/system";
import { ActionForm, FilterForm, OpError, RowTh } from "@/components/admin";
import { CHARITY_VERIFICATION } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { buildDataset } from "@/fixtures";
import { call } from "@/lib/repos";
import { verifyCharityAction } from "../actions";

export const metadata: Metadata = { title: "Charity verification" };

export default async function AdminCharitiesPage(props: PageProps<"/admin/charities">) {
  const sp = await props.searchParams;
  const status = typeof sp.status === "string" && sp.status ? sp.status : undefined;
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const res = await call("adminListCharities", { status, cursor, limit: 20 });
  // AdminCharityRow carries no id (see docs/requests/w8.jsonl); map slug -> id from the fixture dataset.
  const idBySlug = new Map(buildDataset().charities.map((c) => [c.slug, c.id]));
  return (
    <>
      <PageHeader title="Charity verification" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Charities" }]}
        subtitle="Identity verification and official-partner verification are separate decisions: a charity can be a real organisation without being an official partner of a given race." />
      <div className="space-y-4 px-4 pb-10">
        <FilterForm action={ROUTES.admin.charities()} name="status" label="Verification tier" value={status} options={CHARITY_VERIFICATION} />
        {!res.ok ? <OpError error={res.error} /> : res.data.items.length === 0 ? <EmptyState title="No charities in this queue" body="Nothing matches this filter." /> : (
          <>
            <Table caption="Charities and their verification state">
              <thead><tr><Th className="sticky left-0">Charity</Th><Th>Current state</Th><Th>Decision</Th></tr></thead>
              <tbody>
                {res.data.items.map((c) => {
                  const id = idBySlug.get(c.slug);
                  return (
                    <tr key={c.slug}>
                      <RowTh><Link href={ROUTES.charity(c.slug)} className="underline">{c.name}</Link>{c.isDemo ? <> <Badge>Demo</Badge></> : null}
                        {c.ownerEmail ? <p className="text-xs font-normal text-muted">{c.ownerEmail}</p> : null}</RowTh>
                      <Td>
                        <ul className="space-y-1 text-xs">
                          <li>Identity: <strong>{c.identityVerified ? "verified" : "not verified"}</strong></li>
                          <li>Official partner: <strong>{c.officialPartnerVerified ? "verified" : "not verified"}</strong></li>
                          <li>Tier: <strong>{c.verification.replace(/_/g, " ")}</strong></li>
                          <li>Partnership: {c.partnership.replace(/_/g, " ")}</li>
                        </ul>
                      </Td>
                      <Td className="min-w-72">
                        {id ? (
                          <ActionForm action={verifyCharityAction} submitLabel="Save verification">
                            <input type="hidden" name="charityId" value={id} />
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="identityVerified" defaultChecked={c.identityVerified} /> Identity verified</label>
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="officialPartnerVerified" defaultChecked={c.officialPartnerVerified} /> Official partner verified</label>
                            <Field id={`vt-${id}`} label="Verification tier">
                              <Select id={`vt-${id}`} name="verification" defaultValue={c.verification}>{CHARITY_VERIFICATION.map((v) => <option key={v} value={v}>{v.replace(/_/g, " ")}</option>)}</Select>
                            </Field>
                            <Field id={`vn-${id}`} label="Note (optional)"><Input id={`vn-${id}`} name="note" maxLength={300} /></Field>
                          </ActionForm>
                        ) : <p className="text-xs text-muted">New claim: not yet a recorded charity in this preview, so it cannot be verified here.</p>}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            {res.meta?.nextCursor ? <LoadMoreLink href={`${ROUTES.admin.charities()}?${new URLSearchParams({ ...(status ? { status } : {}), cursor: res.meta.nextCursor })}`} /> : null}
          </>
        )}
      </div>
    </>
  );
}
