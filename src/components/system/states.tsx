import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { Role } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import type { ApiErr } from "@/contract/result";
import { FRIENDLY_ERROR, retryHint } from "./logic";

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      {body ? <div className="mx-auto mt-2 max-w-prose text-sm text-muted">{body}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, action }: { error: ApiErr["error"]; action?: ReactNode }) {
  const hint = retryHint(error.retryable);
  return (
    <div role="alert" className="space-y-2 rounded-xl border border-border bg-badbg p-4 text-bad">
      <h2 className="text-base font-semibold">{FRIENDLY_ERROR[error.code]}</h2>
      {error.message && error.message !== FRIENDLY_ERROR[error.code] ? <p className="text-sm">{error.message}</p> : null}
      {hint ? <p className="text-sm">{hint}</p> : null}
      <p className="text-xs">Error code: <code>{error.code}</code> · Reference: <code>{error.requestId}</code></p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function Unauthorized({ role }: { role: Role | Role[] }) {
  const needed = Array.isArray(role) ? role.join(" or ") : role;
  return (
    <div role="alert" className="mx-auto max-w-xl space-y-3 rounded-xl border border-border bg-surface p-6">
      <h2 className="text-lg font-semibold">Sign in required</h2>
      <p className="text-sm text-muted">This page needs a <strong>{needed.replace(/_/g, " ")}</strong> account. Sign in with an account that has access, or return to the public site.</p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={ROUTES.signIn()}>Sign in</ButtonLink>
        <ButtonLink href={ROUTES.home()} variant="secondary">Back to home</ButtonLink>
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) { return <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-surface2", className)} />; }

export function ListingGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Loading results…</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-full" /><Skeleton className="h-8 w-1/3" />
        </div>
      ))}
    </div>
  );
}

/** Pagination: a plain link to the next cursor page (works without JS). */
export function LoadMoreLink({ href, label = "Load more" }: { href: string; label?: string }) {
  return (
    <div className="flex justify-center py-4">
      <Link href={href} scroll={false} className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-surface2">{label}</Link>
    </div>
  );
}
