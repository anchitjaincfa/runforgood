export const ERROR_CODES = ["VALIDATION", "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "RATE_LIMITED", "PREVIEW_SIMULATED", "INTERNAL"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404,
  CONFLICT: 409, RATE_LIMITED: 429, PREVIEW_SIMULATED: 200, INTERNAL: 500,
};

export type ApiOk<T> = { ok: true; data: T; meta?: { nextCursor?: string; requestId: string; simulated?: boolean } };
export type ApiErr = {
  ok: false;
  error: { code: ErrorCode; message: string; fieldErrors?: Record<string, string[]>; requestId: string; retryable: boolean };
};
export type ApiResult<T> = ApiOk<T> | ApiErr;

export function newRequestId(): string {
  return "req_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
export function ok<T>(data: T, meta?: Partial<NonNullable<ApiOk<T>["meta"]>>): ApiOk<T> {
  return { ok: true, data, meta: { requestId: meta?.requestId ?? newRequestId(), ...(meta?.nextCursor ? { nextCursor: meta.nextCursor } : {}), ...(meta?.simulated ? { simulated: true } : {}) } };
}
export function fail(code: ErrorCode, message: string, opts?: { fieldErrors?: Record<string, string[]>; retryable?: boolean; requestId?: string }): ApiErr {
  return { ok: false, error: { code, message, ...(opts?.fieldErrors ? { fieldErrors: opts.fieldErrors } : {}), requestId: opts?.requestId ?? newRequestId(), retryable: opts?.retryable ?? code === "RATE_LIMITED" } };
}
