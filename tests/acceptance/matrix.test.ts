// FEATURE-MATRIX TRIPWIRES (W12). Every route in the contract has a Next page/route file, every feature row resolves,
// every operation is dispatchable and implemented by the fixture repo. Each scan also asserts it found something, so a
// broken scan can never pass green.
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FEATURES } from "@/contract/features";
import { OPERATIONS, type OperationName } from "@/contract/operations";
import { ROUTE_PATTERNS } from "@/contract/routes";
import { buildOpenApi } from "@/lib/actions/openapi";
import { getRepo } from "@/lib/repos";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);

const APP_DIR = path.join(process.cwd(), "src", "app");

/** Walk src/app and derive every URL pattern a file defines. Route groups "(x)" and parallel slots "@x" do not add a segment. */
function scanRoutes(): Set<string> {
  const found = new Set<string>();
  const walk = (dir: string, segs: string[]): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        const hidden = (name.startsWith("(") && name.endsWith(")")) || name.startsWith("@");
        walk(full, hidden ? segs : [...segs, name]);
        continue;
      }
      const base = "/" + segs.join("/");
      const join = (tail: string) => (base === "/" ? tail : base + tail);
      if (/^(page|route)\.(tsx|ts|jsx|js)$/.test(name)) found.add(base);
      else if (/^sitemap\.(ts|js)$/.test(name)) found.add(join("/sitemap.xml"));
      else if (/^robots\.(ts|js)$/.test(name)) found.add(join("/robots.txt"));
      else if (/^manifest\.(ts|js)$/.test(name)) found.add(join("/manifest.webmanifest"));
    }
  };
  walk(APP_DIR, []);
  return found;
}

const routes = scanRoutes();
const OP_NAMES = Object.keys(OPERATIONS) as OperationName[];

describe("tripwires: the scans themselves found something", () => {
  it("app route scan found a realistic number of routes", () => { expect(routes.size).toBeGreaterThan(40); });
  it("contract lists a realistic number of route patterns, features and operations", () => {
    expect(ROUTE_PATTERNS.length).toBeGreaterThan(50);
    expect(FEATURES.length).toBeGreaterThan(40);
    expect(OP_NAMES.length).toBeGreaterThan(90);
  });
  it("scan understands the metadata-route and dynamic-segment conventions", () => {
    expect(routes.has("/")).toBe(true);
    expect(routes.has("/sitemap.xml")).toBe(true);
    expect(routes.has("/robots.txt")).toBe(true);
    expect(routes.has("/spots/[listingSlug]")).toBe(true);
  });
});

describe("ROUTE_PATTERNS -> app files", () => {
  for (const pattern of ROUTE_PATTERNS) {
    it(`${pattern} has a page or route file`, () => { expect(routes.has(pattern), `no page/route file for ${pattern}`).toBe(true); });
  }
});

describe("FEATURES", () => {
  it("ids are unique and every row has an owner, acceptance id and states", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FEATURES) { expect(f.owner, f.id).toBeTruthy(); expect(f.acceptance, f.id).toBeTruthy(); expect(f.states, f.id).toBeTruthy(); }
  });
  for (const f of FEATURES) {
    for (const r of f.routes) it(`${f.id}: route ${r} exists`, () => { expect(routes.has(r), `feature ${f.id} references missing route ${r}`).toBe(true); });
    for (const op of f.ops) it(`${f.id}: op ${op} is in OPERATIONS and implemented by FixtureRepo`, () => {
      expect(OPERATIONS[op], `${op} missing from OPERATIONS`).toBeDefined();
      expect(typeof (getRepo() as unknown as Record<string, unknown>)[op], `FixtureRepo.${op}`).toBe("function");
    });
  }
  it("every route-bearing feature row's routes are in ROUTE_PATTERNS", () => {
    const known = new Set<string>(ROUTE_PATTERNS);
    const missing = FEATURES.flatMap((f) => f.routes.filter((r) => !known.has(r)).map((r) => `${f.id}:${r}`));
    expect(missing).toEqual([]);
  });
});

describe("OPERATIONS", () => {
  it("every operation points at an existing feature row", () => {
    const ids = new Set(FEATURES.map((f) => f.id));
    const bad = OP_NAMES.filter((op) => !ids.has(OPERATIONS[op].feature));
    expect(bad).toEqual([]);
  });
  it("every operation is claimed by at least one feature row", () => {
    const claimed = new Set(FEATURES.flatMap((f) => f.ops));
    expect(OP_NAMES.filter((op) => !claimed.has(op))).toEqual([]);
  });
  it("every operation is implemented by FixtureRepo", () => {
    const repo = getRepo() as unknown as Record<string, unknown>;
    expect(OP_NAMES.filter((op) => typeof repo[op] !== "function")).toEqual([]);
  });
  it("every operation is dispatchable: documented in the OpenAPI doc (schema + role table)", () => {
    const doc = JSON.stringify(buildOpenApi());
    expect(doc.length).toBeGreaterThan(1000);
    const missing = OP_NAMES.filter((op) => !doc.includes(`"Op_${op}"`) && !doc.includes("`" + op + "`"));
    expect(missing).toEqual([]);
  });
  it("the /api/v1/op route is a catch-all driven by OPERATIONS", () => { expect(routes.has("/api/v1/op/[name]")).toBe(true); });
});
