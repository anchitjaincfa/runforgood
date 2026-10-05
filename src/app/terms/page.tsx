import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/contract/routes";
import { PageHeader } from "@/components/system";
import { DocSection, JsonLd, breadcrumbJsonLd } from "@/components/content";

export const metadata: Metadata = { title: "Terms", description: "Plain-language terms for using the Run for Good demo.", robots: { index: false, follow: false } };

export default function TermsPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: ROUTES.home() }, { name: "Terms", path: ROUTES.terms() }])} />
      <PageHeader title="Terms of use" subtitle="Last updated 2026-10-05. This is a demo document written in plain language. It is not legal advice and has not been reviewed by a lawyer." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Terms" }]} />
      <div className="mx-auto max-w-3xl space-y-8 px-4 pb-12">
        <DocSection id="demo" heading="This is a demo"><p>Run for Good is a prototype. All charities are fictional, data is illustrative, and nothing here is an offer to sell or hold a race entry. Do not rely on it to make a real decision.</p></DocSection>
        <DocSection id="what" heading="What the service does"><p>It is an independent directory that shows public information about charity race places and labels how well each listing has been checked. We do not sell bibs, hold places, take payments or handle donations. You apply with the charity directly.</p></DocSection>
        <DocSection id="notaffiliated" heading="Not official"><p>We are not affiliated with, endorsed by or acting for any race, race organiser or charity.</p></DocSection>
        <DocSection id="accuracy" heading="Accuracy"><p>We try to label information honestly, but we cannot promise it is complete or current. See the <Link className="underline" href={ROUTES.methodology()}>methodology</Link>. Confirm details with the charity and the official race site before you act.</p></DocSection>
        <DocSection id="use" heading="Using the service"><ul className="list-disc space-y-1 pl-5"><li>Do not submit false reports or someone else&apos;s personal information.</li><li>Do not try to disrupt, scrape at high volume or bypass limits.</li><li>Do not use the service to harass a charity or runner.</li></ul></DocSection>
        <DocSection id="charities" heading="Charities and organisers"><p>People who claim a listing must be authorised to act for that charity. We may hide or remove listings that are wrong, unsafe or disputed.</p></DocSection>
        <DocSection id="liability" heading="Liability"><p>The service is provided as is, without warranties. To the extent the law allows, we are not responsible for losses from decisions you make using demo information, including fees, fundraising commitments or travel.</p></DocSection>
        <DocSection id="changes" heading="Changes and contact"><p>These terms may change. Questions: contact placeholder, <span>hello@runforgood.example</span> (not monitored in this demo). See also the <Link className="underline" href={ROUTES.privacy()}>privacy notice</Link>.</p></DocSection>
      </div>
    </>
  );
}
