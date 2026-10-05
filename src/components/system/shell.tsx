// W4 owns this file. Server components, no props. Keep export names stable.
import Link from "next/link";
import { ROUTES } from "@/contract/routes";
import { getRuntime } from "@/lib/env";
import { DesktopNav, MobileNav, type NavItem } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export function ModeBanner() {
  const rt = getRuntime();
  if (rt.mode === "live" && rt.writeCapable) return null;
  return (
    <div role="status" className="bg-warnbg text-warn text-sm px-4 py-2 text-center">
      Demo build — all charities and listings are fictional or illustrative. Confirm everything on the official race and charity sites. No payments, no real applications.
      {rt.writeCapable ? "" : " Changes you make here are previews and are not saved."}
    </div>
  );
}

const NAV: NavItem[] = [
  { href: ROUTES.spots(), label: "Spots" }, { href: ROUTES.races(), label: "Races" }, { href: ROUTES.charities(), label: "Charities" },
  { href: ROUTES.spotFinder(), label: "Spot Finder" }, { href: ROUTES.guides(), label: "Guides" },
];

export function SiteHeader() {
  return (
    <header className="relative border-b border-border bg-surface">
      <nav aria-label="Primary" className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
        <Link href={ROUTES.home()} className="mr-2 inline-flex min-h-10 items-center font-semibold text-brand">Run for Good</Link>
        <DesktopNav items={NAV} />
        <div className="ml-auto flex items-center gap-1">
          <Link href={ROUTES.saved()} className="hidden min-h-10 items-center rounded-lg px-3 text-sm hover:bg-surface2 md:inline-flex">Saved</Link>
          <Link href={ROUTES.charityClaim()} className="hidden min-h-10 items-center rounded-lg px-3 text-sm hover:bg-surface2 md:inline-flex">For charities</Link>
          <ThemeToggle />
          <MobileNav items={[...NAV, { href: ROUTES.saved(), label: "Saved" }, { href: ROUTES.charityClaim(), label: "For charities" }]} />
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  const links: [string, string][] = [[ROUTES.methodology(), "Methodology"], [ROUTES.terms(), "Terms"], [ROUTES.privacy(), "Privacy"], [ROUTES.report(), "Report a problem"], [ROUTES.admin.root(), "Admin"]];
  return (
    <footer className="border-t border-border bg-surface2 text-sm text-muted">
      <div className="mx-auto max-w-6xl space-y-2 px-4 py-6">
        <nav aria-label="Footer"><ul className="flex flex-wrap gap-x-2">{links.map(([h, l]) => <li key={h}><Link href={h} className="inline-flex min-h-10 items-center px-2 hover:underline">{l}</Link></li>)}</ul></nav>
        <p>Run for Good is an independent, unofficial directory. We are not affiliated with any race or charity and never sell or transfer bibs.</p>
        <p>Disclosure: this is a demo build. All charities are fictional and all data is illustrative. Always confirm minimums, deadlines and policies on the official race and charity sites before applying or fundraising.</p>
      </div>
    </footer>
  );
}
