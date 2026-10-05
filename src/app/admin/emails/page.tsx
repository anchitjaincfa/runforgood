import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { PageHeader, SectionHeading } from "@/components/system";
import { OpError, RowTh } from "@/components/admin";
import { EMAIL_POLICY, EMAIL_TEMPLATES } from "@/contract/email";
import { EMAIL_CATEGORY } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Email previews" };

export default async function AdminEmailsPage() {
  const previews = await Promise.all(EMAIL_TEMPLATES.map(async (t) => ({ t, res: await call("adminPreviewEmail", { template: t.id }) })));
  return (
    <>
      <PageHeader title="Email previews" breadcrumbs={[{ label: "Admin", href: ROUTES.admin.root() }, { label: "Emails" }]}
        subtitle="Every template, grouped by category. Previews are rendered in a sandboxed frame and nothing is ever sent from this page." />
      <div className="space-y-8 px-4 pb-10">
        <section aria-labelledby="pol-h" className="space-y-3">
          <SectionHeading id="pol-h">Category policy</SectionHeading>
          <Table caption="Email category policy rules">
            <thead><tr><Th className="sticky left-0">Category</Th><Th>Consent</Th><Th>Suppression</Th><Th>Global suppression</Th><Th>Retention</Th><Th>Auto-send</Th><Th>Sender</Th></tr></thead>
            <tbody>
              {EMAIL_CATEGORY.map((c) => {
                const p = EMAIL_POLICY[c];
                return (
                  <tr key={c}><RowTh>{c.replace(/_/g, " ")}</RowTh><Td>{p.requiresConfirmedConsent ? "confirmed consent required" : "not required"}</Td><Td>{p.suppression}</Td>
                    <Td>{p.honorsGlobalSuppression ? "honoured" : "not applied"}</Td><Td>{p.retentionDays} days</Td>
                    <Td>{p.autoSend ? <Badge tone="info">automatic</Badge> : <Badge tone="warn">draft only</Badge>}</Td><Td className="text-xs">{p.sender}</Td></tr>
                );
              })}
            </tbody>
          </Table>
        </section>
        {EMAIL_CATEGORY.map((cat) => {
          const items = previews.filter((p) => p.t.category === cat);
          if (!items.length) return null;
          return (
            <section key={cat} aria-labelledby={`cat-${cat}`} className="space-y-3">
              <SectionHeading id={`cat-${cat}`}>{cat.replace(/_/g, " ")}</SectionHeading>
              <div className="grid gap-4 lg:grid-cols-2">
                {items.map(({ t, res }) => (
                  <article key={t.id} className="space-y-2 rounded-xl border border-border bg-surface p-4">
                    <h3 className="font-semibold">{t.id}</h3>
                    {!res.ok ? <OpError error={res.error} /> : (
                      <>
                        <p className="text-sm"><span className="font-medium">Subject:</span> {res.data.subject}</p>
                        <details><summary className="min-h-6 cursor-pointer text-sm underline">Plain text</summary><pre className="mt-1 whitespace-pre-wrap rounded-lg bg-surface2 p-2 text-xs">{res.data.text}</pre></details>
                        <iframe title={`HTML preview of ${t.id}`} sandbox="" srcDoc={res.data.html} className="h-40 w-full rounded-lg border border-border bg-white" />
                      </>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
