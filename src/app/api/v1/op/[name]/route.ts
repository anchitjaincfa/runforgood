import { OPERATIONS } from "@/contract/operations";
import { fail } from "@/contract/result";
import { coerceScalars, handle, handlePost, isOperationName, optionsResponse, PUBLIC_READ_OPS, respond, searchParamsToInput } from "@/lib/actions/http";

type Ctx = RouteContext<"/api/v1/op/[name]">;

const unknownOp = (name: string) => respond(fail("NOT_FOUND", `Unknown operation: ${name.slice(0, 60)}`));

/** Generic dispatcher: any OperationName, role/authz/validation/rate limits all enforced by call(). */
export async function POST(req: Request, ctx: Ctx) {
  const { name } = await ctx.params;
  if (!isOperationName(name)) return unknownOp(name);
  return handlePost(req, name);
}

/** GET for read operations only; query-string values are coerced (numbers/booleans) when strict validation fails. */
export async function GET(req: Request, ctx: Ctx) {
  const { name } = await ctx.params;
  if (!isOperationName(name)) return unknownOp(name);
  if (OPERATIONS[name].kind !== "read") {
    return respond(fail("VALIDATION", "Use POST for write operations"), { errorStatus: 405 });
  }
  const input = searchParamsToInput(new URL(req.url).searchParams);
  const publicRead = PUBLIC_READ_OPS.has(name);
  const first = await handle(name, input, undefined, { publicRead });
  if (first.status !== 400) return first;
  const coerced = coerceScalars(input);
  return JSON.stringify(coerced) === JSON.stringify(input) ? first : handle(name, coerced, undefined, { publicRead });
}

export function OPTIONS() {
  return optionsResponse(false, "GET, POST, OPTIONS");
}
