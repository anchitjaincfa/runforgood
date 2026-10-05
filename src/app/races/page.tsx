import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/system";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { eventLabel } from "@/components/listings";
import { ROUTES } from "@/contract/routes";
import { formatInTz } from "@/lib/engine";
import { call } from "@/lib/repos";
import { ResultError } from "@/components/discovery/result-error";

export const metadata: Metadata = { title: "Races", description: "Races with charity spots, by edition and event, with counts of confirmed and unconfirmed spots." };

export default async function RacesPage() {
  const res = await call("listRaces", {});
  return (
    <>
      <PageHeader title="Races" subtitle="Every race series we track, with its editions and events." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Races" }]} />
      <div className="mx-auto max-w-6xl px-4 pb-10">
        {!res.ok ? <ResultError error={res.error} /> : res.data.length === 0 ? <EmptyState title="No races yet" body={<p>Races appear here once they are added.</p>} /> : (
          <ul className="grid gap-4 md:grid-cols-2">
            {res.data.map((r) => (
              <li key={r.seriesSlug}>
                <Card className="h-full space-y-3">
                  <h2 className="text-lg font-semibold">{r.name}</h2>
                  <p className="text-sm text-muted">{r.city} · {r.countryCode}</p>
                  <p className="flex flex-wrap gap-2 text-sm"><Badge tone="ok">{r.confirmedAcceptingCount} confirmed accepting</Badge><Badge tone="neutral">{r.unknownPartnerCount} partner-listed, applications unknown</Badge></p>
                  <ul className="space-y-2">
                    {r.editions.map((e) => (
                      <li key={e.year} className="text-sm">
                        <span className="font-medium">{e.year}</span> <span className="text-muted">({e.status}, {formatInTz(e.startAt, "UTC")})</span>
                        <ul className="mt-1 flex flex-wrap gap-2">
                          {e.eventSlugs.map((s) => <li key={s}><Link className="inline-flex min-h-8 items-center rounded-lg border border-border px-2 underline" href={ROUTES.race(r.seriesSlug, e.year, s)}>{eventLabel(s)}<span className="sr-only"> {r.name} {e.year}</span></Link></li>)}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
