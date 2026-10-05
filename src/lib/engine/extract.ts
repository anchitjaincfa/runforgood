import type { ExtractionField } from "@/contract";

export const MAX_HTML_CHARS = 500_000;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const CUR: Record<string, string> = { "$": "USD", "£": "GBP", "€": "EUR" };

function stripHtml(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&pound;/gi, "£").replace(/&euro;/gi, "€")
    .replace(/\s+/g, " ")
    .trim();
}

function excerptAround(text: string, start: number, end: number): string {
  const pad = Math.max(0, Math.floor((160 - (end - start)) / 2));
  let s = Math.max(0, start - pad);
  let e = Math.min(text.length, end + pad);
  if (e - s > 160) e = s + 160;
  if (e - s < 160 && s > 0) s = Math.max(0, e - 160);
  return text.slice(s, e).trim();
}

/** Text around a match, clipped at sentence boundaries so a keyword in the neighbouring sentence does not count. */
function sentenceWindow(text: string, start: number, end: number): string {
  let before = text.slice(Math.max(0, start - 80), start);
  const cut = Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? "));
  if (cut >= 0) before = before.slice(cut + 2);
  let after = text.slice(end, Math.min(text.length, end + 80));
  const m = /[.!?]\s/.exec(after);
  if (m) after = after.slice(0, m.index);
  return `${before}${text.slice(start, end)}${after}`;
}

function pad2(n: number) { return String(n).padStart(2, "0"); }

function validIso(y: number, m: number, d: number): string | undefined {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad2(m)}-${pad2(d)}` : undefined;
}

/**
 * Deterministic, no network. Finds candidate fields with an excerpt and a heuristic confidence (0-1).
 * Output is a SUGGESTION for human review: it never claims verification. Input is capped at 500KB.
 * Field values: minimum -> "<minor> <CUR>" (e.g. "250000 USD"), deadline -> "YYYY-MM-DD", apply_url -> absolute https URL.
 */
export function extractFieldsFromHtml(html: string, sourceUrl: string): ExtractionField[] {
  const capped = html.length > MAX_HTML_CHARS ? html.slice(0, MAX_HTML_CHARS) : html;
  const text = stripHtml(capped);
  const out: ExtractionField[] = [];

  // minimum
  const seenMin = new Set<string>();
  const moneyRe = /([$£€])\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?/g;
  let m: RegExpExecArray | null;
  while ((m = moneyRe.exec(text)) !== null && out.length < 200) {
    const start = m.index, end = start + m[0].length;
    const around = sentenceWindow(text, start, end).toLowerCase();
    const strong = /minimum/.test(around);
    const weak = /raise|fundrais/.test(around);
    if (!strong && !weak) continue;
    const minor = Number(m[2].replace(/,/g, "")) * 100 + (m[3] ? Number(m[3]) : 0);
    const value = `${minor} ${CUR[m[1]]}`;
    if (seenMin.has(value) || seenMin.size >= 3) continue;
    seenMin.add(value);
    out.push({ field: "minimum", value, excerpt: excerptAround(text, start, end), confidence: Math.min(0.9, (strong ? 0.6 : 0.4) + (strong && weak ? 0.1 : 0)) });
  }

  // deadline
  const seenDl = new Set<string>();
  const dateRes: { re: RegExp; f: (g: RegExpExecArray) => string | undefined }[] = [
    { re: /\b(\d{4})-(\d{2})-(\d{2})\b/g, f: (g) => validIso(+g[1], +g[2], +g[3]) },
    { re: /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g, f: (g) => { const mo = MONTHS[g[1].toLowerCase()]; return mo ? validIso(+g[3], mo, +g[2]) : undefined; } },
    { re: /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/g, f: (g) => { const mo = MONTHS[g[2].toLowerCase()]; return mo ? validIso(+g[3], mo, +g[1]) : undefined; } },
  ];
  for (const { re, f } of dateRes) {
    let d: RegExpExecArray | null;
    while ((d = re.exec(text)) !== null) {
      const iso = f(d);
      if (!iso || seenDl.has(iso) || seenDl.size >= 3) continue;
      const before = text.slice(Math.max(0, d.index - 80), d.index + d[0].length).toLowerCase();
      if (!/deadline|apply by|applications? (?:close|due)|closes?|due by/.test(before)) continue;
      seenDl.add(iso);
      out.push({ field: "deadline", value: iso, excerpt: excerptAround(text, d.index, d.index + d[0].length), confidence: /deadline|apply by/.test(before) ? 0.6 : 0.45 });
    }
  }

  // apply links (https only)
  const seenUrl = new Set<string>();
  const hrefRe = /href\s*=\s*["']([^"']+)["']/gi;
  let h: RegExpExecArray | null;
  while ((h = hrefRe.exec(capped)) !== null && seenUrl.size < 3) {
    let url: URL;
    try { url = new URL(h[1].replace(/&amp;/g, "&"), sourceUrl); } catch { continue; }
    if (url.protocol !== "https:") continue;
    const s = url.href;
    if (!/apply|register|application/i.test(s) || seenUrl.has(s)) continue;
    seenUrl.add(s);
    out.push({ field: "apply_url", value: s, excerpt: h[0].slice(0, 160), confidence: /apply/i.test(url.pathname + url.search) ? 0.5 : 0.4 });
  }
  return out;
}
