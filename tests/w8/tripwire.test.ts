import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OPERATIONS } from "@/contract/operations";
import { ROUTES } from "@/contract/routes";

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : []));
}
const root = path.resolve(__dirname, "../../src");
const files = [...walk(path.join(root, "app/admin")), ...walk(path.join(root, "app/organizer")), ...walk(path.join(root, "components/admin"))];
const source = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");

describe("W8 tripwires", () => {
  it("found the sources it greps (a guard that resolves nothing passes forever)", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(source.length).toBeGreaterThan(10_000);
  });
  const ops = Object.keys(OPERATIONS).filter((o) => o.startsWith("admin") || o.startsWith("organizer"));
  it("there are admin/organizer ops to check", () => { expect(ops.length).toBeGreaterThanOrEqual(24); });
  for (const op of ops) {
    it(`op ${op} is called by an action or page`, () => {
      expect(source).toMatch(new RegExp(`call\\(\\s*"${op}"|"${op}"`));
    });
  }
  it("every admin route has a page file", () => {
    for (const fn of Object.values(ROUTES.admin)) {
      const p = fn();
      const rel = p === "/admin" ? "app/admin/page.tsx" : `app${p}/page.tsx`;
      expect(fs.existsSync(path.join(root, rel)), rel).toBe(true);
    }
    expect(fs.existsSync(path.join(root, "app/organizer/claim/page.tsx"))).toBe(true);
  });
  it("no hand-typed internal <a href>", () => {
    expect(source).not.toMatch(/<a\s+href="\//);
  });
});
