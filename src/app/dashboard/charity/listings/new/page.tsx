import type { Metadata } from "next";
import { SectionHeading } from "@/components/system";
import { call } from "@/lib/repos";
import { ROUTES } from "@/contract/routes";
import { Breadcrumbs } from "@/components/system";
import { ErrorView } from "@/components/charity/guard";
import { ListingForm } from "@/components/charity/listing-form";
import { eventOptions } from "@/components/charity/logic";

export const metadata: Metadata = { title: "New listing" };

export default async function NewListingPage() {
  const me = await call("getMyCharity", {});
  if (!me.ok) return <ErrorView error={me.error} />;
  const races = await call("listRaces", {});
  if (!races.ok) return <ErrorView error={races.error} />;
  const events = eventOptions(races.data);
  return (
    <div className="max-w-3xl space-y-4">
      <Breadcrumbs items={[{ label: "My listings", href: ROUTES.dash.listings() }, { label: "New listing" }]} />
      <SectionHeading as="h2" className="text-2xl">Add a listing</SectionHeading>
      <p className="text-sm text-muted">Describe one charity place for one race event. New listings are never marked verified — confirm them yourself from the listings page once published.</p>
      <ListingForm mode="create" initial={{}} events={events} />
    </div>
  );
}
