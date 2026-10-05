"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "@/components/system/live-region";
import { setStatusAction } from "@/app/dashboard/charity/actions";
import type { ApiResult } from "@/contract/result";

const ACTIONS = [
  { action: "still_accepting", label: "Confirm still accepting", done: "Confirmed as still accepting." },
  { action: "filled", label: "Mark filled", done: "Marked as filled." },
  { action: "paused", label: "Pause", done: "Paused." },
  { action: "closed", label: "Close", done: "Closed." },
] as const;

export function ListingRowActions({ listingId, name }: { listingId: string; name: string }) {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  function run(a: (typeof ACTIONS)[number]) {
    setMsg("");
    start(async () => {
      let r: ApiResult<unknown>;
      try { r = await setStatusAction(listingId, a.action); } catch { setMsg("Could not update. Please try again."); return; }
      setMsg(r.ok ? `${a.done}${r.meta?.simulated ? " (Preview — not saved permanently.)" : ""}` : r.error.message);
    });
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Quick actions for ${name}`}>
        {ACTIONS.map((a) => (
          <Button key={a.action} type="button" variant="secondary" className="min-h-9 px-2.5 text-xs" disabled={pending} aria-busy={pending || undefined} onClick={() => run(a)}>
            {a.label}<span className="sr-only"> for {name}</span>
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted" aria-hidden="true">{msg}</p>
      <LiveRegion message={msg} />
    </div>
  );
}
