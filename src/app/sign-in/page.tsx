import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/system";
import { chooseRoleFormAction, clearRoleFormAction, resetPreviewFormAction } from "@/lib/actions/demo-role-form";
import { ROLE_CARDS } from "@/lib/actions/roles";
import { getRuntime } from "@/lib/env";
import { getCtx } from "@/lib/server/ctx";

export const metadata: Metadata = { title: "Sign in" };

const btn = "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium hover:bg-surface2 focus-visible:outline focus-visible:outline-2";
const btnPrimary = "inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primaryfg focus-visible:outline focus-visible:outline-2";

export default async function SignInPage() {
  const demo = getRuntime().mode === "demo";
  const ctx = await getCtx();
  return (
    <>
      <PageHeader title="Sign in" subtitle={demo ? "Choose a demo role to explore the product from that point of view." : "Sign in with an email magic link."} />
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-12">
        <p className="text-sm" aria-live="polite">
          Current role: <strong>{ctx.role}</strong>
        </p>
        {!demo ? (
          <section className="rounded-lg border border-border bg-surface p-4" aria-labelledby="live-signin">
            <h2 id="live-signin" className="text-lg font-semibold">Email magic-link sign-in</h2>
            <p className="mt-2 text-sm text-muted">Live sign-in uses email magic links, which are not configured in this build. Demo roles are disabled outside demo mode.</p>
          </section>
        ) : (
          <>
            <p className="text-sm text-muted">This is a demo build: no real accounts exist. Picking a role sets a cookie on this browser for 8 hours and changes what you can see; it does not sign you in to anything real. Email magic-link sign-in is not configured in this build.</p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ROLE_CARDS.map((c) => (
                <li key={c.role} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
                  <div>
                    <h2 className="text-base font-semibold">
                      {c.title} {ctx.role === c.role ? <span className="ml-1 rounded bg-infobg px-2 py-0.5 text-xs text-info">Current role</span> : null}
                    </h2>
                    <p className="text-sm text-muted">{c.summary}</p>
                  </div>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {c.can.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <form action={chooseRoleFormAction}>
                      <input type="hidden" name="role" value={c.role} />
                      <button type="submit" className={btnPrimary} aria-label={`Use the ${c.title} role`}>Use this role</button>
                    </form>
                    <Link href={c.href} className={btn}>{c.linkLabel}</Link>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3">
              <form action={clearRoleFormAction}><button type="submit" className={btn}>Sign out (back to visitor)</button></form>
              <form action={resetPreviewFormAction}><button type="submit" className={btn}>Reset preview data</button></form>
            </div>
            <p className="text-xs text-muted">Reset preview data clears the temporary overlay of simulated saves, reports and confirmations made in this browser.</p>
          </>
        )}
      </div>
    </>
  );
}
