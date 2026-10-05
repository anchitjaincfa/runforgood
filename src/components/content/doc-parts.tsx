import Link from "next/link";
import type { ReactNode } from "react";
import type { GuideView } from "@/contract/read-models";
import { ROUTES } from "@/contract/routes";
import { parseDefinitions, readingMinutes, tocFor, type TocItem } from "./logic";

export function Toc({ items }: { items: TocItem[] }) {
  return (
    <nav aria-label="On this page" className="rounded-xl border border-border bg-surface p-4 text-sm">
      <p className="mb-2 font-semibold">On this page</p>
      <ol className="list-decimal space-y-1 pl-5">
        {items.map((i) => <li key={i.id}><a href={`#${i.id}`} className="underline-offset-2 hover:underline">{i.label}</a></li>)}
      </ol>
    </nav>
  );
}

export function DocSection({ id, heading, children }: { id: string; heading: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 space-y-2">
      <h2 id={`${id}-h`} className="text-xl font-semibold">{heading}</h2>
      <div className="space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}

export function GuideArticle({ guide, related }: { guide: GuideView; related: GuideView[] }) {
  const toc = tocFor(guide);
  const isGlossary = guide.topic === "glossary";
  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 pb-12">
      <p className="text-sm text-muted">{readingMinutes(guide)} min read. Last updated {guide.updatedAt}. General information only.</p>
      <Toc items={toc} />
      {guide.sections.map((s, i) => (
        <DocSection key={toc[i]?.id ?? s.heading} id={toc[i]?.id ?? s.heading} heading={s.heading}>
          {isGlossary ? (
            <dl className="space-y-3">{parseDefinitions(s.body).map((d) => <div key={d.term}><dt className="font-medium">{d.term}</dt><dd className="text-muted">{d.def}</dd></div>)}</dl>
          ) : <p className="whitespace-pre-line">{s.body}</p>}
        </DocSection>
      ))}
      {guide.faq.length ? (
        <DocSection id="questions" heading="Questions and answers">
          <dl className="space-y-4">{guide.faq.map((f) => <div key={f.q}><dt className="font-medium">{f.q}</dt><dd className="text-muted">{f.a}</dd></div>)}</dl>
        </DocSection>
      ) : null}
      <aside aria-label="Related" className="rounded-xl border border-border bg-surface2 p-4 text-sm">
        <p className="mb-2 font-semibold">Related</p>
        <ul className="space-y-1">
          {related.map((g) => <li key={g.slug}><Link className="underline-offset-2 hover:underline" href={ROUTES.guide(g.slug)}>{g.title}</Link></li>)}
          <li><Link className="underline-offset-2 hover:underline" href={ROUTES.methodology()}>How listings are labelled (methodology)</Link></li>
          <li><Link className="underline-offset-2 hover:underline" href={ROUTES.spots()}>Browse the board</Link></li>
        </ul>
      </aside>
    </article>
  );
}
