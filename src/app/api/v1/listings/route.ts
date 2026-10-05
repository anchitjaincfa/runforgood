import { parseListingQuery } from "@/lib/engine";
import { handle, optionsResponse } from "@/lib/actions/http";

export async function GET(req: Request) {
  const q = parseListingQuery(new URL(req.url).searchParams);
  return handle("searchListings", q, undefined, { publicRead: true });
}
export function OPTIONS() {
  return optionsResponse(true);
}
