"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CompareCheckbox } from "@/components/listings/compare-checkbox";
import { LiveRegion } from "@/components/system/live-region";
import { MAX_COMPARE, MIN_COMPARE, compareHref, toggleCompare } from "./logic";

type Ctx = { ids: string[]; names: Record<string, string>; toggle: (id: string, name: string, checked: boolean) => void; clear: () => void };
const CompareCtx = createContext<Ctx | null>(null);

/** In-memory compare selection shared by the board's checkboxes and the fixed bottom tray. */
export function CompareProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const toggle = useCallback((id: string, name: string, checked: boolean) => {
    const next = toggleCompare(ids, id, checked);
    setIds(next);
    setMsg(checked && !next.includes(id) ? `You can compare up to ${MAX_COMPARE} spots.` : `${next.length} selected to compare.`);
    setNames((cur) => ({ ...cur, [id]: name }));
  }, [ids]);
  const clear = useCallback(() => { setIds([]); setMsg("Comparison cleared."); }, []);
  const value = useMemo(() => ({ ids, names, toggle, clear }), [ids, names, toggle, clear]);
  return (
    <CompareCtx.Provider value={value}>
      {children}
      <LiveRegion message={msg} />
      <CompareTray />
    </CompareCtx.Provider>
  );
}

export function useCompare(): Ctx {
  const c = useContext(CompareCtx);
  if (!c) return { ids: [], names: {}, toggle: () => undefined, clear: () => undefined };
  return c;
}

/** Checkbox for a board row/card wired to the provider. */
export function BoardCompareCheckbox({ listingId, name }: { listingId: string; name: string }) {
  const { ids, toggle } = useCompare();
  const checked = ids.includes(listingId);
  const full = !checked && ids.length >= MAX_COMPARE;
  return (
    <span className="inline-flex flex-col items-start">
      <CompareCheckbox listingId={listingId} name={name} checked={checked} onChange={(id, on) => toggle(id, name, on)} />
      {full ? <span className="text-xs text-muted">Compare is full ({MAX_COMPARE} max)</span> : null}
    </span>
  );
}

export function CompareTray() {
  const { ids, names, toggle, clear } = useCompare();
  if (ids.length === 0) return null;
  const href = compareHref(ids);
  return (
    <aside aria-label="Spots selected to compare" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface p-3 shadow-lg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
        <p className="text-sm font-medium">{ids.length} of {MAX_COMPARE} selected</p>
        <ul className="flex min-w-0 flex-1 flex-wrap gap-2 text-sm">
          {ids.map((id) => (
            <li key={id} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
              <span className="max-w-[12rem] truncate">{names[id] ?? id}</span>
              <button type="button" className="min-h-6 min-w-6 rounded-full hover:bg-surface2" aria-label={`Remove ${names[id] ?? id} from comparison`} onClick={() => toggle(id, names[id] ?? id, false)}>×</button>
            </li>
          ))}
        </ul>
        <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm hover:bg-surface2" onClick={clear}>Clear</button>
        {href ? (
          <Link href={href} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primaryfg">Compare {ids.length} spots</Link>
        ) : (
          <span className="text-sm text-muted">Select at least {MIN_COMPARE} to compare.</span>
        )}
      </div>
    </aside>
  );
}
