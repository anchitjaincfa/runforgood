import { handlePost, optionsResponse } from "@/lib/actions/http";

export async function POST(req: Request) {
  return handlePost(req, "reportListing");
}
export function OPTIONS() {
  return optionsResponse(false, "POST, OPTIONS");
}
