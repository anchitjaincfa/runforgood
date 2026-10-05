import { z } from "zod";
import { OPERATIONS, type OperationName } from "@/contract/operations";
import { ERROR_CODES, HTTP_STATUS } from "@/contract/result";
import { confirmListingCommand, createAlertCommand, recordEventCommand, reportListingCommand, reportOutcomeCommand, POLICY_VERSION } from "@/contract/commands";
import { listingQuerySchema } from "@/contract/query";
import { buildDataset } from "@/fixtures";
import { COMMAND_SCHEMAS } from "@/lib/repos";
import { MAX_BODY_BYTES } from "./http";

type Json = Record<string, unknown>;

/** zod 4 -> JSON Schema (input side, tolerant of unrepresentable types). */
function toSchema(schema: z.ZodType): Json {
  try {
    const js = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Json;
    delete js.$schema;
    return js;
  } catch {
    return {};
  }
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const jsonBody = (schema: Json, example?: unknown) => ({ required: true, content: { "application/json": { schema, ...(example !== undefined ? { example } : {}) } } });
const okResponse = (description: string, status = "200") => ({ [status]: { description, content: { "application/json": { schema: ref("ApiOk") } } } });
const errorResponses = () => Object.fromEntries(
  [400, 401, 403, 404, 409, 429, 500].map((s) => [String(s), { description: `Error envelope (${ERROR_CODES.filter((c) => HTTP_STATUS[c] === s).join(", ")})`, content: { "application/json": { schema: ref("ApiError") } } }]),
);
const rolesOf = (op: OperationName) => OPERATIONS[op].roles;

export const OPENAPI_PATHS = [
  "/api/v1/listings", "/api/v1/listings/{listingId}", "/api/v1/alerts", "/api/v1/reports", "/api/v1/outcomes", "/api/v1/health",
  "/api/v1/events", "/api/v1/charity-confirmations/{token}", "/api/v1/op/{name}", "/api/v1/openapi.json",
] as const;

export function buildOpenApi(): Json {
  const opNames = Object.keys(OPERATIONS) as OperationName[];
  const sample = buildDataset().listings[0];
  const sampleId = sample?.id ?? "listing-id";
  const sampleSlug = sample?.slug ?? "listing-slug";

  const querySchema = toSchema(listingQuerySchema);
  const queryProps = (querySchema.properties ?? {}) as Record<string, Json>;
  const listingParams = Object.entries(queryProps).map(([name, schema]) => ({
    name, in: "query", required: false, schema, ...(schema.type === "array" ? { style: "form", explode: true, description: "Repeat the parameter for multiple values; never comma-join." } : {}),
  }));

  const opSchemas: Json = {};
  for (const op of opNames) {
    const s = COMMAND_SCHEMAS[op];
    opSchemas[`Op_${op}`] = s ? toSchema(s) : { type: "object", additionalProperties: false, description: "No input." };
  }

  const roleTable = opNames.map((op) => `- \`${op}\` (${OPERATIONS[op].kind}): ${rolesOf(op).join(", ")}`).join("\n");
  const confirmBody = toSchema(confirmListingCommand.omit({ token: true }));

  const alertExample = { email: "runner@example.com", query: {}, frequency: "weekly", timezone: "UTC", consent: { policyVersion: POLICY_VERSION, acceptedAt: "2026-10-05T12:00:00Z" } };

  return {
    openapi: "3.1.0",
    info: {
      title: "Run for Good public API",
      version: "1.0.0",
      description: "Demo build: listings are illustrative and every item carries isDemo:true; responses include meta.notice. All endpoints return the ApiResult envelope {ok,data|error,meta}. Per-operation roles are enforced server-side; the demo role is selected on /sign-in via the rf_demo_role cookie.\n\nOperation roles:\n" + roleTable,
    },
    servers: [{ url: "/" }],
    tags: [{ name: "public" }, { name: "writes" }, { name: "system" }, { name: "generic" }],
    paths: {
      "/api/v1/listings": { get: { tags: ["public"], operationId: "searchListings", summary: "Search listings (cursor paginated)", parameters: listingParams, responses: { ...okResponse("Page of ListingSummary; meta.nextCursor when more"), ...errorResponses() }, "x-roles": rolesOf("searchListings") } },
      "/api/v1/listings/{listingId}": { get: { tags: ["public"], operationId: "getListing", summary: "Listing detail by id or slug", parameters: [{ name: "listingId", in: "path", required: true, schema: { type: "string" }, example: sampleId }], responses: { ...okResponse("ListingDetail"), ...errorResponses() }, "x-roles": rolesOf("getListing") } },
      "/api/v1/alerts": { post: { tags: ["writes"], operationId: "createAlert", summary: "Request an email alert (double opt-in)", requestBody: jsonBody(ref("Op_createAlert"), alertExample), responses: { ...okResponse("{id, confirmationSent}"), ...errorResponses() }, "x-roles": rolesOf("createAlert") } },
      "/api/v1/reports": { post: { tags: ["writes"], operationId: "reportListing", summary: "Report a problem with a listing", requestBody: jsonBody(ref("Op_reportListing"), { listingId: sampleId, reason: "stale" }), responses: { ...okResponse("{id}"), ...errorResponses() }, "x-roles": rolesOf("reportListing") } },
      "/api/v1/outcomes": { post: { tags: ["writes"], operationId: "reportOutcome", summary: "Report an application outcome", requestBody: jsonBody(ref("Op_reportOutcome"), { listingId: sampleId, outcome: "runner_reported_applied" }), responses: { ...okResponse("{recorded:true}"), ...errorResponses() }, "x-roles": rolesOf("reportOutcome") } },
      "/api/v1/health": { get: { tags: ["system"], operationId: "getHealth", summary: "Health and runtime flags (no secrets)", responses: { ...okResponse("HealthView + runtime{adapter,mode,writeCapable,mail,cronEnabled,llm,reasons}"), ...errorResponses() }, "x-roles": rolesOf("getHealth") } },
      "/api/v1/events": { post: { tags: ["system"], operationId: "recordEvent", summary: "Record an allowlisted analytics event (202)", description: "Unknown event names or properties are rejected with a 400 envelope.", requestBody: jsonBody(ref("Op_recordEvent"), { name: "board_viewed", sessionId: "s_example0001", props: { view: "cards" } }), responses: { ...okResponse("Accepted", "202"), ...errorResponses() }, "x-roles": rolesOf("recordEvent") } },
      "/api/v1/charity-confirmations/{token}": { post: { tags: ["writes"], operationId: "confirmListingByToken", summary: "Charity confirms listing status via one-time token", parameters: [{ name: "token", in: "path", required: true, schema: { type: "string", minLength: 16 }, example: `confirm-${sampleId}-demo0001` }], requestBody: jsonBody(confirmBody, { status: "still_accepting" }), responses: { ...okResponse("{listingId, applicationStatus}"), ...errorResponses() }, "x-roles": rolesOf("confirmListingByToken") } },
      "/api/v1/op/{name}": {
        parameters: [{ name: "name", in: "path", required: true, schema: { type: "string", enum: opNames } }],
        get: { tags: ["generic"], operationId: "opGet", summary: "Run a READ operation; input as query string (repeat keys for arrays)", description: "Write operations answer 405. Role/authorisation is enforced per operation.", responses: { ...okResponse("Operation output"), "405": { description: "Write operation requested over GET", content: { "application/json": { schema: ref("ApiError") } } }, ...errorResponses() } },
        post: { tags: ["generic"], operationId: "opPost", summary: "Run ANY operation; JSON body is the operation input (max 64KB)", description: "Body schema depends on {name}: see components.schemas.Op_<name>. 404 for unknown names.", requestBody: { required: false, content: { "application/json": { schema: { oneOf: opNames.map((n) => ref(`Op_${n}`)) }, example: { slug: sampleSlug } } } }, responses: { ...okResponse("Operation output"), ...errorResponses() } },
        "x-operation-roles": Object.fromEntries(opNames.map((op) => [op, { kind: OPERATIONS[op].kind, roles: rolesOf(op) }])),
      },
      "/api/v1/openapi.json": { get: { tags: ["system"], operationId: "openapi", summary: "This document", responses: okResponse("OpenAPI 3.1 JSON") } },
    },
    components: {
      schemas: {
        ApiOk: { type: "object", required: ["ok", "data"], properties: { ok: { const: true }, data: {}, meta: { type: "object", properties: { nextCursor: { type: "string" }, requestId: { type: "string" }, simulated: { type: "boolean" }, notice: { type: "string", example: "Demo data — not for production use" } } } } },
        ApiError: { type: "object", required: ["ok", "error"], properties: { ok: { const: false }, error: { type: "object", required: ["code", "message", "requestId", "retryable"], properties: { code: { type: "string", enum: [...ERROR_CODES] }, message: { type: "string" }, fieldErrors: { type: "object", additionalProperties: { type: "array", items: { type: "string" } } }, requestId: { type: "string" }, retryable: { type: "boolean" } } } } },
        ...opSchemas,
        // explicit aliases kept for readability of the dedicated routes
        CreateAlert: toSchema(createAlertCommand), ReportListing: toSchema(reportListingCommand), ReportOutcome: toSchema(reportOutcomeCommand), RecordEvent: toSchema(recordEventCommand),
      },
    },
    "x-limits": { maxBodyBytes: MAX_BODY_BYTES, rateLimit: "per session on writes; 429 + Retry-After" },
  };
}
