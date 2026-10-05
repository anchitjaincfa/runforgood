import { EMAIL_POLICY, EMAIL_TEMPLATES } from "@/contract/email";
import type { EmailCategory } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import { alertTokenFor, confirmTokenFor } from "@/lib/repos/tokens";

export type EmailId = (typeof EMAIL_TEMPLATES)[number]["id"];

export type DigestItem = {
  slug: string;
  title: string;
  trustLabel: string;
  reason: string; // why it is in this digest, e.g. "Deadline in 3 days"
  deadlineLabel?: string;
  isDemo: boolean;
};

export type TemplateData = {
  "magic-link": { token: string; expiresMinutes: number };
  "inquiry-receipt": { runnerName: string; listingTitle: string; listingSlug: string };
  "alert-confirm": { alertId: string; summary: string };
  "confirm-listing-request": { charityName: string; listingId: string; listingTitle: string };
  "listing-expiry-reminder": { charityName: string; listingId: string; listingTitle: string; daysSinceConfirmed: number };
  "report-resolution": { listingTitle: string; listingSlug: string; resolution: "resolved" | "dismissed"; note?: string };
  "alert-daily-digest": { alertId: string; day: string; items: DigestItem[] };
  "alert-deadline-digest": { alertId: string; day: string; items: DigestItem[] };
  "outreach-charity-intro": { charityName: string; contactName?: string; raceName: string; senderName: string };
};

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
  category: EmailCategory;
  /** Present for subscription/marketing: headers the transport must add (RFC 8058 one-click). */
  headers?: Record<string, string>;
};

export const SITE_BASE = "https://runforgood.example";
export const ADDRESS_PLACEHOLDER = "Run for Good, [physical mailing address placeholder: set before any live sending]";
export const DEMO_NOTICE = "Run for Good is a demo build. Charities and listings are fictional and illustrative.";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const oneLine = (s: string): string => s.replace(/[\r\n]+/g, " ").trim();
const abs = (path: string): string => SITE_BASE + path;

type Block =
  | { t: "h"; text: string }
  | { t: "p"; text: string }
  | { t: "link"; label: string; url: string }
  | { t: "ul"; items: { text: string; url?: string }[] };

type Spec = { subject: string; blocks: Block[]; unsubscribeAlertId?: string };

export function unsubscribeUrlFor(alertId: string): string {
  return abs(ROUTES.alertManage(alertTokenFor(alertId)));
}

function footerLines(category: EmailCategory, unsubscribeUrl?: string): string[] {
  const p = EMAIL_POLICY[category];
  const lines: string[] = [DEMO_NOTICE];
  if (category === "transactional") lines.push("You are receiving this because of an action you took on Run for Good.");
  else if (category === "service") lines.push("This is a service message about a listing or report. It is not marketing.");
  else if (category === "subscription") lines.push("You are receiving this because you confirmed an alert on Run for Good.");
  else if (category === "marketing") lines.push("You are receiving this because you opted in to news from Run for Good.");
  else lines.push("This is a one-off message. Reply with \"no thanks\" and we will not contact you again.");
  if (unsubscribeUrl && (category === "subscription" || category === "marketing")) {
    lines.push(`Unsubscribe or manage this alert: ${unsubscribeUrl}`);
  }
  lines.push(`Sent by ${p.sender.replace(/[<>]/g, "")}`);
  lines.push(ADDRESS_PLACEHOLDER);
  return lines;
}

function toText(blocks: Block[], footer: string[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.t === "h") out.push(b.text.toUpperCase());
    else if (b.t === "p") out.push(b.text);
    else if (b.t === "link") out.push(`${b.label}: ${b.url}`);
    else out.push(b.items.map((i) => `- ${i.text}${i.url ? `\n  ${i.url}` : ""}`).join("\n"));
  }
  return out.join("\n\n") + "\n\n--\n" + footer.join("\n") + "\n";
}

function toHtml(subject: string, blocks: Block[], footer: string[], unsubscribeUrl?: string): string {
  const body = blocks.map((b) => {
    if (b.t === "h") return `<h1 style="font-size:20px;line-height:1.3;margin:0 0 16px">${escapeHtml(b.text)}</h1>`;
    if (b.t === "p") return `<p style="margin:0 0 16px">${escapeHtml(b.text)}</p>`;
    if (b.t === "link") return `<p style="margin:0 0 16px"><a href="${escapeHtml(b.url)}" style="color:inherit;font-weight:bold;text-decoration:underline">${escapeHtml(b.label)}</a></p>`;
    const lis = b.items.map((i) => `<li style="margin:0 0 12px">${i.url ? `<a href="${escapeHtml(i.url)}" style="color:inherit;text-decoration:underline">${escapeHtml(i.text)}</a>` : escapeHtml(i.text)}</li>`).join("");
    return `<ul style="margin:0 0 16px;padding-left:20px">${lis}</ul>`;
  }).join("\n");
  const foot = footer.map((l) => {
    if (unsubscribeUrl && l.includes(unsubscribeUrl)) {
      return `<p style="margin:0 0 6px"><a href="${escapeHtml(unsubscribeUrl)}" style="color:inherit;text-decoration:underline">Unsubscribe or manage this alert</a></p>`;
    }
    return `<p style="margin:0 0 6px">${escapeHtml(l)}</p>`;
  }).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto">
<main>
${body}
</main>
<footer style="margin-top:24px;padding-top:12px;border-top:1px solid #8884;font-size:13px;opacity:0.85">
${foot}
</footer>
</div></body></html>`;
}

const link = (label: string, url: string): Block => ({ t: "link", label, url });
const digestItems = (items: DigestItem[]): Block => ({
  t: "ul",
  items: items.map((i) => ({
    text: `${i.isDemo ? "[Demo listing] " : ""}${oneLine(i.title)}. ${oneLine(i.trustLabel)}. ${oneLine(i.reason)}${i.deadlineLabel ? `. Deadline: ${oneLine(i.deadlineLabel)}` : ""}`,
    url: abs(ROUTES.spot(i.slug)),
  })),
});

const RENDERERS: { [K in EmailId]: (d: TemplateData[K]) => Spec } = {
  "magic-link": (d) => ({
    subject: "Your Run for Good sign-in link",
    blocks: [
      { t: "h", text: "Sign in to Run for Good" },
      { t: "p", text: `Use the link below to sign in. It expires in ${d.expiresMinutes} minutes and works once.` },
      link("Sign in", abs(`${ROUTES.signIn()}?token=${encodeURIComponent(d.token)}`)),
      { t: "p", text: "If you did not ask for this, ignore this email." },
    ],
  }),
  "inquiry-receipt": (d) => ({
    subject: oneLine(`We received your inquiry about ${d.listingTitle}`),
    blocks: [
      { t: "h", text: `Thanks, ${oneLine(d.runnerName)}` },
      { t: "p", text: `Your inquiry about ${d.listingTitle} was passed to the charity. Run for Good does not guarantee a reply or a spot; the charity decides.` },
      link("View the listing", abs(ROUTES.spot(d.listingSlug))),
    ],
  }),
  "alert-confirm": (d) => ({
    subject: "Confirm your Run for Good alert",
    blocks: [
      { t: "h", text: "Confirm your alert" },
      { t: "p", text: `You asked for alerts matching: ${d.summary}. We only send alerts after you confirm.` },
      link("Confirm this alert", abs(ROUTES.alertConfirm(alertTokenFor(d.alertId)))),
      { t: "p", text: "If this was not you, do nothing and no alerts will be sent." },
    ],
  }),
  "confirm-listing-request": (d) => ({
    subject: oneLine(`Please confirm your listing: ${d.listingTitle}`),
    blocks: [
      { t: "h", text: "Is this spot still available?" },
      { t: "p", text: `${d.charityName} appears on an official partner roster for ${d.listingTitle}. We do not know whether applications are open. One click tells runners the current status.` },
      link("Confirm or update the listing", abs(ROUTES.confirmListing(confirmTokenFor(d.listingId)))),
    ],
  }),
  "listing-expiry-reminder": (d) => ({
    subject: oneLine(`Your listing needs a fresh confirmation: ${d.listingTitle}`),
    blocks: [
      { t: "h", text: "Time to reconfirm" },
      { t: "p", text: `${d.charityName}: ${d.listingTitle} was last confirmed ${d.daysSinceConfirmed} days ago. Listings that go unconfirmed for 30 days are hidden from the default board.` },
      link("Reconfirm the listing", abs(ROUTES.confirmListing(confirmTokenFor(d.listingId)))),
    ],
  }),
  "report-resolution": (d) => ({
    subject: oneLine(`Update on your report about ${d.listingTitle}`),
    blocks: [
      { t: "h", text: d.resolution === "resolved" ? "Your report was resolved" : "Your report was reviewed" },
      { t: "p", text: d.resolution === "resolved" ? `Thank you. We acted on your report about ${d.listingTitle}.` : `We reviewed your report about ${d.listingTitle} and made no change.` },
      ...(d.note ? [{ t: "p", text: `Moderator note: ${d.note}` } as Block] : []),
      link("View the listing", abs(ROUTES.spot(d.listingSlug))),
    ],
  }),
  "alert-daily-digest": (d) => ({
    subject: `Run for Good daily digest: ${d.items.length} update${d.items.length === 1 ? "" : "s"}`,
    unsubscribeAlertId: d.alertId,
    blocks: [
      { t: "h", text: `Your digest for ${d.day}` },
      { t: "p", text: "Listings matching your alert whose trust status changed or whose deadline is within 7 days. Roster-only partners are never shown here because their availability is unknown." },
      digestItems(d.items),
      link("Open the live board", abs(ROUTES.spots())),
    ],
  }),
  "alert-deadline-digest": (d) => ({
    subject: `Closing soon: ${d.items.length} deadline${d.items.length === 1 ? "" : "s"} within 7 days`,
    unsubscribeAlertId: d.alertId,
    blocks: [
      { t: "h", text: `Deadlines this week (${d.day})` },
      digestItems(d.items),
      link("Open the live board", abs(ROUTES.spots())),
    ],
  }),
  "outreach-charity-intro": (d) => ({
    subject: oneLine(`Listing ${d.charityName}'s ${d.raceName} spots on Run for Good`),
    blocks: [
      { t: "p", text: `Hello${d.contactName ? ` ${oneLine(d.contactName)}` : ""},` },
      { t: "p", text: `Run for Good is a free board of open charity marathon spots. We noticed ${d.charityName} is listed as a ${d.raceName} partner, and we would like to show runners your current availability, if you want that. Nothing is published as confirmed unless you confirm it.` },
      link("About Run for Good", abs(ROUTES.methodology())),
      { t: "p", text: `${d.senderName}` },
    ],
  }),
};

export function templateCategory(id: EmailId): EmailCategory {
  const t = EMAIL_TEMPLATES.find((x) => x.id === id);
  return (t?.category ?? "transactional") as EmailCategory;
}

export function renderEmail<K extends EmailId>(id: K, data: TemplateData[K]): RenderedEmail {
  const spec = (RENDERERS[id] as unknown as (d: TemplateData[K]) => Spec)(data);
  const category = templateCategory(id);
  const unsub = spec.unsubscribeAlertId ? unsubscribeUrlFor(spec.unsubscribeAlertId) : undefined;
  const footer = footerLines(category, unsub);
  const subject = oneLine(spec.subject);
  return {
    subject,
    text: toText(spec.blocks, footer),
    html: toHtml(subject, spec.blocks, footer, unsub),
    category,
    ...(unsub ? { headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
  };
}
