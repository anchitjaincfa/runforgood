import type { Metadata } from "next";
import { PageHeader } from "@/components/system";
import { GuardrailPanel, KpiTiles, OpError } from "@/components/admin/parts";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "KPIs" };

export default async function KpisPage() {
  const res = await call("adminGetKpis", {});
  return (
    <>
      <PageHeader title="KPIs" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "KPIs" }]} subtitle="Computed from the fixture dataset in this demo." />
      <div className="space-y-6 px-4 pb-10">
        {res.ok ? <><KpiTiles k={res.data} full /><GuardrailPanel g={res.data.liveModeGuardrail} /></> : <OpError error={res.error} />}
      </div>
    </>
  );
}
