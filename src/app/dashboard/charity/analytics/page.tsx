import type { Metadata } from "next";
import { Banner } from "@/components/ui/banner";
import { Table, Td, Th } from "@/components/ui/table";
import { SectionHeading, StatCounter } from "@/components/system";
import { call } from "@/lib/repos";
import { ErrorView } from "@/components/charity/guard";
import { barPct, funnelRows, pctText } from "@/components/charity/logic";

export const metadata: Metadata = { title: "Analytics" };

function Bars({ rows, label }: { rows: { label: string; value: number }[]; label: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2" aria-label={label}>
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-2 text-sm sm:grid-cols-[11rem_1fr_4rem]">
          <span>{r.label}</span>
          <span className="h-4 rounded bg-surface2" aria-hidden="true"><span className="block h-4 rounded bg-primary" style={{ width: `${barPct(r.value, max)}%` }} /></span>
          <span className="text-right font-medium tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function AnalyticsPage() {
  const res = await call("getCharityAnalytics", {});
  if (!res.ok) return <ErrorView error={res.error} />;
  const a = res.data;
  const funnel = funnelRows(a);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Analytics</h1>
      <Banner tone="info">Preview numbers are illustrative fixtures, not real traffic. Counts never include any runner&apos;s personal data.</Banner>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCounter label="Views" value={a.views} />
        <StatCounter label="Apply-link clicks" value={a.outboundClicks} />
        <StatCounter label="Inquiries" value={a.inquiries} />
        <StatCounter label="Click-through" value={pctText(a.conversion)} hint="Clicks divided by views" />
      </div>
      <section aria-labelledby="funnel-h" className="space-y-3">
        <SectionHeading id="funnel-h">Runner activity</SectionHeading>
        <Bars rows={funnel} label="Runner activity bar chart" />
        <details>
          <summary className="cursor-pointer text-sm underline">Show as a table</summary>
          <div className="mt-2"><Table caption="Runner activity"><thead><tr><Th>Measure</Th><Th>Count</Th></tr></thead><tbody>{funnel.map((r) => <tr key={r.label}><Td>{r.label}</Td><Td>{r.value}</Td></tr>)}<tr><Td>Listings marked filled</Td><Td>{a.filledCount}</Td></tr></tbody></Table></div>
        </details>
      </section>
      <section aria-labelledby="by-h" className="space-y-3">
        <SectionHeading id="by-h">By listing</SectionHeading>
        {a.byListing.length === 0 ? <p className="text-sm text-muted">No listings to report on yet.</p> : (
          <>
            <Bars rows={a.byListing.map((l) => ({ label: l.slug.slice(0, 28), value: l.views }))} label="Views by listing bar chart" />
            <Table caption="Views and clicks by listing"><thead><tr><Th>Listing</Th><Th>Views</Th><Th>Clicks</Th></tr></thead><tbody>{a.byListing.map((l) => <tr key={l.listingId}><Td>{l.slug}</Td><Td>{l.views}</Td><Td>{l.clicks}</Td></tr>)}</tbody></Table>
          </>
        )}
      </section>
    </div>
  );
}
