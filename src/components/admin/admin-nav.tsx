import type { Role } from "@/contract/enums";
import { NavLink } from "@/components/system/nav";
import { ADMIN_NAV, roleBannerText } from "./logic";

/** Sidebar on md+, disclosure (details) on small screens. Both render real links. */
export function AdminNav({ role }: { role: Role }) {
  const items = ADMIN_NAV.map((i) => ({ href: i.href, label: i.adminOnly && role !== "admin" ? `${i.label} (admin only)` : i.label }));
  const list = <ul className="space-y-0.5">{items.map((i) => <li key={i.href}><NavLink {...i} block /></li>)}</ul>;
  return (
    <aside className="md:w-56 md:shrink-0">
      <nav aria-label="Admin sections">
        <details className="rounded-xl border border-border bg-surface p-2 md:hidden">
          <summary className="min-h-10 cursor-pointer px-2 py-2 text-sm font-medium">Admin menu</summary>
          {list}
        </details>
        <div className="hidden rounded-xl border border-border bg-surface p-2 md:block">{list}</div>
      </nav>
      <p className="mt-3 rounded-lg bg-infobg px-3 py-2 text-xs text-info">{roleBannerText(role)}</p>
    </aside>
  );
}
