import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, SectionHeading, StatCounter } from "@/components/system";
import { GuardrailPanel, KpiTiles, OpError } from "@/components/admin/parts";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminOverview() {
  const [kpis, reports, charities, dups, conflicts, triage] = await Promise.all([
    call("adminGetKpis", {}), call("adminListReports", { status: "open", limit: 50 }), call("adminListCharities", { status: "pending", limit: 50 }),
    call("adminListDuplicates", {}), call("adminListConflicts", {}), call("adminListTriage", {}),
  ]);
  if (!kpis.ok) return <><PageHeader title="Admin overview" /><OpError error={kpis.error} /></>;
  const q = (label: string, n: number | undefined, href: string) => (
    <Link href={href} className="block rounded-xl focus-visible:outline-2" aria-label={`${label}: ${n ?? "unavailable"}. Open queue`}>
      <StatCounter label={label} value={n ?? "n/a"} hint="Open queue" />
    </Link>
  );
  return (
    <>
      <PageHeader title="Admin overview" subtitle="Moderation queues, key metrics and the live-mode guardrail. Demo data only." />
      <div className="space-y-6 px-4 pb-10">
        <section aria-labelledby="q-h" className="space-y-3">
          <SectionHeading id="q-h">Queues</SectionHeading>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {q("Reports open", reports.ok ? reports.data.items.length : undefined, ROUTES.admin.reports())}
            {q("Charities pending", charities.ok ? charities.data.items.length : undefined, ROUTES.admin.charities())}
            {q("Duplicates", dups.ok ? dups.data.length : undefined, ROUTES.admin.duplicates())}
            {q("Conflicts", conflicts.ok ? conflicts.data.length : undefined, ROUTES.admin.conflicts())}
            {q("Triage items", triage.ok ? triage.data.length : undefined, ROUTES.admin.triage())}
          </div>
        </section>
        <section aria-labelledby="k-h" className="space-y-3">
          <SectionHeading id="k-h">Key metrics</SectionHeading>
          <KpiTiles k={kpis.data} />
          <Link href={ROUTES.admin.kpis()} className="text-sm underline">All KPIs</Link>
        </section>
        <GuardrailPanel g={kpis.data.liveModeGuardrail} />
      </div>
    </>
  );
}
