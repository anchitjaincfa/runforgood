import type { Metadata } from "next";
import { Banner } from "@/components/ui/banner";
import { EmptyState, PageHeader } from "@/components/system";
import { DeadlineText, MoneyRange, StatusChips, TrustRow } from "@/components/listings";
import { call } from "@/lib/repos";
import { parseConfirmToken } from "@/lib/repos/tokens";
import type { ListingSummary } from "@/contract/read-models";
import { ConfirmForm } from "@/components/charity/confirm-form";

export const metadata: Metadata = { title: "Confirm your listing", robots: { index: false, follow: false } };

/** Resolve a listing id to its summary using public ops only (getListing takes slugs; golden fixture ids equal their slugs). */
async function summaryForId(id: string): Promise<ListingSummary | undefined> {
  const direct = await call("getListing", { slug: id });
  if (direct.ok) return direct.data;
  let cursor: string | undefined;
  for (let i = 0; i < 8; i++) {
    const page = await call("searchListings", { limit: 50, includeStale: true, ...(cursor ? { cursor } : {}) });
    if (!page.ok) return undefined;
    const hit = page.data.items.find((l) => l.id === id);
    if (hit) return hit;
    cursor = page.data.nextCursor;
    if (!cursor) return undefined;
  }
  return undefined;
}

export default async function ConfirmPage(props: PageProps<"/charity/confirm/[token]">) {
  const { token } = await props.params;
  const id = parseConfirmToken(token);
  if (!id) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <EmptyState title="This confirmation link is not valid" body="It may be mistyped or have expired. Open your charity workspace and use “Send me a confirmation link” to get a new one." />
      </div>
    );
  }
  const l = await summaryForId(id);
  return (
    <div>
      <PageHeader title="Confirm your listing" subtitle="One click, no login. Tell runners what is true right now." />
      <div className="mx-auto max-w-2xl space-y-6 px-4 pb-12">
        {l ? (
          <section aria-labelledby="sum-h" className="space-y-2 rounded-xl border border-border bg-surface p-4">
            <h2 id="sum-h" className="text-lg font-semibold">{l.race.name} {l.race.year} · {l.charity.name}</h2>
            <StatusChips listing={l} />
            <MoneyRange money={l.money} />
            <p className="text-sm"><DeadlineText deadlineAt={l.deadlineAt} timezone={l.race.timezone} /></p>
            <TrustRow trust={l.trust} isDemo={l.isDemo} />
          </section>
        ) : <Banner tone="info">We could not load a summary for this listing in the preview, but your answer will still be recorded.</Banner>}
        <ConfirmForm token={token} />
        <p className="text-xs text-muted">Run for Good never asks for payment or personal data here. Your answer updates the public trust label for this listing only.</p>
      </div>
    </div>
  );
}

