import { handlePost, optionsResponse } from "@/lib/actions/http";

export async function POST(req: Request) {
  return handlePost(req, "reportOutcome");
}
export function OPTIONS() {
  return optionsResponse(false, "POST, OPTIONS");
}
