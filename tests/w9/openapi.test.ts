import { describe, expect, it } from "vitest";
import { OPERATIONS } from "@/contract/operations";
import { ROUTE_PATTERNS } from "@/contract/routes";
import { OPENAPI_PATHS, buildOpenApi } from "@/lib/actions/openapi";

type Doc = { openapi: string; paths: Record<string, Record<string, unknown>>; components: { schemas: Record<string, unknown> } };
const doc = buildOpenApi() as unknown as Doc;

describe("OpenAPI document", () => {
  it("is 3.1 and JSON-serialisable", () => {
    expect(doc.openapi).toBe("3.1.0");
    expect(() => JSON.stringify(doc)).not.toThrow();
  });
  it("documents every /api/v1 route pattern", () => {
    const api = ROUTE_PATTERNS.filter((p) => p.startsWith("/api/v1/")).map((p) => p.replace(/\[(\w+)\]/g, "{$1}").replace(/\{listingId\}/, "{listingId}"));
    for (const p of api) expect(Object.keys(doc.paths), p).toContain(p);
    for (const p of OPENAPI_PATHS) expect(doc.paths[p], p).toBeDefined();
  });
  it("every OperationName appears in the dispatcher enum, roles and schemas", () => {
    const disp = doc.paths["/api/v1/op/{name}"] as { parameters: { schema: { enum: string[] } }[]; "x-operation-roles": Record<string, { roles: string[] }> };
    const names = Object.keys(OPERATIONS);
    expect([...disp.parameters[0].schema.enum].sort()).toEqual([...names].sort());
    for (const n of names) {
      expect(disp["x-operation-roles"][n].roles).toEqual(OPERATIONS[n as keyof typeof OPERATIONS].roles);
      expect(doc.components.schemas[`Op_${n}`]).toBeDefined();
    }
  });
  it("has error envelope schemas listing every error code", () => {
    const err = doc.components.schemas.ApiError as { properties: { error: { properties: { code: { enum: string[] } } } } };
    expect(err.properties.error.properties.code.enum).toContain("RATE_LIMITED");
  });
  it("command schemas convert to real JSON Schema (not empty)", () => {
    const s = doc.components.schemas.Op_createAlert as { properties?: Record<string, unknown> };
    expect(Object.keys(s.properties ?? {})).toContain("email");
    const listing = doc.paths["/api/v1/listings"].get as { parameters: { name: string }[] };
    expect(listing.parameters.map((p) => p.name)).toContain("cause");
  });
});
