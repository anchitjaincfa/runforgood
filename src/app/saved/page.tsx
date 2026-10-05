import type { Metadata } from "next";
import Link from "next/link";
import { ListingGrid, SaveButton } from "@/components/listings";
import { EmptyState, PageHeader, SectionHeading } from "@/components/system";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";
import type { ListingSummary } from "@/contract/read-models";
import { call } from "@/lib/repos";
import { DeletePresetButton } from "@/components/discovery/delete-preset-button";
import { presetHref } from "@/components/discovery/logic";
import { ResultError } from "@/components/discovery/result-error";
import { deletePresetAction, toggleSaveAction } from "../spots/actions";

export const metadata: Metadata = { title: "Saved spots and searches", description: "Your saved spots and filter presets. No account needed in this demo." };

export default async function SavedPage() {
  const [saved, presets] = await Promise.all([call("listSavedListings", {}), call("listPresets", {})]);
  const renderActions = (l: ListingSummary) => <SaveButton listingId={l.id} saved action={toggleSaveAction} name={`${l.race.name} ${l.race.year}, ${l.charity.name}`} />;
  return (
    <>
      <PageHeader title="Saved" subtitle="Spots and searches you saved." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Saved" }]} />
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-10">
        <p className="rounded-xl border border-border bg-surface p-3 text-sm text-muted">
          Saving needs no account. In this demo your saved items live in a temporary session in this browser and may reset after a short while. A sign-in account to keep them long term is planned, not available yet.
          Saving and removing need a connection; if you are offline you can still read this page only if your browser has cached it.
        </p>
        <section aria-labelledby="saved-heading" className="space-y-3">
          <SectionHeading id="saved-heading">Saved spots</SectionHeading>
          {!saved.ok ? <ResultError error={saved.error} /> : saved.data.length === 0 ? (
            <EmptyState title="No saved spots yet" body={<p>Use Save on any spot and it will show up here.</p>} action={<ButtonLink href={ROUTES.spots()}>Browse spots</ButtonLink>} />
          ) : <ListingGrid listings={saved.data} view="cards" caption="Saved spots" renderActions={renderActions} />}
        </section>
        <section aria-labelledby="presets-heading" className="space-y-3">
          <SectionHeading id="presets-heading">Saved searches</SectionHeading>
          {!presets.ok ? <ResultError error={presets.error} /> : presets.data.length === 0 ? (
            <EmptyState title="No saved searches yet" body={<p>Set filters on the board and choose Save this search.</p>} action={<ButtonLink href={ROUTES.spots()} variant="secondary">Go to the board</ButtonLink>} />
          ) : (
            <ul className="space-y-2">
              {presets.data.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
                  <Link className="font-medium underline" href={presetHref(p.query)}>{p.name}</Link>
                  <DeletePresetButton id={p.id} name={p.name} action={deletePresetAction} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
