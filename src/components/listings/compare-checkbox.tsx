"use client";
import { useState } from "react";
import { compareLabel } from "./logic";

/** In-memory selection: the parent keeps the ids via onChange (no URL or storage). */
export function CompareCheckbox({ listingId, name, checked, onChange }: { listingId: string; name: string; checked?: boolean; onChange?: (listingId: string, checked: boolean) => void }) {
  const [inner, setInner] = useState(false);
  const value = checked ?? inner;
  return (
    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-5" checked={value} aria-label={compareLabel(name)}
        onChange={(e) => { setInner(e.target.checked); onChange?.(listingId, e.target.checked); }} />
      <span aria-hidden="true">Compare</span>
    </label>
  );
}
