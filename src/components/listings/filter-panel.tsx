"use client";
import { useEffect, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { LiveRegion } from "@/components/system/live-region";
import { APPLICATION_STATUS, CAUSE, CHARITY_SIZE, CURRENCY, INVENTORY_LEVEL, LISTING_KIND } from "@/contract/enums";
import type { ListingQuery } from "@/contract/query";
import { serializeListingQuery } from "@/lib/engine";
import {
  APPLICATION_LABEL, CAUSE_LABEL, INVENTORY_LABEL, KIND_LABEL, MONTH_LABEL, SIZE_LABEL, applyFormValues, countActiveFilters, eventLabel, listingsHref,
  minorToMajor, nextFocusIndex, resetFilters, resultsMessage, withBool, withToggled, type ArrayFilterKey, type BoolFilterKey, type ListingFacets,
} from "./logic";

type Group = { key: ArrayFilterKey; legend: string; options: { value: string | number; label: string }[] };
type Navigate = (q: ListingQuery) => void;

function buildGroups(f: ListingFacets): Group[] {
  return [
    { key: "race", legend: "Race", options: f.races.map((r) => ({ value: r.slug, label: r.name })) },
    { key: "year", legend: "Year", options: f.years.map((y) => ({ value: y, label: String(y) })) },
    { key: "event", legend: "Event", options: f.events.map((e) => ({ value: e, label: eventLabel(e) })) },
    { key: "cause", legend: "Cause", options: CAUSE.map((c) => ({ value: c, label: CAUSE_LABEL[c] })) },
    { key: "kind", legend: "Listing type", options: LISTING_KIND.map((k) => ({ value: k, label: KIND_LABEL[k] })) },
    { key: "applicationStatus", legend: "Application status", options: APPLICATION_STATUS.map((s) => ({ value: s, label: APPLICATION_LABEL[s] })) },
    { key: "inventory", legend: "Spots", options: INVENTORY_LEVEL.map((s) => ({ value: s, label: INVENTORY_LABEL[s] })) },
    { key: "currency", legend: "Currency", options: CURRENCY.map((c) => ({ value: c, label: c })) },
    { key: "size", legend: "Charity size", options: CHARITY_SIZE.map((s) => ({ value: s, label: SIZE_LABEL[s] })) },
    { key: "month", legend: "Race month", options: MONTH_LABEL.map((m, i) => ({ value: i + 1, label: m })) },
  ];
}
const BOOLS: { key: BoolFilterKey; label: string }[] = [
  { key: "availableOnly", label: "Confirmed available only" },
  { key: "coaching", label: "Coaching offered" },
  { key: "noExperienceNeeded", label: "No running experience needed" },
  { key: "includeStale", label: "Include stale listings (not recently confirmed)" },
];

function FilterFields({ idp, query, facets, navigate, resultCount }: { idp: string; query: ListingQuery; facets: ListingFacets; navigate: Navigate; resultCount?: number }) {
  const groups = buildGroups(facets);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => { const v = fd.get(k); return typeof v === "string" ? v : null; };
    navigate(applyFormValues(query, { q: get("q"), location: get("location"), deadlineBefore: get("deadlineBefore"), minFundraisingMax: get("minFundraisingMax") }));
  }
  const textKey = serializeListingQuery({ q: query.q, location: query.location, deadlineBefore: query.deadlineBefore, minFundraisingMax: query.minFundraisingMax });
  return (
    <form onSubmit={onSubmit} className="space-y-5" aria-label="Filter spots">
      <div key={textKey} className="space-y-3">
        <div className="space-y-1">
          <label htmlFor={`${idp}q`} className="block text-sm font-medium">Search</label>
          <Input id={`${idp}q`} name="q" type="search" maxLength={120} defaultValue={query.q ?? ""} placeholder="Charity, cause or race" />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${idp}loc`} className="block text-sm font-medium">Location</label>
          <Input id={`${idp}loc`} name="location" maxLength={80} defaultValue={query.location ?? ""} placeholder="City, region or country" />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${idp}max`} className="block text-sm font-medium">Maximum fundraising minimum (major units, e.g. 2500)</label>
          <Input id={`${idp}max`} name="minFundraisingMax" type="number" inputMode="decimal" min={0} step={50} defaultValue={minorToMajor(query.minFundraisingMax)} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${idp}dl`} className="block text-sm font-medium">Deadline on or before</label>
          <Input id={`${idp}dl`} name="deadlineBefore" type="date" defaultValue={query.deadlineBefore ?? ""} />
        </div>
        <Button type="submit" variant="primary" className="w-full">Apply search fields</Button>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Quick filters</legend>
        {BOOLS.map((b) => (
          <label key={b.key} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-5" checked={query[b.key] === true} onChange={(e) => navigate(withBool(query, b.key, e.target.checked))} />
            {b.label}
          </label>
        ))}
      </fieldset>
      {groups.map((g) => g.options.length === 0 ? null : (
        <fieldset key={g.key} className="space-y-1">
          <legend className="text-sm font-medium">{g.legend}</legend>
          {g.options.map((o) => (
            <label key={String(o.value)} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-5" checked={(query[g.key] as (string | number)[]).includes(o.value)} onChange={(e) => navigate(withToggled(query, g.key, o.value, e.target.checked))} />
              {o.label}
            </label>
          ))}
        </fieldset>
      ))}
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" onClick={() => navigate(resetFilters(query))}>Reset filters</Button>
        {resultCount !== undefined ? <span className="text-sm text-muted" aria-hidden="true">{resultsMessage(resultCount)}</span> : null}
      </div>
    </form>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !ref.current) return;
    const els = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    const idx = nextFocusIndex(els.length, els.indexOf(document.activeElement as HTMLElement), e.shiftKey);
    if (idx >= 0) { e.preventDefault(); els[idx]?.focus(); }
  }
  return (
    <div className="fixed inset-0 z-40 lg:hidden" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-black/50" aria-hidden="true" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Filters" className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <h2 className="text-base font-semibold">Filters</h2>
          <Button type="button" variant="ghost" onClick={onClose} aria-label="Close filters">Close</Button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        <div className="border-t border-border p-3"><Button type="button" className="w-full" onClick={onClose}>Show results</Button></div>
      </div>
    </div>
  );
}

export function ListingFilterPanel({ query, facets, basePath, resultCount }: { query: ListingQuery; facets: ListingFacets; basePath: string; resultCount?: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);
  const navigate: Navigate = (next) => start(() => router.push(listingsHref(basePath, next, serializeListingQuery), { scroll: false }));
  const close = () => { setOpen(false); opener.current?.focus(); };
  const active = countActiveFilters(query);
  return (
    <aside aria-label="Filters" className="space-y-3">
      <LiveRegion message={resultsMessage(resultCount)} />
      <div className="lg:hidden">
        <button ref={opener} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
          className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-surface2">
          Filters{active > 0 ? ` (${active} active)` : ""}
        </button>
      </div>
      <div className="hidden lg:block"><FilterFields idp="f-" query={query} facets={facets} navigate={navigate} resultCount={resultCount} /></div>
      {open ? <Drawer onClose={close}><FilterFields idp="d-" query={query} facets={facets} navigate={navigate} resultCount={resultCount} /></Drawer> : null}
    </aside>
  );
}
