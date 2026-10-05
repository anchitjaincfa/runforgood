import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const V: Record<Variant, string> = {
  primary: "bg-primary text-primaryfg hover:opacity-90",
  secondary: "bg-surface border border-border text-foreground hover:bg-surface2",
  ghost: "text-foreground hover:bg-surface2",
  danger: "bg-bad text-white hover:opacity-90",
};
const base = "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50 disabled:pointer-events-none min-h-10";
export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={cn(base, V[variant], className)} {...p} />;
}
export function ButtonLink({ href, variant = "primary", className, children, external }: { href: string; variant?: Variant; className?: string; children: ReactNode; external?: boolean }) {
  if (external) return <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={cn(base, V[variant], className)}>{children}</a>;
  return <Link href={href} className={cn(base, V[variant], className)}>{children}</Link>;
}
