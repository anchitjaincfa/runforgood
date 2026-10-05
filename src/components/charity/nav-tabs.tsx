"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { ROUTES } from "@/contract/routes";

export const DASH_TABS = [
  { href: ROUTES.dash.listings(), label: "Listings" },
  { href: ROUTES.dash.inquiries(), label: "Inquiries" },
  { href: ROUTES.dash.analytics(), label: "Analytics" },
  { href: ROUTES.dash.embed(), label: "Embed" },
  { href: ROUTES.dash.import(), label: "Import" },
] as const;

export function DashboardTabs() {
  const path = usePathname() ?? "";
  return (
    <nav aria-label="Charity workspace" className="overflow-x-auto border-b border-border">
      <ul className="mx-auto flex max-w-6xl gap-1 px-4">
        {DASH_TABS.map((t) => {
          const active = path === t.href || path.startsWith(`${t.href}/`);
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium", active ? "border-primary text-foreground" : "border-transparent text-muted hover:text-foreground")}>{t.label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
