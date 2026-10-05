import { ANALYTICS_EVENTS } from "@/contract/analytics";
import { fail } from "@/contract/result";
import { handle, optionsResponse, readJsonBody, respond } from "@/lib/actions/http";

/** Strict allowlist: unknown event names or props are rejected with a 400 envelope; accepted events answer 202. */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const { name, sessionId, props } = body.value;
  if (typeof name !== "string" || !Object.prototype.hasOwnProperty.call(ANALYTICS_EVENTS, name)) {
    return respond(fail("VALIDATION", "Unknown event", { fieldErrors: { name: ["Unknown event name"] } }));
  }
  const schema = ANALYTICS_EVENTS[name as keyof typeof ANALYTICS_EVENTS];
  const parsed = schema.safeParse(props ?? {});
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[`props.${issue.path.join(".")}`.replace(/\.$/, "")] ??= []).push(issue.message);
    return respond(fail("VALIDATION", "Event properties not allowed", { fieldErrors }));
  }
  return handle("recordEvent", { name, sessionId: typeof sessionId === "string" ? sessionId : "anon", props: parsed.data }, undefined, { status: 202 });
}
export function OPTIONS() {
  return optionsResponse(false, "POST, OPTIONS");
}
