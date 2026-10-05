import { timingSafeEqual } from "node:crypto";

/** Constant-time string compare (lengths compared first; length itself is not secret). */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

// Run-lock keyed by UTC date. In-memory per instance here; live mode uses a DB row (insert on conflict do nothing) instead.
const runs = new Map<string, unknown>();

export async function runOncePerDay<T>(date: string, fn: () => Promise<T>): Promise<{ result: T; alreadyRan: boolean }> {
  if (runs.has(date)) return { result: runs.get(date) as T, alreadyRan: true };
  const result = await fn();
  runs.set(date, result);
  return { result, alreadyRan: false };
}
export function resetRunLocks(): void { runs.clear(); }
