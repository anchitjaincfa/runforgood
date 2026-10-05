import { describe, expect, it } from "vitest";
import { findDuplicates, buildTriage, freshnessAudit, computeKpis, detectEvidenceConflicts, indexDataset } from "@/lib/engine";
import { slugSimilarity } from "@/lib/engine/admin";
import { TRIAGE_KINDS } from "./triage-kinds";
import { GOLDEN, NOW, idx, ds, modified, ago } from "./helpers";
import type { EvidenceRow } from "@/contract/models";

const ev = (id: string, hash: string, sourceType: EvidenceRow["sourceType"], at = ago(1), field = "minimum"): EvidenceRow =>
  ({ id, listingId: GOLDEN.freshConfirmed, field, valueHash: hash, sourceType, observedAt: at });

describe("slugSimilarity", () => {
  it("identical is 1, different is low", () => {
    expect(slugSimilarity("abc", "abc")).toBe(1);
    expect(slugSimilarity("night", "nacht")).toBeCloseTo(0.25, 5);
    expect(slugSimilarity("a", "b")).toBe(0);
  });
});

describe("findDuplicates", () => {
  it("is deterministic and well-formed on the fixture", () => {
    const a = findDuplicates(idx);
    expect(a).toEqual(findDuplicates(idx));
    for (const d of a) {
      expect(d.a.id).not.toBe(d.b.id);
      expect(d.similarity).toBeGreaterThan(0);
      expect(d.similarity).toBeLessThanOrEqual(1);
      expect(d.reasons.length).toBeGreaterThan(0);
    }
  });
  it("finds a cloned listing for the same charity and event", () => {
    const i = modified((d) => {
      const src = d.listings.find((l) => l.id === GOLDEN.freshConfirmed)!;
      d.listings.push({ ...src, id: "dup-copy", slug: `${src.slug}-2` });
    });
    const hit = findDuplicates(i).find((d) => [d.a.id, d.b.id].includes("dup-copy") && [d.a.id, d.b.id].includes(GOLDEN.freshConfirmed));
    expect(hit).toBeDefined();
    expect(hit?.similarity).toBeGreaterThanOrEqual(0.9);
    expect(hit?.reasons).toContain("Same charity and same race event");
  });
  it("soft-deleted rows are ignored", () => {
    const i = modified((d) => {
      const src = d.listings.find((l) => l.id === GOLDEN.freshConfirmed)!;
      d.listings.push({ ...src, id: "dup-copy", slug: `${src.slug}-2`, softDeletedAt: NOW });
    });
    expect(findDuplicates(i).some((d) => [d.a.id, d.b.id].includes("dup-copy"))).toBe(false);
  });
});

describe("detectEvidenceConflicts", () => {
  it("none on the fixture", () => {
    expect(detectEvidenceConflicts(idx)).toEqual([]);
  });
  it("same field, different hash, different source types", () => {
    const i = modified((d) => { d.evidence.push(ev("e1", "aaa", "charity_confirmed"), ev("e2", "bbb", "official_roster")); });
    const c = detectEvidenceConflicts(i);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ listingId: GOLDEN.freshConfirmed, field: "minimum" });
    expect(c[0].values.map((v) => v.sourceType).sort()).toEqual(["charity_confirmed", "official_roster"]);
  });
  it("same source type or same hash is not a conflict", () => {
    const same = modified((d) => { d.evidence.push(ev("e1", "aaa", "charity_confirmed"), ev("e2", "bbb", "charity_confirmed")); });
    expect(detectEvidenceConflicts(same)).toEqual([]);
    const agree = modified((d) => { d.evidence.push(ev("e1", "aaa", "charity_confirmed"), ev("e2", "aaa", "official_roster")); });
    expect(detectEvidenceConflicts(agree)).toEqual([]);
  });
});

describe("buildTriage", () => {
  it("fixture triage uses only contract kinds and is sorted", () => {
    const t = buildTriage(idx, NOW);
    for (const x of t) expect(TRIAGE_KINDS).toContain(x.kind);
    expect(t.map((x) => x.id)).toEqual(buildTriage(idx, NOW).map((x) => x.id));
  });
  it("detects missing deadline, currency conflict, changed minimum, duplicates, inaccessible source", () => {
    const i = modified((d) => {
      const src = d.listings.find((l) => l.id === GOLDEN.freshConfirmed)!;
      d.listings.push({ ...src, id: "t-nodeadline", slug: "t-nodeadline", deadlineAt: undefined, applyUrl: undefined, programId: "pg-ch-02-ed-nyc-marathon-2026" });
      d.listings.push({ ...src, id: "t-cur", slug: "t-cur", currency: "EUR", programId: "pg-ch-02-ed-nyc-marathon-2026" });
      d.evidence.push(ev("e1", "aaa", "charity_confirmed"), ev("e2", "bbb", "official_roster"));
    });
    const kinds = buildTriage(i, NOW).map((x) => `${x.kind}:${x.listingId}`);
    expect(kinds).toContain("missing_deadline:t-nodeadline");
    expect(kinds).toContain("source_inaccessible:t-nodeadline");
    expect(kinds).toContain("currency_conflict:t-cur");
    expect(kinds).toContain(`changed_minimum:${GOLDEN.freshConfirmed}`);
  });
  it("detects a changed source page", () => {
    const i = modified((d) => { d.evidence.push({ ...ev("e1", "aaa", "charity_confirmed"), sourceUrl: "https://x.example/a" }, { ...ev("e2", "bbb", "charity_confirmed"), sourceUrl: "https://x.example/a" }); });
    expect(buildTriage(i, NOW).some((x) => x.kind === "source_changed")).toBe(true);
  });
});

describe("freshnessAudit", () => {
  const rows = freshnessAudit(idx, NOW);
  it("one row per live listing with days since", () => {
    expect(rows).toHaveLength(ds.listings.length);
    const stale = rows.find((r) => r.listingId === GOLDEN.staleHidden);
    expect(stale).toMatchObject({ freshness: "stale", daysSince: 45, charityName: "Demo Charity Alpha" });
    expect(rows.find((r) => r.listingId === GOLDEN.rosterUnknown)?.daysSince).toBeUndefined();
    expect(rows.find((r) => r.listingId === GOLDEN.expired)?.freshness).toBe("expired");
  });
  it("skips soft-deleted", () => {
    const i = modified((d) => { d.listings.find((l) => l.id === GOLDEN.freshConfirmed)!.softDeletedAt = NOW; });
    expect(freshnessAudit(i, NOW).some((r) => r.listingId === GOLDEN.freshConfirmed)).toBe(false);
  });
});

describe("computeKpis", () => {
  it("constants and guardrail logic", () => {
    const k = computeKpis(idx, NOW);
    const g = k.liveModeGuardrail;
    expect(g).toMatchObject({ requiredListings: 25, requiredEditions: 3, auditPassPct: 92, auditRequiredPct: 90, maxMedianAgeDays: 14 });
    expect(k.accuracyAuditPct).toBe(92);
    expect(g.pass).toBe(g.haveListings >= 25 && g.haveEditions >= 3 && g.auditPassPct >= 90 && g.medianAgeDays <= 14);
    expect(k.verifiedCoveragePct).toBeGreaterThan(0);
    expect(k.verifiedCoveragePct).toBeLessThanOrEqual(100);
    expect(k.medianConfirmationAgeDays).toBe(g.medianAgeDays);
  });
  it("an empty dataset fails the guardrail without throwing", () => {
    const k = computeKpis(indexDataset({ ...ds, listings: [], evidence: [] }), NOW);
    expect(k.liveModeGuardrail.pass).toBe(false);
    expect(k.verifiedCoveragePct).toBe(0);
    expect(k.liveModeGuardrail.haveListings).toBe(0);
  });
});
