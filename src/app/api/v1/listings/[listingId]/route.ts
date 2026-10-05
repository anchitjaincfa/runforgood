import { handle, optionsResponse, resolveListingSlug } from "@/lib/actions/http";

export async function GET(_req: Request, ctx: RouteContext<"/api/v1/listings/[listingId]">) {
  const { listingId } = await ctx.params;
  return handle("getListing", { slug: resolveListingSlug(listingId) }, undefined, { publicRead: true });
}
export function OPTIONS() {
  return optionsResponse(true);
}
