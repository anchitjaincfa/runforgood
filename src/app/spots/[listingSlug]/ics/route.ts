import { listingToIcs } from "@/lib/engine";
import { call } from "@/lib/repos";
import { icsResponseParts } from "@/components/discovery/logic";

export async function GET(_req: Request, ctx: { params: Promise<{ listingSlug: string }> }) {
  const { listingSlug } = await ctx.params;
  const res = await call("getListing", { slug: listingSlug });
  const parts = icsResponseParts(listingSlug, res.ok ? res.data : undefined, listingToIcs);
  return new Response(parts.body, { status: parts.status, headers: parts.headers });
}
