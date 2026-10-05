"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "@/components/system/live-region";
import { failedMessage, isFailedResult } from "@/components/listings/logic";

export function DeletePresetButton({ id, name, action }: { id: string; name: string; action: (id: string) => Promise<unknown> }) {
  const [gone, setGone] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  if (gone) return <LiveRegion message={`Deleted preset ${name}.`} />;
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" variant="secondary" aria-busy={pending || undefined} onClick={() => start(async () => {
        try {
          const r = await action(id);
          if (isFailedResult(r)) setMsg(failedMessage(r, "Could not delete this preset.")); else setGone(true);
        } catch { setMsg("Could not delete this preset. Please try again."); }
      })}>Delete<span className="sr-only"> preset {name}</span></Button>
      <span className="text-xs text-bad">{msg}</span>
      <LiveRegion message={msg} />
    </span>
  );
}
