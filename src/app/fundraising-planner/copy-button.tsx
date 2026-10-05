"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "@/components/system/live-region";

/** Copies `text`. Falls back to selecting a visible textarea when the Clipboard API is unavailable. No alert(). */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [msg, setMsg] = useState("");
  const [manual, setManual] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Copied to clipboard.");
      setManual(false);
    } catch {
      setManual(true);
      setMsg("Could not copy automatically. The text is selected below; copy it with your keyboard.");
      setTimeout(() => ref.current?.select(), 0);
    }
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" variant="secondary" onClick={copy}>{label}</Button>
      <span className="text-xs text-muted" aria-hidden={msg ? undefined : true}>{msg}</span>
      <LiveRegion message={msg} />
      {manual ? <textarea ref={ref} readOnly value={text} rows={4} aria-label="Text to copy" className="w-full min-w-64 rounded-lg border border-border bg-surface p-2 text-sm" /> : null}
    </span>
  );
}
