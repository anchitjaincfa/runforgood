"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { LiveRegion } from "@/components/system/live-region";
import type { ListingQuery } from "@/contract/query";
import type { SavedPreset } from "@/contract/read-models";
import { serializeListingQuery } from "@/lib/engine";
import { failedMessage, isFailedResult, listingsHref } from "./logic";

export function PresetBar({ presets, query, basePath, savePresetAction, deletePresetAction }: {
  presets: SavedPreset[]; query: ListingQuery; basePath: string;
  savePresetAction?: (name: string, query: Record<string, unknown>) => Promise<unknown>;
  deletePresetAction?: (id: string) => Promise<unknown>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  function run(fn: () => Promise<unknown>, okMsg: string, after?: () => void) {
    start(async () => {
      try {
        const r = await fn();
        if (isFailedResult(r)) setMsg(failedMessage(r, "That did not work. Please try again."));
        else { setMsg(okMsg); after?.(); router.refresh(); }
      } catch { setMsg("That did not work. Please try again."); }
    });
  }
  return (
    <section aria-label="Saved searches" className="space-y-2">
      {presets.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <li key={p.id} className="inline-flex items-center rounded-full border border-border bg-surface2">
              <Link href={listingsHref(basePath, p.query as Partial<ListingQuery>, serializeListingQuery)} className="inline-flex min-h-10 items-center pl-3 pr-2 text-sm hover:underline">{p.name}</Link>
              {deletePresetAction ? (
                <button type="button" disabled={pending} aria-label={`Delete saved search ${p.name}`} onClick={() => run(() => deletePresetAction(p.id), `Deleted ${p.name}.`)}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full text-sm hover:bg-surface"><span aria-hidden="true">×</span></button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {savePresetAction ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) { setMsg("Enter a name for this search."); return; } run(() => savePresetAction(n, { ...query, cursor: undefined }), `Saved search "${n}".`, () => setName("")); }}>
          <div className="space-y-1">
            <label htmlFor="preset-name" className="block text-sm font-medium">Name this search</label>
            <Input id="preset-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="w-56" />
          </div>
          <Button type="submit" variant="secondary" disabled={pending}>Save this search</Button>
        </form>
      ) : null}
      <LiveRegion message={msg} />
      {msg ? <p className="text-xs text-muted" aria-hidden="true">{msg}</p> : null}
    </section>
  );
}
