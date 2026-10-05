import type { Metadata } from "next";
import { Banner } from "@/components/ui/banner";
import { call } from "@/lib/repos";
import { ErrorView } from "@/components/charity/guard";
import { EmbedConfigurator } from "@/components/charity/embed-config";

export const metadata: Metadata = { title: "Embed widget" };

export default async function EmbedConfigPage() {
  const res = await call("getEmbedConfig", {});
  if (!res.ok) return <ErrorView error={res.error} />;
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "https://runforgood.example";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Embed your places on your own site</h1>
      <Banner tone="info">The widget is a small iframe that lists your current places with their trust labels. It is flagged as a demo while this is a demo build.</Banner>
      <EmbedConfigurator origin={origin} slug={res.data.charitySlug} initialTheme={res.data.theme} initialMax={res.data.maxItems} />
    </div>
  );
}
