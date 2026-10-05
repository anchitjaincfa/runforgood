import type { Metadata } from "next";
import { call } from "@/lib/repos";
import { ErrorView } from "@/components/charity/guard";
import { InquiryInbox } from "@/components/charity/inquiry-inbox";

export const metadata: Metadata = { title: "Inquiries" };

export default async function InquiriesPage() {
  const [inq, tpl, charity] = await Promise.all([call("listInquiries", { limit: 50 }), call("listTemplates", {}), call("getMyCharity", {})]);
  if (!inq.ok) return <ErrorView error={inq.error} />;
  if (!tpl.ok) return <ErrorView error={tpl.error} />;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Inquiries</h1>
      <InquiryInbox inquiries={inq.data.items} templates={tpl.data} charityName={charity.ok ? charity.data.name : "Your charity"} />
    </div>
  );
}
