import { call } from "@/lib/repos";
import { FEED_CACHE_CONTROL, rssBody, SITE_URL } from "@/components/content";

export async function GET(): Promise<Response> {
  const res = await call("getFeedListings", {});
  if (!res.ok) return new Response("Feed temporarily unavailable", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  const body = rssBody(res.data.map((i) => i.listing), SITE_URL, new Date().toISOString());
  return new Response(body, { status: 200, headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": FEED_CACHE_CONTROL } });
}
