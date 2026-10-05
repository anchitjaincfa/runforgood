// Pure FormData -> command-input mappers. Output goes to call(op, input), which zod-validates (so mappers never throw).
type FD = { get(name: string): unknown };
const raw = (fd: FD, k: string): string => { const v = fd.get(k); return typeof v === "string" ? v.trim() : ""; };
const opt = (fd: FD, k: string): string | undefined => { const v = raw(fd, k); return v === "" ? undefined : v; };
const bool = (fd: FD, k: string): boolean => { const v = fd.get(k); return v === "on" || v === "true" || v === "1"; };
const num = (fd: FD, k: string): number | undefined => { const v = raw(fd, k); if (v === "") return undefined; const n = Number(v); return Number.isFinite(n) ? n : undefined; };
/** datetime-local ("2027-04-18T07:00") is entered in UTC; returns ISO or undefined; invalid input is passed through so zod reports it. */
export function utcLocalToIso(v: string | undefined): string | undefined {
  if (!v) return undefined;
  const d = new Date(/z$/i.test(v) || /[+-]\d\d:\d\d$/.test(v) ? v : `${v.length === 16 ? `${v}:00` : v}Z`);
  return Number.isNaN(d.getTime()) ? v : d.toISOString();
}

export const verifyFromForm = (fd: FD) => ({
  charityId: raw(fd, "charityId"), identityVerified: bool(fd, "identityVerified"), officialPartnerVerified: bool(fd, "officialPartnerVerified"),
  verification: raw(fd, "verification"), note: opt(fd, "note"),
});
export const moderateFromForm = (fd: FD) => ({ id: raw(fd, "id"), action: raw(fd, "action"), note: opt(fd, "note") });
export const resolveReportFromForm = (fd: FD) => ({ id: raw(fd, "id"), status: raw(fd, "status"), note: opt(fd, "note") });
export const resolveDuplicateFromForm = (fd: FD) => ({ id: raw(fd, "id"), decision: raw(fd, "decision") });
export const resolveConflictFromForm = (fd: FD) => ({ id: raw(fd, "id"), chosenValue: raw(fd, "chosenValue"), note: opt(fd, "note") });
export const outreachFromForm = (fd: FD) => ({
  id: opt(fd, "id"), charityName: raw(fd, "charityName"), contactEmail: opt(fd, "contactEmail"), status: raw(fd, "status"), draft: opt(fd, "draft"), notes: opt(fd, "notes"),
});
export const sourceFromForm = (fd: FD) => ({ domain: raw(fd, "domain").toLowerCase(), allowed: bool(fd, "allowed") });
export const organizerClaimFromForm = (fd: FD) => ({ seriesSlug: raw(fd, "seriesSlug"), contactEmail: raw(fd, "contactEmail"), role: raw(fd, "role"), note: opt(fd, "note"), hp: opt(fd, "hp") });
export const decideClaimFromForm = (fd: FD) => ({ id: raw(fd, "id"), status: raw(fd, "status") });
export const EVENT_ROWS = 3;
export const raceFromForm = (fd: FD) => {
  const events = [];
  for (let i = 0; i < EVENT_ROWS; i++) {
    const slug = raw(fd, `ev_slug_${i}`);
    if (!slug) continue;
    events.push({ slug, kind: raw(fd, `ev_kind_${i}`), distanceM: num(fd, `ev_dist_${i}`), currency: raw(fd, `ev_currency_${i}`) });
  }
  return {
    series: { slug: raw(fd, "series_slug"), name: raw(fd, "series_name"), officialUrl: opt(fd, "series_url"), city: raw(fd, "series_city"), countryCode: raw(fd, "series_country").toUpperCase() },
    edition: {
      year: num(fd, "year"), startAt: utcLocalToIso(opt(fd, "startAt")), timezone: raw(fd, "timezone"),
      lotteryOpensAt: utcLocalToIso(opt(fd, "lotteryOpensAt")), lotteryClosesAt: utcLocalToIso(opt(fd, "lotteryClosesAt")), lotteryResultsAt: utcLocalToIso(opt(fd, "lotteryResultsAt")),
    },
    events,
  };
};
