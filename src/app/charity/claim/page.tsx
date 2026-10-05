import type { Metadata } from "next";
import { PageHeader } from "@/components/system";
import { ClaimForm, VerificationTiers } from "@/components/charity/claim-form";

export const metadata: Metadata = { title: "Claim your charity" };

export default function ClaimCharityPage() {
  return (
    <div>
      <PageHeader title="Claim your charity" subtitle="Tell runners which places you have open. Claiming is free; badges are earned in steps, never assumed." />
      <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-12 lg:grid-cols-[1fr_22rem]">
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-6"><ClaimForm /></div>
        <aside aria-labelledby="tiers-h" className="space-y-3"><h2 id="tiers-h" className="text-lg font-semibold">How verification works</h2><VerificationTiers /></aside>
      </div>
    </div>
  );
}
