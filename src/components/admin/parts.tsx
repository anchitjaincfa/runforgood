import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { StatCounter, Unauthorized, ErrorState } from "@/components/system";
import type { ApiErr } from "@/contract/result";
import type { KpiView } from "@/contract/read-models";
import { guardrailRows } from "./logic";

export function RowTh({ children }: { children: ReactNode }) {
  return <th scope="row" className="sticky left-0 border-t border-border bg-surface px-3 py-2 text-left align-top font-medium">{children}</th>;
}

/** Maps a failed op result to the right state: sign-in, FORBIDDEN (staff but admin-only), or generic error. */
export function OpError({ error, adminOnly }: { error: ApiErr["error"]; adminOnly?: boolean }) {
  if (error.code === "UNAUTHENTICATED") return <Unauthorized role={adminOnly ? "admin" : ["moderator", "admin"]} />;
  if (error.code === "FORBIDDEN") return <ForbiddenState what={adminOnly ? "This page is admin-only." : "Your role may not view this."} />;
  return <ErrorState error={error} />;
}
export function ForbiddenState({ what, as: H = "h2" }: { what: string; as?: "h1" | "h2" }) {
  return (
    <div role="alert" className="space-y-1 rounded-xl border border-border bg-warnbg p-4 text-warn">
      <H className="text-base font-semibold">Forbidden</H>
      <p className="text-sm">{what} Ask an admin if you need this.</p>
    </div>
  );
}

/** GET filter form (works without JS). */
export function FilterForm({ action, name, label, value, options, text }: { action: string; name: string; label: string; value?: string; options?: readonly string[]; text?: boolean }) {
  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <label htmlFor={`f-${name}`} className="block text-sm font-medium">{label}</label>
        {text ? <input id={`f-${name}`} name={name} defaultValue={value ?? ""} className="min-h-10 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
          : <Select id={`f-${name}`} name={name} defaultValue={value ?? ""}><option value="">All</option>{(options ?? []).map((o) => <option key={o} value={o}>{o.replace(/_/g, " ")}</option>)}</Select>}
      </div>
      <Button type="submit" variant="secondary">Filter</Button>
      {value ? <Link href={action} className="inline-flex min-h-10 items-center text-sm underline">Clear</Link> : null}
    </form>
  );
}

export function KpiTiles({ k, full }: { k: KpiView; full?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatCounter label="Verified coverage" value={`${k.verifiedCoveragePct}%`} hint="Share of public listings with a verified source" />
      <StatCounter label="Median confirmation age" value={`${k.medianConfirmationAgeDays} days`} />
      <StatCounter label="Outbound click rate" value={`${k.outboundCtrPct}%`} />
      <StatCounter label="Report rate" value={`${k.reportRatePct}%`} />
      {full ? <>
        <StatCounter label="Alert opt-ins" value={k.alertOptInCount} />
        <StatCounter label="Unsubscribes" value={k.unsubscribeCount} />
        <StatCounter label="Charity response time" value={`${k.charityResponseHours} h`} />
        <StatCounter label="Accuracy audit" value={k.accuracyAuditPct === undefined ? "Not run" : `${k.accuracyAuditPct}%`} />
      </> : null}
    </div>
  );
}

export function GuardrailPanel({ g }: { g: KpiView["liveModeGuardrail"] }) {
  const rows = guardrailRows(g);
  return (
    <section aria-labelledby="guardrail-h" className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="guardrail-h" className="text-lg font-semibold">Live-mode guardrail</h2>
        <Badge tone={g.pass ? "ok" : "bad"}>{g.pass ? "PASS" : "FAIL"}</Badge>
      </div>
      <Banner tone="info">Live mode stays OFF by default. Passing every check below is necessary but not sufficient: switching to live also needs an explicit operator flag and a write-capable production environment. Until then the site stays in demo mode with demo data.</Banner>
      <ul className="space-y-1 text-sm">
        {rows.map((r) => (
          <li key={r.label} className="flex flex-wrap items-center gap-2">
            <Badge tone={r.pass ? "ok" : "bad"}>{r.pass ? "PASS" : "FAIL"}</Badge>
            <span className="font-medium">{r.label}:</span>
            <span className="tabular-nums">{r.have} / {r.need}</span>
            <span className="text-xs text-muted">(have / need)</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
