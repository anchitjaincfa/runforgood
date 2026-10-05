import type { Metadata } from "next";
import { call } from "@/lib/repos";
import { ROUTES } from "@/contract/routes";
import { PageHeader, ErrorState, EmptyState } from "@/components/system";
import { GuideArticle, JsonLd, breadcrumbJsonLd, faqJsonLd } from "@/components/content";

export async function generateMetadata(props: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const res = await call("getGuide", { slug });
  if (!res.ok) return { title: "Guide not found", robots: { index: false, follow: false } };
  return { title: res.data.title, description: res.data.description, robots: { index: false, follow: false } }; // demo build: noindex
}

export default async function GuidePage(props: PageProps<"/guides/[slug]">) {
  const { slug } = await props.params;
  const [res, all] = await Promise.all([call("getGuide", { slug }), call("listGuides", {})]);
  if (!res.ok) {
    if (res.error.code === "NOT_FOUND") return <EmptyState title="Guide not found" body="That guide does not exist. Try the guides index." />;
    return <ErrorState error={res.error} />;
  }
  const guide = res.data;
  const others = all.ok ? all.data.filter((g) => g.slug !== guide.slug && g.topic !== "race-guide") : [];
  const related = others.slice(0, 3);
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: ROUTES.home() }, { name: "Guides", path: ROUTES.guides() }, { name: guide.title, path: ROUTES.guide(guide.slug) }])} />
      {guide.faq.length ? <JsonLd data={faqJsonLd(guide.faq)} /> : null}
      <PageHeader title={guide.title} subtitle={guide.description} breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Guides", href: ROUTES.guides() }, { label: guide.title }]} />
      <GuideArticle guide={guide} related={related} />
    </>
  );
}
