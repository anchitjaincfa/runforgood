import type { ReactNode } from "react";
import { cn } from "./cn";
type Tone = "info" | "warn" | "bad" | "ok";
const T: Record<Tone, string> = { info: "bg-infobg text-info", warn: "bg-warnbg text-warn", bad: "bg-badbg text-bad", ok: "bg-okbg text-ok" };
export function Banner({ tone = "info", children, className, role }: { tone?: Tone; children: ReactNode; className?: string; role?: "status" | "alert" }) {
  return <div role={role ?? (tone === "bad" ? "alert" : "status")} className={cn("rounded-lg px-4 py-3 text-sm", T[tone], className)}>{children}</div>;
}
/** Shown after any simulated preview mutation (meta.simulated === true). */
export function PreviewNotSubmitted() { return <Banner tone="warn">Preview — not submitted. This demo validates your input but does not store it.</Banner>; }
