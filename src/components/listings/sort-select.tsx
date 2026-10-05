"use client";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/field";
import { SORT_KEY, type SortKey } from "@/contract/enums";
import type { ListingQuery } from "@/contract/query";
import { serializeListingQuery } from "@/lib/engine";
import { SORT_LABEL, listingsHref, withSort } from "./logic";

export function SortSelect({ query, basePath }: { query: ListingQuery; basePath: string }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="sort-select" className="text-sm font-medium">Sort by</label>
      <Select id="sort-select" value={query.sort} className="w-auto"
        onChange={(e) => router.push(listingsHref(basePath, withSort(query, e.target.value as SortKey), serializeListingQuery), { scroll: false })}>
        {SORT_KEY.map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
      </Select>
    </div>
  );
}
