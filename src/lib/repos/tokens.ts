import "server-only";

/**
 * PREVIEW-ONLY deterministic demo tokens. Real (supabase) adapter issues random >=32 byte tokens stored as sha256.
 *
 * Formats (all >= 16 chars so they satisfy the contract's token schema):
 *   confirm token : `confirm-<listingId>-demo0001`   e.g. confirm-ls-001-demo0001  (listing ids may contain "-"; the pad is the last segment)
 *   alert token   : `alert-<alertId>-demo0001`         e.g. alert-al-1a2b3c4d-demo0001  (used for confirm/manage/unsubscribe/export/delete)
 * confirmListingByToken only accepts the confirm format for an EXISTING fixture listing.
 */
const PAD = "demo0001";

export function confirmTokenFor(listingId: string): string { return `confirm-${listingId}-${PAD}`; }
export function alertTokenFor(alertId: string): string { return `alert-${alertId}-${PAD}`; }

function parse(prefix: string, token: string): string | null {
  if (!token.startsWith(prefix + "-")) return null;
  const rest = token.slice(prefix.length + 1);
  const i = rest.lastIndexOf("-");
  if (i < 1) return null;
  const pad = rest.slice(i + 1);
  if (!/^[a-z0-9]{8,}$/.test(pad)) return null;
  return rest.slice(0, i);
}
export function parseConfirmToken(token: string): string | null { return parse("confirm", token); }
export function parseAlertToken(token: string): string | null { return parse("alert", token); }

/** Small deterministic 32-bit FNV-1a hash as 8 hex chars (ids only, not security). */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
