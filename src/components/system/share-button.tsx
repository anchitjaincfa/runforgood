"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LiveRegion } from "./live-region";

export function ShareButton({ title, text, url, className }: { title: string; text?: string; url?: string; className?: string }) {
  const [msg, setMsg] = useState("");
  async function onClick() {
    const href = new URL(url ?? window.location.href, window.location.origin).toString();
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, ...(text ? { text } : {}), url: href });
        setMsg("Shared.");
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(href);
      setMsg("Link copied to clipboard.");
    } catch {
      setMsg("Could not copy automatically. Copy the link from your address bar.");
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" variant="secondary" className={className} onClick={onClick}>Share</Button>
      <span className="text-xs text-muted" aria-hidden={msg ? undefined : true}>{msg}</span>
      <LiveRegion message={msg} />
    </span>
  );
}
