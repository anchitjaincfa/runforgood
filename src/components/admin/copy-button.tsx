"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Copies draft text to the clipboard. Nothing is ever sent by the app. */
export function CopyButton({ text, label = "Copy draft" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState("copied"); } catch { setState("failed"); }
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" variant="secondary" onClick={copy}>{label}</Button>
      <span role="status" className="text-xs text-muted">{state === "copied" ? "Copied" : state === "failed" ? "Copy failed: select the text manually" : ""}</span>
    </span>
  );
}
