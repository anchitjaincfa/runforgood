import { ErrorState, Unauthorized } from "@/components/system";
import type { ApiErr } from "@/contract/result";

/** Maps a failed ApiResult to a visible state: auth errors -> Unauthorized, everything else -> ErrorState (never blank). */
export function ResultError({ error }: { error: ApiErr["error"] }) {
  if (error.code === "UNAUTHENTICATED" || error.code === "FORBIDDEN") return <Unauthorized role="runner" />;
  return <ErrorState error={error} />;
}
