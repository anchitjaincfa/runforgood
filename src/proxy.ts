import { NextResponse, type NextRequest } from "next/server";

// Next 16: proxy.ts (Node runtime), not middleware.ts. Adds request id + demo noindex header.
export function proxy(request: NextRequest) {
  const res = NextResponse.next();
  res.headers.set("x-request-id", crypto.randomUUID());
  res.headers.set("x-robots-tag", "noindex, nofollow");
  res.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  res.headers.set("x-content-type-options", "nosniff");
  void request;
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
