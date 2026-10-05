import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ROUTES } from "@/contract/routes";
import type { ListingSummary } from "@/contract/read-models";
import { eventLabel } from "./logic";
import { DeadlineText, MoneyRange, StatusChips, TrustRow } from "./parts";

export function ListingCard({ listing, actions, compareChecked }: { listing: ListingSummary; actions?: ReactNode; compareChecked?: boolean }) {
  const l = listing;
  return (
    <Card className="flex h-full flex-col gap-3">
      <article aria-labelledby={`lc-${l.id}`} className="flex h-full flex-col gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">{eventLabel(l.race.eventKind)}</Badge>
            {compareChecked ? <Badge tone="info">Selected to compare</Badge> : null}
          </div>
          <h3 id={`lc-${l.id}`} className="text-base font-semibold">
            <Link href={ROUTES.spot(l.slug)} className="hover:underline">{l.race.name} {l.race.year}</Link>
          </h3>
          <p className="text-sm">{l.charity.name}</p>
          <p className="text-xs text-muted">{l.race.city}{l.race.region ? `, ${l.race.region}` : ""} · {l.race.countryCode}</p>
        </div>
        <MoneyRange money={l.money} />
        <p className="text-sm"><DeadlineText deadlineAt={l.deadlineAt} timezone={l.race.timezone} /></p>
        <StatusChips listing={l} />
        <TrustRow trust={l.trust} isDemo={l.isDemo} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <Link href={ROUTES.spot(l.slug)} className="inline-flex min-h-10 items-center text-sm font-medium text-info underline">View details<span className="sr-only"> for {l.race.name} {l.race.year}, {l.charity.name}</span></Link>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      </article>
    </Card>
  );
}
