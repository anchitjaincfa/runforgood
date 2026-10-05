"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "@/components/system/live-region";
import { failedMessage, isFailedResult } from "./logic";

export function SaveButton({ listingId, saved, action, name }: { listingId: string; saved: boolean; action: (listingId: string, save: boolean) => Promise<unknown>; name?: string }) {
  const [on, setOn] = useState(saved);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  function onClick() {
    const next = !on;
    setOn(next);
    setMsg("");
    start(async () => {
      try {
        const r = await action(listingId, next);
        if (isFailedResult(r)) { setOn(!next); setMsg(failedMessage(r, "Could not update your saved spots.")); } else setMsg(next ? "Saved." : "Removed from saved.");
      } catch {
        setOn(!next);
        setMsg("Could not update your saved spots. Please try again.");
      }
    });
  }
  return (
    <span className="inline-flex flex-col items-start">
      <Button type="button" variant="secondary" aria-pressed={on} aria-busy={pending || undefined} onClick={onClick}>
        <span aria-hidden="true">{on ? "★" : "☆"}</span>{on ? "Saved" : "Save"}{name ? <span className="sr-only"> {name}</span> : null}
      </Button>
      <LiveRegion message={msg} />
    </span>
  );
}
