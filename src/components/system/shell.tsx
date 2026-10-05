// W4 owns this file (starter provided by W0 so root layout compiles). Keep export names stable.
import Link from "next/link";
import { ROUTES } from "@/contract/routes";
import { getRuntime } from "@/lib/env";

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
export function SiteHeader() {
  const links: [string, string][] = [[ROUTES.spots(), "Spots"], [ROUTES.races(), "Races"], [ROUTES.charities(), "Charities"], [ROUTES.spotFinder(), "Spot Finder"], [ROUTES.guides(), "Guides"]];
  return (
    <header className="border-b border-border bg-surface">
      <nav aria-label="Primary" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href={ROUTES.home()} className="font-semibold text-brand">Run for Good</Link>
        <ul className="flex flex-wrap gap-4 text-sm">{links.map(([h, l]) => <li key={h}><Link href={h} className="hover:underline">{l}</Link></li>)}</ul>
        <div className="ml-auto flex gap-4 text-sm"><Link href={ROUTES.saved()} className="hover:underline">Saved</Link><Link href={ROUTES.charityClaim()} className="hover:underline">For charities</Link></div>
      </nav>
    </header>
  );
}
export function SiteFooter() {
  const links: [string, string][] = [[ROUTES.methodology(), "Methodology"], [ROUTES.terms(), "Terms"], [ROUTES.privacy(), "Privacy"], [ROUTES.report(), "Report a problem"], [ROUTES.admin.root(), "Admin"]];
  return (
    <footer className="border-t border-border bg-surface2 text-sm text-muted">
      <div className="mx-auto max-w-6xl px-4 py-6 space-y-2">
        <ul className="flex flex-wrap gap-4">{links.map(([h, l]) => <li key={h}><Link href={h} className="hover:underline">{l}</Link></li>)}</ul>
        <p>Run for Good is an independent, unofficial directory. We are not affiliated with any race or charity and never sell or transfer bibs.</p>
      </div>
    </footer>
  );
}
