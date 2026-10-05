import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader, SectionHeading } from "@/components/system";
import { ActionForm, COMMON_TIMEZONES, ForbiddenState, OpError, RowTh, fmtWhen } from "@/components/admin";
import { CURRENCY, RACE_EVENT_KIND } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { getCtx } from "@/lib/server/ctx";
import { EVENT_ROWS } from "@/components/admin/mappers";
import { decideClaimAction, upsertRaceAction } from "../actions";

export const metadata: Metadata = { title: "Races and organizer claims" };

export default async function AdminRacesPage() {
  const ctx = await getCtx();
  const isAdmin = ctx.role === "admin";
  const [races, claims] = await Promise.all([call("adminListRaces", {}), call("adminListOrganizerClaims", {})]);
  return (
    <>
      <PageHeader title="Races and organizer claims" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Races" }]}
        subtitle="Race series, editions and events. Times are entered in UTC; the edition timezone controls how they are displayed." />
      <div className="space-y-8 px-4 pb-10">
        <section aria-labelledby="races-h" className="space-y-3">
          <SectionHeading id="races-h">Race series</SectionHeading>
          {!races.ok ? <OpError error={races.error} /> : races.data.length === 0 ? <EmptyState title="No races yet" /> : (
            <Table caption="Race series and their editions">
              <thead><tr><Th className="sticky left-0">Series</Th><Th>Editions</Th><Th>Confirmed accepting</Th><Th>Unknown partner</Th></tr></thead>
              <tbody>
                {races.data.map((r) => (
                  <tr key={r.seriesSlug}>
                    <RowTh>{r.name}<p className="text-xs font-normal text-muted">{r.city}, {r.countryCode}</p></RowTh>
                    <Td><ul className="space-y-0.5 text-xs">{r.editions.map((e) => <li key={e.year}>{e.year} ({e.status}) starts {fmtWhen(e.startAt)}; events: {e.eventSlugs.join(", ")}</li>)}</ul></Td>
                    <Td className="tabular-nums">{r.confirmedAcceptingCount}</Td><Td className="tabular-nums">{r.unknownPartnerCount}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>

        <section aria-labelledby="upsert-h" className="space-y-3">
          <SectionHeading id="upsert-h">Add or update a race</SectionHeading>
          {!isAdmin ? <ForbiddenState what="Editing races is admin-only." /> : (
            <div className="rounded-xl border border-border bg-surface p-4">
              <ActionForm action={upsertRaceAction} submitLabel="Save race">
                <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-1 text-sm font-semibold">Series</legend>
                  <Field id="series_slug" label="Slug" hint="lowercase letters, digits, hyphens"><Input id="series_slug" name="series_slug" required /></Field>
                  <Field id="series_name" label="Name"><Input id="series_name" name="series_name" required /></Field>
                  <Field id="series_city" label="City"><Input id="series_city" name="series_city" required /></Field>
                  <Field id="series_country" label="Country code (2 letters)"><Input id="series_country" name="series_country" maxLength={2} required /></Field>
                  <Field id="series_url" label="Official URL (optional)"><Input id="series_url" name="series_url" type="url" /></Field>
                </fieldset>
                <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-1 text-sm font-semibold">Edition</legend>
                  <Field id="year" label="Year"><Input id="year" name="year" type="number" min={2000} max={2100} required /></Field>
                  <Field id="timezone" label="Timezone"><Select id="timezone" name="timezone" defaultValue="UTC">{COMMON_TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}</Select></Field>
                  <Field id="startAt" label="Race start (UTC)"><Input id="startAt" name="startAt" type="datetime-local" required /></Field>
                  <Field id="lotteryOpensAt" label="Lottery opens (UTC, optional)"><Input id="lotteryOpensAt" name="lotteryOpensAt" type="datetime-local" /></Field>
                  <Field id="lotteryClosesAt" label="Lottery closes (UTC, optional)"><Input id="lotteryClosesAt" name="lotteryClosesAt" type="datetime-local" /></Field>
                  <Field id="lotteryResultsAt" label="Lottery results (UTC, optional)"><Input id="lotteryResultsAt" name="lotteryResultsAt" type="datetime-local" /></Field>
                </fieldset>
                <fieldset className="space-y-2"><legend className="mb-1 text-sm font-semibold">Events (at least one; leave unused rows blank)</legend>
                  {Array.from({ length: EVENT_ROWS }, (_, i) => (
                    <div key={i} className="grid gap-3 sm:grid-cols-4">
                      <Field id={`ev_slug_${i}`} label={`Event ${i + 1} slug`}><Input id={`ev_slug_${i}`} name={`ev_slug_${i}`} /></Field>
                      <Field id={`ev_kind_${i}`} label="Kind"><Select id={`ev_kind_${i}`} name={`ev_kind_${i}`} defaultValue="marathon">{RACE_EVENT_KIND.map((k) => <option key={k} value={k}>{k}</option>)}</Select></Field>
                      <Field id={`ev_dist_${i}`} label="Distance (metres)"><Input id={`ev_dist_${i}`} name={`ev_dist_${i}`} type="number" min={1} /></Field>
                      <Field id={`ev_currency_${i}`} label="Currency"><Select id={`ev_currency_${i}`} name={`ev_currency_${i}`} defaultValue="USD">{CURRENCY.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
                    </div>
                  ))}
                </fieldset>
              </ActionForm>
            </div>
          )}
        </section>

        <section aria-labelledby="claims-h" className="space-y-3">
          <SectionHeading id="claims-h">Organizer claims</SectionHeading>
          {!claims.ok ? <OpError error={claims.error} /> : claims.data.length === 0 ? <EmptyState title="No organizer claims" /> : (
            <Table caption="Race organizer claims awaiting a decision">
              <thead><tr><Th className="sticky left-0">Series</Th><Th>Contact</Th><Th>Status</Th><Th>Decision</Th></tr></thead>
              <tbody>
                {claims.data.map((c) => (
                  <tr key={c.id}>
                    <RowTh>{c.seriesSlug}<p className="text-xs font-normal text-muted">{fmtWhen(c.createdAt)}</p></RowTh>
                    <Td>{c.contactEmail}</Td>
                    <Td><Badge tone={c.status === "approved" ? "ok" : c.status === "rejected" ? "bad" : "warn"}>{c.status}</Badge></Td>
                    <Td className="min-w-48">
                      {isAdmin ? (
                        <ActionForm action={decideClaimAction} submitLabel="Decide" variant="secondary">
                          <input type="hidden" name="id" value={c.id} />
                          <Field id={`cs-${c.id}`} label="Decision"><Select id={`cs-${c.id}`} name="status" defaultValue="approved"><option value="approved">approve</option><option value="rejected">reject</option></Select></Field>
                        </ActionForm>
                      ) : <p className="text-xs text-muted">Forbidden for moderators: admin-only decision.</p>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      </div>
    </>
  );
}
