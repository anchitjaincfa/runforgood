import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/contract/routes";
import { PageHeader } from "@/components/system";
import { COOKIES, DocSection, JsonLd, breadcrumbJsonLd, retentionRows } from "@/components/content";

export const metadata: Metadata = { title: "Privacy", description: "What data the Run for Good demo collects, how long it is kept and your choices.", robots: { index: false, follow: false } };

export default function PrivacyPage() {
  const rows = retentionRows();
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: ROUTES.home() }, { name: "Privacy", path: ROUTES.privacy() }])} />
      <PageHeader title="Privacy notice" subtitle="Last updated 2026-10-05. A plain-language demo document. It is a demo, not legal advice." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Privacy" }]} />
      <div className="mx-auto max-w-3xl space-y-8 px-4 pb-12">
        <DocSection id="demo" heading="This is a demo"><p>In this build, emails go to a sink and nothing you submit is sent to a real charity. The practices below describe how a live version is intended to work.</p></DocSection>
        <DocSection id="collect" heading="What we collect"><ul className="list-disc space-y-1 pl-5"><li>Alert subscriptions: your email address, your chosen filters and your consent record.</li><li>Inquiries: the details you choose to send to a charity.</li><li>Reports and outcomes you submit.</li><li>Analytics: simple event counts with no names, emails or message text.</li></ul></DocSection>
        <DocSection id="consent" heading="Consent"><p>We only send alert emails after you confirm your address from a link we send. Each email has an unsubscribe link. Inquiries are shared with the charity you choose and with no one else.</p></DocSection>
        <DocSection id="retention" heading="How long we keep data">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
              <caption className="sr-only">Data retention periods</caption>
              <thead><tr className="border-b border-border"><th scope="col" className="py-2 pr-3">Data</th><th scope="col" className="py-2 pr-3">Kept for</th><th scope="col" className="py-2">Notes</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.data} className="border-b border-border align-top"><th scope="row" className="py-2 pr-3 font-medium">{r.data}</th><td className="py-2 pr-3">{r.kept}</td><td className="py-2 text-muted">{r.note}</td></tr>)}</tbody>
            </table>
          </div>
        </DocSection>
        <DocSection id="rights" heading="Your rights"><p>You can export or delete your alert data at any time from the manage link in any alert email, at <code>/alerts/manage/&lt;your token&gt;</code>. Deleting removes your subscription; a short suppression record may remain so we do not email you by mistake.</p></DocSection>
        <DocSection id="cookies" heading="Cookies">
          <ul className="space-y-2">{COOKIES.map((c) => <li key={c.name}><code className="font-mono">{c.name}</code>: {c.purpose} <span className="text-muted">({c.lifetime})</span></li>)}</ul>
          <p>We do not use advertising cookies.</p>
        </DocSection>
        <DocSection id="contact" heading="Contact"><p>Placeholder contact: <span>privacy@runforgood.example</span> (not monitored in this demo). See also the <Link className="underline" href={ROUTES.terms()}>terms</Link>.</p></DocSection>
      </div>
    </>
  );
}
