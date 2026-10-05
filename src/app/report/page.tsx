import type { Metadata } from "next";
import { EmptyState, FormShell, PageHeader } from "@/components/system";
import { ResultError } from "@/components/runner";
import { call } from "@/lib/repos";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report a problem", description: "Tell us about a wrong minimum, a stale deadline or a listing that does not look right." };

export default async function ReportPage(props: PageProps<"/report">) {
  const sp = await props.searchParams;
  const raw = sp.listing;
  const slug = typeof raw === "string" && /^[a-z0-9-]{1,120}$/.test(raw) ? raw : undefined;
  let body;
  if (slug) {
    const d = await call("getListing", { slug });
    if (!d.ok) {
      body = d.error.code === "NOT_FOUND" ? <EmptyState title="We could not find that listing" body="It may have been removed already. You can report another listing from the board." /> : <ResultError error={d.error} />;
    } else {
      body = (
        <>
          <p className="mb-4 text-sm">Reporting: <strong>{d.data.race.name} {d.data.race.year}</strong> with {d.data.charity.name}</p>
          <ReportForm listingId={d.data.id} options={[]} />
        </>
      );
    }
  } else {
    const l = await call("searchListings", { limit: 50 });
    body = l.ok ? <ReportForm options={l.data.items.map((i) => ({ id: i.id, label: `${i.race.name} ${i.race.year} · ${i.charity.name}` }))} /> : <ResultError error={l.error} />;
  }
  return (
    <>
      <PageHeader title="Report a problem" subtitle="Spotted something wrong? Reports go to our moderators, who check them against the official sources." breadcrumbs={[{ label: "Home", href: "/" }, { label: "Report a problem" }]} />
      <FormShell title="What did you find?" description="Do not include passwords or payment details.">{body}</FormShell>
    </>
  );
}
