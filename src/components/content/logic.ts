import type { GuideView } from "@/contract/read-models";
import { EMAIL_POLICY } from "@/contract/email";
import type { EmailCategory } from "@/contract/enums";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://runforgood.example").replace(/\/+$/, "");

export function wordCount(g: GuideView): number {
  const text = [g.title, g.description, ...g.sections.flatMap((s) => [s.heading, s.body]), ...g.faq.flatMap((f) => [f.q, f.a])].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}
export function readingMinutes(g: GuideView): number {
  return Math.max(1, Math.ceil(wordCount(g) / 200));
}
export function slugifyHeading(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";
}
export type TocItem = { id: string; label: string };
export function tocFor(g: GuideView): TocItem[] {
  const seen = new Map<string, number>();
  const items: TocItem[] = g.sections.map((s) => {
    const base = slugifyHeading(s.heading);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { id: n > 1 ? `${base}-${n}` : base, label: s.heading };
  });
  if (g.faq.length) items.push({ id: "questions", label: "Questions and answers" });
  return items;
}
/** Parses "Term: definition" lines (glossary body). */
export function parseDefinitions(body: string): { term: string; def: string }[] {
  return body.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(": ");
    return i > 0 ? { term: l.slice(0, i), def: l.slice(i + 2) } : { term: l, def: "" };
  });
}

export function faqJsonLd(faq: { q: string; a: string }[]) {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}
export function breadcrumbJsonLd(crumbs: { name: string; path: string }[]) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path}` })) };
}
export function organizationJsonLd() {
  return { "@context": "https://schema.org", "@type": "Organization", name: "Run for Good (demo)", url: SITE_URL, description: "Independent demo directory of charity race places. Not affiliated with any race or charity." };
}

const CATEGORY_LABEL: Record<EmailCategory, string> = {
  transactional: "Transactional email records (sign-in links, receipts, confirmations)",
  service: "Service email records (reminders, report outcomes)",
  subscription: "Alert email records (digests you subscribed to)",
  marketing: "Marketing email records",
  manual_outreach: "Manual outreach drafts (charities)",
};
export type RetentionRow = { data: string; kept: string; note: string };
/** Retention table. Outbox rows are generated from EMAIL_POLICY so the page cannot drift from the policy. */
export function retentionRows(): RetentionRow[] {
  const cats = Object.keys(EMAIL_POLICY) as EmailCategory[];
  return [
    { data: "Inquiries to charities", kept: "90 days after the race edition closes", note: "Then deleted or anonymised." },
    { data: "Alert subscriptions", kept: "Until you unsubscribe", note: "Plus a 30 day suppression record so we do not email you again by mistake." },
    { data: "Analytics events", kept: "90 days", note: "No personal information is recorded." },
    ...cats.map((c) => ({ data: CATEGORY_LABEL[c], kept: `${EMAIL_POLICY[c].retentionDays} days`, note: "Outbox record; recipient stored as a hash where possible." })),
  ];
}
export const COOKIES: { name: string; purpose: string; lifetime: string }[] = [
  { name: "rf_sid", purpose: "Anonymous session identifier used for rate limiting and saved items. Not linked to your identity.", lifetime: "Up to 30 days" },
  { name: "rf_preview", purpose: "Holds simulated actions you take in the demo so the pages can show them back to you.", lifetime: "Short-lived" },
  { name: "rf_demo_role", purpose: "Demo only: remembers which demo role you picked on the sign-in page.", lifetime: "Session or short-lived" },
  { name: "rf-theme", purpose: "Remembers your light or dark theme choice.", lifetime: "Persistent preference" },
];
