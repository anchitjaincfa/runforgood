import type { Metadata } from "next";
import Link from "next/link";
import { call } from "@/lib/repos";
import { ROUTES } from "@/contract/routes";
import { PageHeader, ErrorState, EmptyState } from "@/components/system";
import { Card } from "@/components/ui/card";
import { JsonLd, breadcrumbJsonLd, readingMinutes } from "@/components/content";

export const metadata: Metadata = {
  title: "Guides",
  description: "Plain-language guides to charity race places, fundraising minimums, race research, a glossary and FAQ.",
  robots: { index: false, follow: false }, // demo build
};

export default async function GuidesPage() {
  const res = await call("listGuides", {});
  if (!res.ok) return <ErrorState error={res.error} />;
  const guides = res.data;
  const core = guides.filter((g) => g.topic !== "race-guide" || g.slug === "race-guide");
  const races = guides.filter((g) => g.topic === "race-guide" && g.slug !== "race-guide");
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: ROUTES.home() }, { name: "Guides", path: ROUTES.guides() }])} />
      <PageHeader title="Guides" subtitle="Plain-language explainers. General information only: confirm details with the charity and the official race site." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Guides" }]} />
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-12">
        {guides.length === 0 ? <EmptyState title="No guides yet" body="Check back soon." /> : null}
        <section aria-labelledby="g-core" className="space-y-3">
          <h2 id="g-core" className="text-xl font-semibold">Start here</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {core.map((g) => (
              <li key={g.slug}><Card className="h-full space-y-1">
                <h3 className="font-semibold"><Link className="underline-offset-2 hover:underline" href={ROUTES.guide(g.slug)}>{g.title}</Link></h3>
                <p className="text-sm text-muted">{g.description}</p>
                <p className="text-xs text-muted">{readingMinutes(g)} min read. Updated {g.updatedAt}</p>
              </Card></li>
            ))}
          </ul>
        </section>
        {races.length ? (
          <section aria-labelledby="g-races" className="space-y-3">
            <h2 id="g-races" className="text-xl font-semibold">Race guides</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {races.map((g) => <li key={g.slug}><Link className="inline-flex min-h-10 items-center underline-offset-2 hover:underline" href={ROUTES.guide(g.slug)}>{g.title}</Link></li>)}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
