import { listingToIcs, isActionableSummary } from "@/lib/engine";
import { call } from "@/lib/repos";
import { icsResponseParts } from "@/components/discovery/logic";

/** Calendar files are never produced for demo rows or for listings that are not currently actionable. */
export async function GET(_req: Request, ctx: { params: Promise<{ listingSlug: string }> }) {
  const { listingSlug } = await ctx.params;
  const res = await call("getListing", { slug: listingSlug });
  const eligible = res.ok && !res.data.isDemo && isActionableSummary(res.data);
  const parts = icsResponseParts(listingSlug, eligible && res.ok ? res.data : undefined, listingToIcs);
  return new Response(parts.body, { status: parts.status, headers: parts.headers });
}
