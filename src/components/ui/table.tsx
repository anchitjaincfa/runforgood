import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "./cn";
export function Table({ className, caption, children, ...p }: HTMLAttributes<HTMLTableElement> & { caption?: string }) {
  return <div className="relative w-full max-w-full min-w-0 overflow-x-auto rounded-xl border border-border"><table className={cn("w-full text-sm", className)} {...p}>{caption ? <caption className="sr-only">{caption}</caption> : null}{children}</table></div>;
}
export function Th({ className, ...p }: ThHTMLAttributes<HTMLTableCellElement>) { return <th scope="col" className={cn("bg-surface2 px-3 py-2 text-left font-medium text-muted whitespace-nowrap", className)} {...p} />; }
export function Td({ className, ...p }: TdHTMLAttributes<HTMLTableCellElement>) { return <td className={cn("border-t border-border px-3 py-2 align-top", className)} {...p} />; }
