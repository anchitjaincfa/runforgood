import type { HTMLAttributes } from "react";
import { cn } from "./cn";
export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) { return <div className={cn("rounded-xl border border-border bg-surface p-4", className)} {...p} />; }
export function CardTitle({ className, ...p }: HTMLAttributes<HTMLHeadingElement>) { return <h3 className={cn("text-base font-semibold", className)} {...p} />; }
