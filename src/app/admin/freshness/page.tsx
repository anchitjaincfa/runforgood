import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { EmptyState, PageHeader, StatCounter } from "@/components/system";
import { OpError, RowTh, fmtWhen } from "@/components/admin";
import { FRESHNESS_STATUS } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Freshness audit" };
const TONE = { fresh: "ok", aging: "info", stale: "warn", expired: "bad" } as const;

export default async function AdminFreshnessPage() {
  const res = await call("adminFreshnessAudit", {});
  return (
    <>
      <PageHeader title="Freshness audit" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Freshness" }]} subtitle="How long since each listing was last confirmed. Freshness is derived, never stored." />
      <div className="space-y-4 px-4 pb-10">
        {!res.ok ? <OpError error={res.error} /> : res.data.length === 0 ? <EmptyState title="No listings to audit" /> : (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              {FRESHNESS_STATUS.map((b) => <StatCounter key={b} label={b} value={res.data.filter((r) => r.freshness === b).length} hint="listings in bucket" />)}
            </div>
            <Table caption="Listings by days since last confirmation">
              <thead><tr><Th className="sticky left-0">Listing</Th><Th>Charity</Th><Th>Last confirmed</Th><Th>Days since</Th><Th>Bucket</Th></tr></thead>
              <tbody>
                {[...res.data].sort((a, b) => (b.daysSince ?? 9999) - (a.daysSince ?? 9999)).map((r) => (
                  <tr key={r.listingId}>
                    <RowTh><Link href={ROUTES.spot(r.slug)} className="underline">{r.slug}</Link></RowTh>
                    <Td>{r.charityName}</Td><Td>{fmtWhen(r.lastConfirmedAt)}</Td>
                    <Td className="tabular-nums">{r.daysSince ?? "never"}</Td>
                    <Td><Badge tone={TONE[r.freshness]}>{r.freshness}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </>
        )}
      </div>
    </>
  );
}
