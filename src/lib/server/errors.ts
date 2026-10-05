import "server-only";
import { fail, type ApiErr } from "@/contract/result";

/** Small constructors so repo code reads clearly. All return ApiErr (never throw). */
export const notFound = (what = "Not found"): ApiErr => fail("NOT_FOUND", what);
export const forbidden = (why = "You do not have access to this resource"): ApiErr => fail("FORBIDDEN", why);
export const unauthenticated = (why = "Sign in to continue"): ApiErr => fail("UNAUTHENTICATED", why);
export const conflict = (why: string): ApiErr => fail("CONFLICT", why);
export const invalid = (message: string, fieldErrors?: Record<string, string[]>): ApiErr => fail("VALIDATION", message, { fieldErrors });
export const rateLimited = (retryAfterSeconds: number): ApiErr =>
  fail("RATE_LIMITED", `Too many requests. Try again in ${retryAfterSeconds}s.`, { retryable: true });
export const internal = (message = "Something went wrong"): ApiErr => fail("INTERNAL", message);
