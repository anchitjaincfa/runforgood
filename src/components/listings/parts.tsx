import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { DemoBadge, FreshnessBadge, ProvenanceBadge } from "@/components/ui/trust-badges";
import type { EvidenceView, ListingDetail, ListingSummary } from "@/contract/read-models";
import { formatInTz, formatMoney } from "@/lib/engine";
import { SectionHeading } from "@/components/system/page-header";
import { costRows, moneyLines, statusChips, SOURCE_TYPE_LABEL, signalTotal } from "./logic";

export function TrustRow({ trust, isDemo }: { trust: ListingSummary["trust"]; isDemo: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ProvenanceBadge trust={trust} />
      <FreshnessBadge trust={trust} />
      {isDemo ? <DemoBadge /> : null}
    </div>
  );
}

export function StatusChips({ listing }: { listing: Pick<ListingSummary, "applicationStatus" | "inventoryLevel" | "listingKind"> }) {
  return (
    <ul className="flex flex-wrap items-center gap-1.5" aria-label="Listing status">
      {statusChips(listing).map((c) => <li key={c.label}><Badge tone={c.tone}>{c.label}</Badge></li>)}
    </ul>
  );
}

export function DeadlineText({ deadlineAt, timezone }: { deadlineAt?: string; timezone: string }) {
  if (!deadlineAt) return <span>Deadline not published</span>;
  return <span>Deadline: <time dateTime={deadlineAt}>{formatInTz(deadlineAt, timezone, { withTime: true })}</time></span>;
}

export function MoneyRange({ money }: { money: ListingSummary["money"] }) {
  const m = moneyLines(money, formatMoney);
  return (
    <ul className="space-y-0.5 text-sm">
      <li className="font-medium">{m.minimum}</li>
      <li className="text-muted">{m.fee}</li>
      <li className="text-muted">{m.liability}</li>
    </ul>
  );
}

export function CostBreakdown({ detail }: { detail: ListingDetail }) {
  const rows = costRows(detail, formatMoney);
  return (
    <section aria-labelledby="cost-heading" className="space-y-2">
      <SectionHeading id="cost-heading">Cost breakdown</SectionHeading>
      <dl className="divide-y divide-border rounded-xl border border-border bg-surface">
        {rows.map((r) => (
          <div key={r.label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm">
            <dt className="text-muted">{r.label}</dt>
            <dd className={r.unknown ? "font-medium text-warn" : "font-medium"}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function EvidenceList({ evidence }: { evidence: EvidenceView[] }) {
  return (
    <section aria-labelledby="evidence-heading" className="space-y-2">
      <SectionHeading id="evidence-heading">Where this information comes from</SectionHeading>
      {evidence.length === 0 ? <p className="text-sm text-muted">No sources recorded for this listing yet.</p> : (
        <ul className="space-y-2">
          {evidence.map((e, i) => (
            <li key={`${e.field}-${i}`} className="rounded-lg border border-border bg-surface p-3 text-sm">
              <p className="font-medium">{e.field} <span className="font-normal text-muted">— {SOURCE_TYPE_LABEL[e.sourceType]}</span></p>
              <p className="text-muted">
                Observed <time dateTime={e.observedAt}>{formatInTz(e.observedAt, "UTC")}</time>
                {e.expiresAt ? <> · expires <time dateTime={e.expiresAt}>{formatInTz(e.expiresAt, "UTC")}</time></> : null}
                {e.assertedBy ? ` · asserted by ${e.assertedBy}` : ""}
              </p>
              {e.sourceUrl ? <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-info underline">Source (opens in a new tab)</a> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SignalsBar({ signals }: { signals: ListingDetail["communitySignals"] }) {
  const total = signalTotal(signals);
  const pctOpen = total === 0 ? 0 : Math.round((signals.looksOpen / total) * 100);
  return (
    <section aria-labelledby="signals-heading" className="space-y-2">
      <SectionHeading id="signals-heading">Community signals</SectionHeading>
      <p className="text-sm text-muted">Anonymous runner reports. Not verified; confirm with the charity.</p>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <li>{signals.contacted} contacted the charity</li>
        <li>{signals.looksOpen} say it looks open</li>
        <li>{signals.looksClosed} say it looks closed</li>
      </ul>
      {total > 0 ? (
        <div>
          <div aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-badbg"><div className="h-full bg-ok" style={{ width: `${pctOpen}%` }} /></div>
          <p className="mt-1 text-xs text-muted">{pctOpen}% of {total} open/closed reports say it looks open.</p>
        </div>
      ) : <p className="text-sm text-muted">No open/closed reports yet.</p>}
    </section>
  );
}

export function PolicyList({ policies, constraints }: { policies: ListingDetail["policies"]; constraints: ListingDetail["constraints"] }) {
  const rows: [string, ReactNode][] = [
    ["Minimum age", constraints.minimumAge === undefined ? "Unknown" : `${constraints.minimumAge}+`],
    ["Residency", constraints.residency?.length ? constraints.residency.join(", ") : "No restriction listed"],
    ["Training geography", constraints.trainingGeography?.length ? constraints.trainingGeography.join(", ") : "No restriction listed"],
    ["Refund", policies.refund ?? "Unknown"],
    ["Transfer", policies.transfer ?? "Unknown"],
    ["Deferral", policies.deferral ?? "Unknown"],
  ];
  return (
    <section aria-labelledby="policy-heading" className="space-y-2">
      <SectionHeading id="policy-heading">Policies and eligibility</SectionHeading>
      <dl className="divide-y divide-border rounded-xl border border-border bg-surface">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
        ))}
      </dl>
    </section>
  );
}
