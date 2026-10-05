import type { Iso, ListingSummary } from "@/contract";

const CRLF = "\r\n";

/** RFC5545 TEXT escaping. */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}
/** Fold content lines at 75 octets (counted in UTF-8 bytes, never splitting a code point). */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > limit) { out.push(cur); cur = ""; bytes = 0; limit = 74; }
    cur += ch;
    bytes += b;
  }
  if (cur) out.push(cur);
  return out.join(CRLF + " ");
}
function icsDate(iso: Iso): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}
function vevent(l: ListingSummary, stamp: Iso): string[] {
  if (!l.deadlineAt) return [];
  const start = new Date(l.deadlineAt);
  const end = new Date(start.getTime() + 30 * 60_000);
  const title = `${l.isDemo ? "[Demo] " : ""}Application deadline: ${l.race.name} ${l.race.year} (${l.charity.name})`;
  return [
    "BEGIN:VEVENT",
    `UID:${l.id}@runforgood.example`,
    `DTSTAMP:${icsDate(stamp)}`,
    `DTSTART:${icsDate(start.toISOString())}`,
    `DTEND:${icsDate(end.toISOString())}`,
    `SUMMARY:${icsEscape(title)}`,
    `DESCRIPTION:${icsEscape(`${l.trust.label}. Confirm the deadline with the charity before relying on it.`)}`,
    "END:VEVENT",
  ];
}
function calendar(events: string[][]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Run for Good//Charity spots//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...events.flat(), "END:VCALENDAR"];
  return lines.map(fold).join(CRLF) + CRLF;
}

/** Single-listing calendar. DTSTAMP = last confirmation (or the deadline) since this signature carries no `now`. */
export function listingToIcs(l: ListingSummary): string {
  return calendar([vevent(l, l.trust.lastConfirmedAt ?? l.deadlineAt ?? "1970-01-01T00:00:00.000Z")]);
}
export function listingsToIcs(ls: ListingSummary[], now: Iso): string {
  return calendar(ls.map((l) => vevent(l, now)));
}

export function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function listingsToRss(ls: ListingSummary[], baseUrl: string, now: Iso): string {
  const base = baseUrl.replace(/\/+$/, "");
  const items = ls.map((l) => {
    const link = `${base}/spots/${l.slug}`;
    const when = l.trust.lastConfirmedAt ?? l.deadlineAt ?? now;
    return [
      "    <item>",
      `      <title>${xmlEscape(`${l.race.name} ${l.race.year} — ${l.charity.name}`)}</title>`,
      `      <link>${xmlEscape(link)}</link>`,
      `      <guid isPermaLink="false">${xmlEscape(`${l.id}@runforgood.example`)}</guid>`,
      `      <pubDate>${new Date(when).toUTCString()}</pubDate>`,
      `      <description>${xmlEscape(l.trust.label)}</description>`,
      "    </item>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>Run for Good: charity marathon spots</title>",
    `    <link>${xmlEscape(base)}</link>`,
    "    <description>Open charity race spots with trust labels. Demo data is flagged.</description>",
    `    <lastBuildDate>${new Date(now).toUTCString()}</lastBuildDate>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
