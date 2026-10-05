import { handlePost, optionsResponse } from "@/lib/actions/http";

export async function POST(req: Request, ctx: RouteContext<"/api/v1/charity-confirmations/[token]">) {
  const { token } = await ctx.params;
  return handlePost(req, "confirmListingByToken", (b) => ({
    token,
    status: b.status,
    ...(b.inventoryLevel !== undefined ? { inventoryLevel: b.inventoryLevel } : {}),
    ...(b.deadlineAt !== undefined ? { deadlineAt: b.deadlineAt } : {}),
  }));
}
export function OPTIONS() {
  return optionsResponse(false, "POST, OPTIONS");
}
