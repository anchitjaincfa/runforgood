// Shared in-memory cookie jar for tests that mock "next/headers". Usage in a test file:
//   vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
type Opts = Record<string, unknown>;
const store = new Map<string, string>();
export const jar = {
  get: (name: string) => (store.has(name) ? { name, value: store.get(name) as string } : undefined),
  set: (name: string, value: string, _opts?: Opts) => { void _opts; store.set(name, value); },
  delete: (name: string) => { store.delete(name); },
};
export const readonlyJar = { ...jar, set: () => { throw new Error("Cookies can only be modified in a Server Action or Route Handler"); } };
let readonly = false;
export const setReadonly = (v: boolean) => { readonly = v; };
let hdrs = new Headers();
export const setHeaders = (h: Record<string, string>) => { hdrs = new Headers(h); };
export const resetCookies = () => { store.clear(); readonly = false; hdrs = new Headers(); };
export const setCookie = (name: string, value: string) => store.set(name, value);
export const getCookie = (name: string) => store.get(name);
export const headersMock = { cookies: async () => (readonly ? readonlyJar : jar), headers: async () => hdrs };
