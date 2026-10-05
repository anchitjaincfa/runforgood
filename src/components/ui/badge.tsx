import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "brand";
const T: Record<Tone, string> = {
  neutral: "bg-surface2 text-muted", ok: "bg-okbg text-ok", warn: "bg-warnbg text-warn", bad: "bg-badbg text-bad", info: "bg-infobg text-info", brand: "bg-brand text-brandfg",
};
export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return <span title={title} className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", T[tone], className)}>{children}</span>;
}
