import type { ListingSummary } from "@/contract/read-models";
import { listingsToIcs, listingsToRss } from "@/lib/engine";

export const FEED_CACHE_CONTROL = "public, max-age=300, s-maxage=900, stale-while-revalidate=3600";
export const EMPTY_NOTE = "This feed is empty on purpose: demo listings are excluded, and this build only contains demo listings.";

/** RSS body. When there are no items, an XML comment explains why (still well-formed). */
export function rssBody(listings: ListingSummary[], baseUrl: string, now: string): string {
  const xml = listingsToRss(listings, baseUrl, now);
  if (listings.length > 0) return xml;
  const i = xml.indexOf("\n");
  return `${xml.slice(0, i)}\n<!-- ${EMPTY_NOTE} -->${xml.slice(i)}`;
}
/** ICS body (CRLF). Empty calendars carry X-WR-CALDESC (short, so no folding is needed). */
export function icsBody(listings: ListingSummary[], now: string): string {
  const ics = listingsToIcs(listings, now);
  if (listings.length > 0) return ics;
  return ics.replace("CALSCALE:GREGORIAN\r\n", "CALSCALE:GREGORIAN\r\nX-WR-CALNAME:Run for Good spots\r\nX-WR-CALDESC:Demo listings excluded; feed empty in demo.\r\n");
}
