import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { ListingCard } from "@/components/listings";
import { EmptyState, PageHeader, SectionHeading, ShareButton } from "@/components/system";
import { ResultError, DEADLINE_HORIZONS, FIT_REASON_LABEL, signedWeight, spotFinderFromParams } from "@/components/runner";
import { CAUSE, CURRENCY, FIT_REASON, type Cause } from "@/contract/enums";
import { CAUSE_LABEL, minorToMajor } from "@/components/listings/logic";
import { FIT_TEMPLATES, FIT_WEIGHTS } from "@/lib/engine/guidance";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Spot Finder", description: "Answer a few questions and see which charity marathon spots fit you, ranked by transparent rules." };

function toParams(sp: Record<string, string | string[] | undefined>): URLSearchParams {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) u.append(k, x);
  return u;
}

export default async function SpotFinderPage(props: PageProps<"/spot-finder">) {
  const params = toParams(await props.searchParams);
  const { command, submitted } = spotFinderFromParams(params);
  const [res, races] = await Promise.all([submitted ? call("spotFinder", command) : Promise.resolve(undefined), call("listRaces", {})]);
  const raceOptions = races.ok ? races.data : [];
  const days = params.get("days") ?? "";
  const picked = new Set<Cause>(command.causes);

  return (
    <>
      <PageHeader
        title="Spot Finder"
        subtitle="Six quick questions. We rank the charity spots on the board with a fixed set of rules, and show you exactly why each one scored the way it did."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Spot Finder" }]}
      />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-10 lg:grid-cols-[22rem_1fr]">
        <form method="get" className="space-y-4 self-start rounded-xl border border-border bg-surface p-4" aria-label="Spot Finder quiz">
          <input type="hidden" name="go" value="1" />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">1. What is the most you can commit to raising?</legend>
            <div className="flex gap-2">
              <div className="flex-1"><Field id="sf-budget" label="Amount (whole units)"><Input id="sf-budget" name="budget" inputMode="decimal" defaultValue={minorToMajor(command.budgetMinor)} placeholder="e.g. 2500" /></Field></div>
              <div className="w-28"><Field id="sf-currency" label="Currency"><Select id="sf-currency" name="currency" defaultValue={command.currency}>{CURRENCY.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field></div>
            </div>
          </fieldset>
          <Field id="sf-home" label="2. Where are you based?" hint="City, region or country. Used only to match the race or the charity's area."><Input id="sf-home" name="home" maxLength={80} defaultValue={command.home ?? ""} /></Field>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">3. Which causes matter to you?</legend>
            <div className="grid grid-cols-2 gap-1">
              {CAUSE.map((c) => (
                <label key={c} className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="cause" value={c} defaultChecked={picked.has(c)} className="size-4" />{CAUSE_LABEL[c]}</label>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">4. Experience and support</legend>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="beginner" value="1" defaultChecked={command.beginner} className="size-4" />I am a beginner (no race experience)</label>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="coaching" value="1" defaultChecked={command.wantsCoaching} className="size-4" />I want coaching included</label>
          </fieldset>
          <Field id="sf-days" label="5. How soon can you apply?" hint="Spots whose deadline is further away than this are not penalised, just not boosted.">
            <Select id="sf-days" name="days" defaultValue={days}>{DEADLINE_HORIZONS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}</Select>
          </Field>
          <Field id="sf-race" label="6. A particular race? (optional)">
            <Select id="sf-race" name="race" defaultValue={command.race[0] ?? ""}><option value="">Any race</option>{raceOptions.map((r) => <option key={r.seriesSlug} value={r.seriesSlug}>{r.name}</option>)}</Select>
          </Field>
          <Button type="submit" className="w-full">Find my spots</Button>
        </form>

        <div className="space-y-6">
          <section aria-labelledby="sf-how" className="space-y-2 rounded-xl border border-border bg-surface p-4">
            <SectionHeading id="sf-how">How the ranking works</SectionHeading>
            <p className="text-sm">The ranking is <strong>deterministic rules, not AI opinion</strong>. Every spot gets points for each rule below that applies; the same answers always give the same order. Ties go to the earlier deadline.</p>
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {FIT_REASON.map((code) => (
                <li key={code}><span className="font-medium tabular-nums">{signedWeight(FIT_WEIGHTS[code])}</span> {FIT_REASON_LABEL[code].label}<span className="sr-only">: {FIT_TEMPLATES[code]}</span></li>
              ))}
            </ul>
            <p className="text-xs text-muted">Closed, filled and paused spots are left out. Demo data is illustrative; confirm everything on the charity&apos;s own site.</p>
          </section>

          {!submitted ? (
            <EmptyState title="Answer the questions to see your matches" body="Nothing is stored. Your answers live in the page address, so you can bookmark or share the results." />
          ) : res && !res.ok ? (
            <ResultError error={res.error} />
          ) : res && res.ok ? (
            res.data.length === 0 ? (
              <EmptyState title="No spots match those answers" body="Try a larger budget, remove the race or location, or browse the full board." />
            ) : (
              <section aria-labelledby="sf-results" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SectionHeading id="sf-results">{res.data.length} matching {res.data.length === 1 ? "spot" : "spots"}, best fit first</SectionHeading>
                  <ShareButton title="My Spot Finder results" />
                </div>
                <ol className="space-y-4">
                  {res.data.slice(0, 20).map((r, i) => (
                    <li key={r.listing.id} className="space-y-2">
                      <p className="text-sm text-muted">#{i + 1} · fit score <span className="font-medium tabular-nums text-foreground">{r.score}</span></p>
                      <ListingCard listing={r.listing} />
                      <ul className="flex flex-wrap gap-1.5" aria-label="Why this ranked here">
                        {r.reasons.map((c) => (
                          <li key={c}><Badge tone={FIT_REASON_LABEL[c].tone}>{signedWeight(FIT_WEIGHTS[c])} {FIT_REASON_LABEL[c].label}</Badge></li>
                        ))}
                      </ul>
                      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">{r.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
                    </li>
                  ))}
                </ol>
                {res.data.length > 20 ? <p className="text-sm text-muted">Showing the top 20 of {res.data.length}.</p> : null}
              </section>
            )
          ) : null}
        </div>
      </div>
    </>
  );
}
