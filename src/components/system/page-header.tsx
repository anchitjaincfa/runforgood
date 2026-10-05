import Link from "next/link";
import type { ReactNode } from "react";
import { PreviewNotSubmitted } from "@/components/ui/banner";
import { cn } from "@/components/ui/cn";
import { ROUTES } from "@/contract/routes";

export type Crumb = { label: string; href?: string };
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              {c.href && !last ? <Link href={c.href} className="inline-flex min-h-6 items-center underline-offset-2 hover:underline">{c.label}</Link> : <span aria-current={last ? "page" : undefined}>{c.label}</span>}
              {!last ? <span aria-hidden="true">/</span> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageHeader({ title, subtitle, actions, breadcrumbs }: { title: string; subtitle?: ReactNode; actions?: ReactNode; breadcrumbs?: Crumb[] }) {
  return (
    <div className="mx-auto max-w-6xl space-y-3 px-4 pb-4 pt-6">
      {breadcrumbs?.length ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          {subtitle ? <div className="max-w-3xl text-muted">{subtitle}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function SectionHeading({ children, id, as: As = "h2", className }: { children: ReactNode; id?: string; as?: "h2" | "h3" | "h4"; className?: string }) {
  return <As id={id} className={cn("text-lg font-semibold", className)}>{children}</As>;
}

export function StatCounter({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function FormShell({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="mx-auto max-w-2xl space-y-4 px-4 py-6" aria-label={title}>
      <header className="space-y-1">
        <h2 className="text-xl font-semibold">{title}</h2>
        {description ? <div className="text-sm text-muted">{description}</div> : null}
      </header>
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-6">{children}</div>
    </section>
  );
}

/** Render after any mutation; shows the preview banner when the response was simulated. */
export function SimulatedNotice({ simulated }: { simulated?: boolean }) { return simulated ? <PreviewNotSubmitted /> : null; }

export function ConsentNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted", className)}>
      By submitting you agree to our <Link href={ROUTES.privacy()} className="underline">Privacy policy</Link>.
    </p>
  );
}
