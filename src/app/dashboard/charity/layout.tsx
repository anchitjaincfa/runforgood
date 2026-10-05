import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { DemoBadge } from "@/components/ui/trust-badges";
import { call } from "@/lib/repos";
import { DashboardTabs } from "@/components/charity/nav-tabs";
import { ErrorView } from "@/components/charity/guard";
import { VERIFICATION_LABEL } from "@/components/charity/logic";

export const metadata: Metadata = { title: "Charity workspace", robots: { index: false, follow: false } };

export default async function CharityDashboardLayout({ children }: LayoutProps<"/dashboard/charity">) {
  const res = await call("getMyCharity", {});
  if (!res.ok) return <div className="mx-auto max-w-6xl px-4 py-8"><ErrorView error={res.error} forbidden="role" /></div>;
  const c = res.data;
  return (
    <div>
      <div className="border-b border-border bg-surface2">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">Charity workspace</p>
            <p className="text-lg font-semibold">{c.name}</p>
          </div>
          <ul className="flex flex-wrap items-center gap-1.5" aria-label="Verification status">
            <li><Badge tone={c.verification === "admin_verified" ? "ok" : c.verification === "rejected" ? "bad" : "warn"}>Verification: {VERIFICATION_LABEL[c.verification] ?? c.verification}</Badge></li>
            <li><Badge tone={c.identityVerified ? "ok" : "neutral"}>{c.identityVerified ? "Identity verified" : "Identity not verified"}</Badge></li>
            <li><Badge tone={c.officialPartnerVerified ? "ok" : "neutral"}>{c.officialPartnerVerified ? "Official partner verified" : "Official partner status unverified"}</Badge></li>
            {c.isDemo ? <li><DemoBadge /></li> : null}
          </ul>
        </div>
      </div>
      <DashboardTabs />
      <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
    </div>
  );
}
