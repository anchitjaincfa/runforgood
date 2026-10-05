"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "@/components/system/live-region";
import { isFailedResult, failedMessage } from "@/components/listings/logic";
import { postSignalAction } from "./actions";
import { SIGNAL_CHOICES } from "./logic";

type Counts = { contacted: number; looksOpen: number; looksClosed: number };

export function SignalButtons({ listingId, signals }: { listingId: string; signals: Counts }) {
  const [counts, setCounts] = useState<Counts>(signals);
  const [sent, setSent] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  function post(signal: (typeof SIGNAL_CHOICES)[number]) {
    setMsg("");
    start(async () => {
      try {
        const r = await postSignalAction(listingId, signal.signal);
        if (isFailedResult(r)) { setMsg(failedMessage(r, "Could not record your signal. Please try again.")); return; }
        setCounts((c) => ({ ...c, [signal.countKey]: c[signal.countKey] + 1 }));
        setSent((s) => [...s, signal.signal]);
        setMsg("Thanks, your signal was recorded.");
      } catch {
        setMsg("Could not record your signal. Please try again.");
      }
    });
  }
  return (
    <section aria-labelledby={`sig-${listingId}`} className="space-y-2 rounded-xl border border-border bg-surface p-4">
      <h3 id={`sig-${listingId}`} className="text-base font-semibold">What have other runners seen?</h3>
      <ul className="flex flex-wrap gap-2">
        {SIGNAL_CHOICES.map((s) => (
          <li key={s.signal}>
            <Button type="button" variant="secondary" disabled={pending || sent.includes(s.signal)} onClick={() => post(s)}>
              {s.label} <span className="rounded-full bg-surface2 px-2 text-xs tabular-nums" aria-label={`${counts[s.countKey]} so far`}>{counts[s.countKey]}</span>
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Community signals are not verification. They are unconfirmed reports from other runners; always check with the charity.</p>
      <LiveRegion message={msg} />
      {msg ? <p className="text-xs text-muted" aria-hidden="true">{msg}</p> : null}
    </section>
  );
}
