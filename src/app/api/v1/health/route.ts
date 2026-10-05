import { getRuntime } from "@/lib/env";
import { overlayStatus } from "@/lib/server/overlay";
import { CACHE_NONE, handle, optionsResponse } from "@/lib/actions/http";

/** Health + runtime flags. Never includes secrets: only booleans, enums and the reasons list. */
export async function GET() {
  return handle("getHealth", {}, undefined, {
    publicRead: true,
    cache: CACHE_NONE,
    transform: (data) => {
      const r = getRuntime();
      return { ...(data as object), runtime: { adapter: r.adapter, mode: r.mode, writeCapable: r.writeCapable, mail: r.mail, cronEnabled: r.cronEnabled, llm: r.llm, reasons: r.reasons, overlay: overlayStatus() } };
    },
  });
}
export function OPTIONS() {
  return optionsResponse(true);
}
