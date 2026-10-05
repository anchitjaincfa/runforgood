import { describe, it, expect } from "vitest";
import { createLimiter } from "@/lib/server/limiter";

describe("limiter", () => {
  it("allows up to capacity then blocks with retryAfter, refills over time", async () => {
    let t = 0;
    const l = createLimiter(() => t);
    for (let i = 0; i < 5; i++) expect((await l.consume("s1", "op", 5, 600)).allowed).toBe(true);
    const blocked = await l.consume("s1", "op", 5, 600);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(120); // 600s / 5 tokens
    t += 119_000;
    expect((await l.consume("s1", "op", 5, 600)).allowed).toBe(false);
    t += 1_000;
    expect((await l.consume("s1", "op", 5, 600)).allowed).toBe(true);
  });
  it("buckets are per key and per action; remaining counts down; cost works", async () => {
    const l = createLimiter(() => 0);
    expect((await l.consume("a", "x", 3, 60)).remaining).toBe(2);
    expect((await l.consume("a", "x", 3, 60)).remaining).toBe(1);
    expect((await l.consume("b", "x", 3, 60)).remaining).toBe(2);
    expect((await l.consume("a", "y", 3, 60)).remaining).toBe(2);
    expect((await l.consume("c", "x", 3, 60, 4)).allowed).toBe(false);
    expect((await l.consume("c", "x", 3, 60, 3)).allowed).toBe(true);
  });
  it("never exceeds capacity after long idle", async () => {
    let t = 0;
    const l = createLimiter(() => t);
    await l.consume("k", "a", 2, 10);
    t += 10_000_000;
    expect((await l.consume("k", "a", 2, 10)).remaining).toBe(1);
  });
});
