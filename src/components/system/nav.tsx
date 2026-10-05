"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { isActivePath } from "./logic";

export type NavItem = { href: string; label: string };

export function NavLink({ href, label, onNavigate, block }: NavItem & { onNavigate?: () => void; block?: boolean }) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href);
  return (
    <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
      className={cn("inline-flex min-h-10 items-center rounded-lg px-3 text-sm hover:bg-surface2", block && "w-full", active && "font-semibold underline underline-offset-4")}>
      {label}
    </Link>
  );
}

export function DesktopNav({ items }: { items: NavItem[] }) {
  return <ul className="hidden items-center gap-1 md:flex">{items.map((i) => <li key={i.href}><NavLink {...i} /></li>)}</ul>;
}

/** Disclosure menu for small screens. Escape closes and returns focus to the button. */
export function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className="md:hidden">
      <button ref={btn} type="button" aria-expanded={open} aria-controls="mobile-nav-panel" onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-surface2">
        <span aria-hidden="true">{open ? "✕" : "☰"}</span><span>Menu</span>
      </button>
      <ul id="mobile-nav-panel" hidden={!open} className="absolute inset-x-0 top-full z-30 space-y-1 border-b border-border bg-surface p-3 shadow-sm">
        {items.map((i) => <li key={i.href}><NavLink {...i} block onNavigate={() => setOpen(false)} /></li>)}
      </ul>
    </div>
  );
}
