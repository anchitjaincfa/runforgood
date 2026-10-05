import type { Metadata } from "next";
import { SectionHeading } from "@/components/system";
import { call } from "@/lib/repos";
import { ErrorView } from "@/components/charity/guard";
import { ImportPanel } from "@/components/charity/import-panel";
import { ExtractionPanel } from "@/components/charity/extraction-panel";
import { eventOptions } from "@/components/charity/logic";

export const metadata: Metadata = { title: "Import listings" };

export default async function ImportPage() {
  const me = await call("getMyCharity", {});
  if (!me.ok) return <ErrorView error={me.error} />;
  const races = await call("listRaces", {});
  if (!races.ok) return <ErrorView error={races.error} />;
  const events = eventOptions(races.data);
  return (
    <div className="max-w-4xl space-y-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Import listings</h1>
        <p className="text-sm text-muted">Bring in many places at once from a spreadsheet, or pull candidate details from one of your official pages. Either way, you review everything before it is created.</p>
        {events.length ? <details className="text-sm"><summary className="cursor-pointer underline">Show event ids for the eventId column</summary><ul className="mt-2 space-y-0.5 text-xs">{events.map((e) => <li key={e.id}><code>{e.id}</code> — {e.label}</li>)}</ul></details> : null}
      </div>
      <section aria-labelledby="csv-h" className="space-y-3"><SectionHeading id="csv-h" className="text-xl">CSV bulk import</SectionHeading><ImportPanel sampleEventId={events[0]?.id} /></section>
      <section aria-labelledby="ai-h" className="space-y-3"><SectionHeading id="ai-h" className="text-xl">Assisted extraction from a URL</SectionHeading><ExtractionPanel events={events} /></section>
    </div>
  );
}
