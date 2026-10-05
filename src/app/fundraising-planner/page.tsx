import type { Metadata } from "next";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, PageHeader, SectionHeading } from "@/components/system";
import { ResultError, mockShareUrl, plannerFromParams, progressPct } from "@/components/runner";
import { minorToMajor } from "@/components/listings/logic";
import { formatMoney } from "@/lib/engine";
import { call } from "@/lib/repos";
import { CopyButton } from "./copy-button";

export const metadata: Metadata = { title: "Fundraising planner and cost calculator", description: "Turn a fundraising minimum into a weekly target, ask schedule, message templates and a best/worst-case cost." };

function toParams(sp: Record<string, string | string[] | undefined>): URLSearchParams {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) u.append(k, x);
  return u;
}

export default async function FundraisingPlannerPage(props: PageProps<"/fundraising-planner">) {
  const p = plannerFromParams(toParams(await props.searchParams));
  const list = await call("searchListings", { limit: 50 });
  const options = list.ok ? list.data.items : [];
  const detail = p.slug ? await call("getListing", { slug: p.slug }) : undefined;
  const listingId = detail && detail.ok ? detail.data.id : undefined;
  const [plan, cost] = listingId
    ? await Promise.all([
        call("planFundraising", { listingId, weeksAvailable: p.weeks, networkSize: p.network, avgGiftMinor: p.giftMinor }),
        call("calcCost", { listingId, ...(p.travelMinor !== undefined ? { travelMinor: p.travelMinor } : {}), ...(p.raisedMinor !== undefined ? { raisedSoFarMinor: p.raisedMinor } : {}) }),
      ])
    : [undefined, undefined];
  const selectedInOptions = options.some((o) => o.slug === p.slug);

  return (
    <>
      <PageHeader
        title="Fundraising planner"
        subtitle="Pick a spot, say how long you have and how many people you can ask. We turn the minimum into a weekly target, an ask schedule and ready-to-send messages, then show what it could cost you."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Fundraising planner" }]}
      />
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-10">
        <form method="get" className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Planner inputs">
          <div className="sm:col-span-2 lg:col-span-3">
            <Field id="fp-listing" label="Which spot?" hint={list.ok ? undefined : "The list of spots could not be loaded."}>
              <Select id="fp-listing" name="listing" defaultValue={p.slug ?? ""} required>
                <option value="" disabled>Choose a listing</option>
                {p.slug && !selectedInOptions ? <option value={p.slug}>{p.slug}</option> : null}
                {options.map((o) => <option key={o.id} value={o.slug}>{o.race.name} {o.race.year} · {o.charity.name}</option>)}
              </Select>
            </Field>
          </div>
          <Field id="fp-weeks" label="Weeks available (1 to 52)"><Input id="fp-weeks" name="weeks" type="number" min={1} max={52} defaultValue={p.weeks} /></Field>
          <Field id="fp-network" label="People you can ask (1 to 2000)"><Input id="fp-network" name="network" type="number" min={1} max={2000} defaultValue={p.network} /></Field>
          <Field id="fp-gift" label="Typical gift (whole units)"><Input id="fp-gift" name="gift" inputMode="decimal" defaultValue={minorToMajor(p.giftMinor)} /></Field>
          <Field id="fp-travel" label="Travel and stay, if known (optional)"><Input id="fp-travel" name="travel" inputMode="decimal" defaultValue={minorToMajor(p.travelMinor)} /></Field>
          <Field id="fp-raised" label="Already raised (optional)"><Input id="fp-raised" name="raised" inputMode="decimal" defaultValue={minorToMajor(p.raisedMinor)} /></Field>
          <div className="flex items-end"><Button type="submit" className="w-full sm:w-auto">Build my plan</Button></div>
        </form>

        {!p.slug ? (
          <EmptyState title="Choose a spot to start" body="Plans are computed on the spot from the listing's published minimum. Nothing is saved." />
        ) : detail && !detail.ok ? (
          detail.error.code === "NOT_FOUND" ? <EmptyState title="We could not find that listing" body="It may have been removed. Pick another spot above." /> : <ResultError error={detail.error} />
        ) : (
          <>
            <section aria-labelledby="fp-plan" className="space-y-4">
              <SectionHeading id="fp-plan">Your plan</SectionHeading>
              {plan && !plan.ok ? (
                plan.error.code === "CONFLICT" ? (
                  <Banner tone="warn">This listing does not state a fundraising minimum, so we cannot build a weekly target. Ask the charity what it expects, then come back. You can still see the cost picture below.</Banner>
                ) : <ResultError error={plan.error} />
              ) : plan && plan.ok ? (
                <>
                  <p className="text-lg">Aim to raise about <strong>{formatMoney(plan.data.weeklyTargetMinor, plan.data.currency)}</strong> a week for {plan.data.weeks} {plan.data.weeks === 1 ? "week" : "weeks"}.</p>
                  <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                    <table className="w-full text-left text-sm">
                      <caption className="sr-only">Ask schedule</caption>
                      <thead className="bg-surface2"><tr><th scope="col" className="px-3 py-2">Week</th><th scope="col" className="px-3 py-2">What to do</th><th scope="col" className="px-3 py-2 text-right">Target</th></tr></thead>
                      <tbody className="divide-y divide-border">
                        {plan.data.asks.map((a) => (
                          <tr key={a.week}><th scope="row" className="px-3 py-2 font-medium">Week {a.week}</th><td className="px-3 py-2">{a.action}</td><td className="px-3 py-2 text-right tabular-nums">{formatMoney(a.targetMinor, plan.data.currency)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3">
                    <SectionHeading as="h3">Message templates</SectionHeading>
                    <ul className="grid gap-3 lg:grid-cols-3">
                      {plan.data.templates.map((t) => {
                        const full = t.subject ? `Subject: ${t.subject}\n\n${t.body}` : t.body;
                        const name = t.channel === "email" ? "Email" : t.channel === "text" ? "Text message" : "Social post";
                        return (
                          <li key={t.channel} className="space-y-2 rounded-xl border border-border bg-surface p-3">
                            <h4 className="font-medium">{name}</h4>
                            {t.subject ? <p className="text-sm"><span className="text-muted">Subject:</span> {t.subject}</p> : null}
                            <p className="whitespace-pre-line text-sm">{t.body}</p>
                            <CopyButton text={full} label={`Copy ${name.toLowerCase()}`} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <section aria-labelledby="fp-progress" className="space-y-2 rounded-xl border border-dashed border-border bg-surface p-4">
                    <div className="flex flex-wrap items-center gap-2"><SectionHeading as="h3" id="fp-progress">Shareable progress page</SectionHeading><span className="rounded-full bg-warnbg px-2.5 py-0.5 text-xs font-medium text-warn">Mock, not a live page</span></div>
                    <p className="text-sm text-muted">This is what a supporter page could look like. The link below does not go anywhere yet, and nothing here tracks real donations.</p>
                    {(() => {
                      const pp = plan.data.progressPage;
                      const pct = progressPct(pp.raisedMinor, pp.goalMinor);
                      const url = mockShareUrl(pp.slug);
                      return (
                        <div className="space-y-2">
                          <p className="font-medium">{pp.headline}</p>
                          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Fundraising progress (mock)" className="h-3 w-full overflow-hidden rounded-full bg-surface2">
                            <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
                          </div>
                          <p className="text-sm tabular-nums">{pct}% of {formatMoney(pp.goalMinor, plan.data.currency)} goal ({formatMoney(pp.raisedMinor, plan.data.currency)} raised, mock figure)</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="break-all rounded bg-surface2 px-2 py-1 text-xs">{url}</code>
                            <CopyButton text={url} label="Copy mock link" />
                          </div>
                        </div>
                      );
                    })()}
                  </section>
                </>
              ) : null}
            </section>

            <section aria-labelledby="fp-cost" className="space-y-3">
              <SectionHeading id="fp-cost">Can I afford it? Cost calculator</SectionHeading>
              {cost && !cost.ok ? <ResultError error={cost.error} /> : cost && cost.ok ? (
                <>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-surface p-4">
                      <dt className="text-sm text-muted">Best case (you hit the minimum)</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{cost.data.bestCaseMinor !== undefined ? formatMoney(cost.data.bestCaseMinor, cost.data.currency) : "Unknown"}</dd>
                      <dd className="text-xs text-muted">Registration fee{cost.data.registrationFeeMinor === undefined ? " (not published, counted as zero)" : ""} plus any travel you entered.</dd>
                    </div>
                    <div className="rounded-xl border border-border bg-surface p-4">
                      <dt className="text-sm text-muted">Worst case (you raise nothing more)</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{cost.data.worstCaseMinor !== undefined ? formatMoney(cost.data.worstCaseMinor, cost.data.currency) : "Cannot be determined"}</dd>
                      <dd className="text-xs text-muted">{cost.data.worstCaseMinor !== undefined ? "Includes any shortfall you could be charged." : "The listing does not say whether a shortfall is charged to you."}</dd>
                    </div>
                  </dl>
                  {cost.data.unknowns.length ? (
                    <div className="rounded-xl border border-border bg-warnbg p-4 text-warn">
                      <h3 className="text-sm font-semibold">What we do not know</h3>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{cost.data.unknowns.map((u) => <li key={u}>{u}</li>)}</ul>
                    </div>
                  ) : <p className="text-sm text-muted">Nothing unknown for this listing.</p>}
                  <p className="text-xs text-muted">Estimates from published, possibly illustrative data. Always confirm the charity&apos;s shortfall policy in writing before you commit.</p>
                </>
              ) : null}
            </section>
          </>
        )}
      </div>
    </>
  );
}
