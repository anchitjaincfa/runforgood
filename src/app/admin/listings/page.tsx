import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, LoadMoreLink, PageHeader } from "@/components/system";
import { ActionForm, FilterForm, MODERATION_LABEL, OpError, RowTh, availableActions } from "@/components/admin";
import { APPLICATION_STATUS } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { moderateListingAction } from "../actions";

export const metadata: Metadata = { title: "Listing moderation" };

export default async function AdminListingsPage(props: PageProps<"/admin/listings">) {
  const sp = await props.searchParams;
  const status = typeof sp.status === "string" && sp.status ? sp.status : undefined;
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const res = await call("adminListListings", { status, cursor, limit: 20 });
  return (
    <>
      <PageHeader title="Listing moderation" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Listings" }]}
        subtitle="Each row shows why the public badge says what it says (decision trace) and lets you hide, dispute or soft-delete with a note." />
      <div className="space-y-4 px-4 pb-10">
        <FilterForm action={ROUTES.admin.listings()} name="status" label="Application status" value={status} options={APPLICATION_STATUS} />
        {!res.ok ? <OpError error={res.error} /> : res.data.items.length === 0 ? <EmptyState title="No listings match" body="Try clearing the status filter." /> : (
          <>
            <Table caption="Listings with moderation flags, decision trace and actions">
              <thead><tr><Th className="sticky left-0">Spot</Th><Th>Status and badge</Th><Th>Flags</Th><Th>Decision trace</Th><Th>Moderate</Th></tr></thead>
              <tbody>
                {res.data.items.map((l) => (
                  <tr key={l.id}>
                    <RowTh><Link href={ROUTES.spot(l.slug)} className="underline">{l.charity.name}</Link>
                      <p className="text-xs font-normal text-muted">{l.race.name} {l.race.year}, {l.race.eventKind}</p>
                      {l.isDemo ? <Badge>Demo</Badge> : null}</RowTh>
                    <Td><p>{l.applicationStatus.replace(/_/g, " ")}</p><p className="text-xs text-muted">Badge: {l.trust.label}</p></Td>
                    <Td>
                      <ul className="space-y-1 text-xs">
                        <li>Hidden: {l.hidden ? <strong>yes</strong> : "no"}</li>
                        <li>Disputed: {l.disputed ? <strong>yes</strong> : "no"}</li>
                        <li>Soft-deleted: {l.softDeleted ? <strong>yes</strong> : "no"}</li>
                        <li>Reports: {l.reportCount}</li>
                      </ul>
                    </Td>
                    <Td className="min-w-64">
                      <details><summary className="min-h-6 cursor-pointer text-xs underline">Why this badge ({l.decisionTrace.length} steps)</summary>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-xs">{l.decisionTrace.map((t, i) => <li key={i}>{t}</li>)}</ol></details>
                    </Td>
                    <Td className="min-w-64">
                      <ActionForm action={moderateListingAction} submitLabel="Apply" variant="secondary">
                        <input type="hidden" name="id" value={l.id} />
                        <Field id={`ma-${l.id}`} label="Action">
                          <Select id={`ma-${l.id}`} name="action">{availableActions(l).map((a) => <option key={a} value={a}>{MODERATION_LABEL[a]}</option>)}</Select>
                        </Field>
                        <Field id={`mn-${l.id}`} label="Note"><Input id={`mn-${l.id}`} name="note" maxLength={300} /></Field>
                      </ActionForm>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {res.meta?.nextCursor ? <LoadMoreLink href={`${ROUTES.admin.listings()}?${new URLSearchParams({ ...(status ? { status } : {}), cursor: res.meta.nextCursor })}`} /> : null}
          </>
        )}
      </div>
    </>
  );
}
