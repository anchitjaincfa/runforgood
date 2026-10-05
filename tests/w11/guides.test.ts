import { describe, expect, it } from "vitest";
import { GUIDES } from "@/lib/repos/guides";
import { GUIDE_TOPIC } from "@/contract/enums";
import { buildDataset } from "@/fixtures";
import { readingMinutes, tocFor, parseDefinitions } from "@/components/content";

const text = (g: (typeof GUIDES)[number]) => [g.title, g.description, ...g.sections.flatMap((s) => [s.heading, s.body]), ...g.faq.flatMap((f) => [f.q, f.a])].join(" ");
const BANNED = ["guaranteed", "guarantee", "best", "official partner of", "100%", "risk-free", "$", "%"];

describe("guide content", () => {
  it("covers every GUIDE_TOPIC", () => {
    for (const t of GUIDE_TOPIC) expect(GUIDES.some((g) => g.topic === t), t).toBe(true);
    for (const t of GUIDE_TOPIC.filter((x) => x !== "race-guide")) expect(GUIDES.some((g) => g.slug === t)).toBe(true);
  });
  it("has one race guide per series", () => {
    for (const s of buildDataset().series) {
      const g = GUIDES.find((x) => x.slug === `race-guide-${s.slug}`);
      expect(g, s.slug).toBeDefined();
      expect(g?.topic).toBe("race-guide");
      expect(text(g!)).toContain(s.city);
      expect(text(g!).toLowerCase()).toContain("verify");
    }
  });
  it("slugs are unique and shapes are complete", () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const g of GUIDES) {
      expect(g.sections.length).toBeGreaterThan(0);
      expect(g.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(readingMinutes(g)).toBeGreaterThanOrEqual(1);
      expect(new Set(tocFor(g).map((t) => t.id)).size).toBe(tocFor(g).length);
    }
  });
  it("glossary has >= 20 terms and faq >= 15 questions", () => {
    const gl = GUIDES.find((g) => g.slug === "glossary")!;
    expect(parseDefinitions(gl.sections[0].body).filter((d) => d.def).length).toBeGreaterThanOrEqual(20);
    const faq = GUIDES.find((g) => g.slug === "faq")!;
    expect(faq.faq.length).toBeGreaterThanOrEqual(15);
    const all = faq.faq.map((f) => `${f.q} ${f.a}`).join(" ");
    expect(all).toMatch(/Do you sell bibs\? No/);
    expect(all).toMatch(/Is this official\? No/);
  });
  it("contains no banned claims or invented statistics", () => {
    for (const g of GUIDES) {
      const t = text(g).toLowerCase();
      for (const b of BANNED) expect(t.includes(b), `${g.slug}: ${b}`).toBe(false);
    }
  });
});
