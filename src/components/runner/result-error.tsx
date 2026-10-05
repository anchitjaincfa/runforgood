import { ErrorState, Unauthorized } from "@/components/system";
import type { ApiErr } from "@/contract/result";

/** Error rendering for pages: sign-in states get the Unauthorized panel, everything else the shared ErrorState. */
export function ResultError({ error }: { error: ApiErr["error"] }) {
  if (error.code === "UNAUTHENTICATED" || error.code === "FORBIDDEN") return <Unauthorized role="runner" />;
  return <ErrorState error={error} />;
}
