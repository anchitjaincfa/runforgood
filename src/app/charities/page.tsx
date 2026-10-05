import type { Metadata } from "next";
import Link from "next/link";
import { CAUSE_LABEL, SIZE_LABEL } from "@/components/listings";
import { EmptyState, LoadMoreLink, PageHeader } from "@/components/system";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";
import { ResultError } from "@/components/discovery/result-error";
import { VerificationChips } from "@/components/discovery/verification-chips";

export const metadata: Metadata = { title: "Charities", description: "Charities offering marathon spots, with identity and official-partner verification shown separately." };

export default async function CharitiesPage(props: PageProps<"/charities">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const res = await call("listCharities", { ...(q ? { q } : {}), ...(cursor ? { cursor } : {}) });
  const nextHref = res.ok && res.data.nextCursor ? `${ROUTES.charities()}?${new URLSearchParams({ ...(q ? { q } : {}), cursor: res.data.nextCursor }).toString()}` : undefined;
  return (
    <>
      <PageHeader title="Charities" subtitle="Identity verification and official-partner verification are separate facts. All charities in this demo are fictional." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Charities" }]} />
      <div className="mx-auto max-w-6xl space-y-4 px-4 pb-10">
        <form method="get" action={ROUTES.charities()} role="search" className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="charity-q" className="text-sm font-medium">Search charities</label>
            <input id="charity-q" name="q" type="search" defaultValue={q} maxLength={80} className="min-h-10 w-64 rounded-lg border border-border bg-background px-3 text-sm" />
          </div>
          <Button type="submit">Search</Button>
          {q ? <Link href={ROUTES.charities()} className="inline-flex min-h-10 items-center text-sm underline">Clear search</Link> : null}
        </form>
        {!res.ok ? <ResultError error={res.error} /> : res.data.items.length === 0 ? (
          <EmptyState title="No charities found" body={<p>{q ? `Nothing matches "${q}".` : "No charities are listed yet."}</p>} />
        ) : (
          <>
            <p className="text-sm text-muted">{res.data.totalEstimate ?? res.data.items.length} charities</p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {res.data.items.map((c) => (
                <li key={c.slug}>
                  <Card className="h-full space-y-2">
                    <h2 className="text-base font-semibold"><Link className="hover:underline" href={ROUTES.charity(c.slug)}>{c.name}</Link></h2>
                    <p className="text-xs text-muted">{SIZE_LABEL[c.size]}{c.isDemo ? " · Demo charity" : ""}</p>
                    <p className="flex flex-wrap gap-1">{c.causes.map((x) => <Badge key={x}>{CAUSE_LABEL[x]}</Badge>)}</p>
                    <VerificationChips identityVerified={c.identityVerified} officialPartnerVerified={c.officialPartnerVerified} />
                    <p className="text-sm">{c.openListingCount} open {c.openListingCount === 1 ? "listing" : "listings"}</p>
                  </Card>
                </li>
              ))}
            </ul>
            {nextHref ? <LoadMoreLink href={nextHref} /> : null}
          </>
        )}
      </div>
    </>
  );
}
