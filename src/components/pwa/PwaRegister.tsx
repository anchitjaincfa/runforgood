"use client";
import { useEffect } from "react";

/** Registers /sw.js in production only. Failures are swallowed: the site works without a service worker. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    try {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    } catch {
      /* ignore */
    }
  }, []);
  return null;
}
