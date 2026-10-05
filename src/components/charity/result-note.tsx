"use client";
import { Banner } from "@/components/ui/banner";
import { SimulatedNotice } from "@/components/system/page-header";
import type { ApiResult } from "@/contract/result";

/** Shared outcome display for client forms: success text + simulated preview notice, or the error message. */
export function ResultNote({ result, okText }: { result: ApiResult<unknown> | undefined; okText: string }) {
  if (!result) return null;
  if (!result.ok) return <Banner tone="bad">{result.error.message || "Something went wrong."}{result.error.retryable ? " Please try again in a moment." : ""}</Banner>;
  return (
    <div className="space-y-2">
      <Banner tone="ok">{okText}</Banner>
      <SimulatedNotice simulated={result.meta?.simulated} />
    </div>
  );
}
