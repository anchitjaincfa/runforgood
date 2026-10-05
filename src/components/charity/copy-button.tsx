"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "@/components/system/live-region";

export function CopyButton({ text, label = "Copy", variant = "secondary" }: { text: string; label?: string; variant?: "primary" | "secondary" | "ghost" }) {
  const [msg, setMsg] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Copied to clipboard.");
    } catch {
      setMsg("Copy is not available here — select the text and copy it manually.");
    }
  }
  return (
    <span className="inline-flex flex-col items-start">
      <Button type="button" variant={variant} onClick={copy}>{label}</Button>
      <LiveRegion message={msg} />
      {msg ? <span className="text-xs text-muted" aria-hidden="true">{msg}</span> : null}
    </span>
  );
}
