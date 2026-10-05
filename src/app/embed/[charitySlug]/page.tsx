import Link from "next/link";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { call } from "@/lib/repos";
import { ROUTES } from "@/contract/routes";
import { DeadlineText, MoneyRange, StatusChips, TrustRow } from "@/components/listings";
import { ErrorState } from "@/components/system";
import { EMBED_DARK_VARS, parseEmbedParams } from "@/components/charity/logic";

export const metadata: Metadata = { title: "Charity marathon spots", robots: { index: false, follow: false } };

export default async function EmbedPage(props: PageProps<"/embed/[charitySlug]">) {
  const { charitySlug } = await props.params;
  const { theme, max } = parseEmbedParams(await props.searchParams);
  const res = await call("getEmbedListings", { charitySlug, maxItems: max });
  const style = (theme === "dark" ? EMBED_DARK_VARS : undefined) as CSSProperties | undefined;
  return (
    <div style={style} className="bg-background text-foreground">
      <section aria-label="Charity marathon spots" className="mx-auto max-w-3xl space-y-3 p-3">
        <p className="rounded-md bg-warnbg px-3 py-1.5 text-xs text-warn">Demo — fictional charities and illustrative data. Confirm everything on the official sites.</p>
        {!res.ok ? (
          res.error.code === "NOT_FOUND" ? <p className="rounded-lg border border-border p-4 text-sm">No charity found for this widget.</p> : <ErrorState error={res.error} />
        ) : res.data.length === 0 ? (
          <p className="rounded-lg border border-border p-4 text-sm">No open places listed right now.</p>
        ) : (
          <ul className="space-y-2">
            {res.data.map((l) => (
              <li key={l.id} className="space-y-1 rounded-lg border border-border bg-surface p-3 text-sm">
                <Link href={ROUTES.spot(l.slug)} target="_blank" rel="noopener" className="font-semibold hover:underline">{l.race.name} {l.race.year} · {l.race.eventKind}<span className="sr-only"> (opens in a new tab)</span></Link>
                <p className="text-xs text-muted">{l.charity.name} · {l.race.city}</p>
                <StatusChips listing={l} />
                <MoneyRange money={l.money} />
                <p className="text-xs"><DeadlineText deadlineAt={l.deadlineAt} timezone={l.race.timezone} /></p>
                <TrustRow trust={l.trust} isDemo={l.isDemo} />
              </li>
            ))}
          </ul>
        )}
        <p className="text-center text-xs text-muted"><Link href={ROUTES.home()} target="_blank" rel="noopener" className="underline">Powered by Run for Good</Link></p>
      </section>
    </div>
  );
}
