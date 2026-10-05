"use client";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div role="alert" className="mx-auto max-w-xl space-y-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-muted">An unexpected error stopped this page from loading. This is usually temporary. You can try again.</p>
      {error.digest ? <p className="text-xs text-muted">Reference: <code>{error.digest}</code></p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => reset()}>Try again</Button>
        <ButtonLink href={ROUTES.home()} variant="secondary">Back to home</ButtonLink>
      </div>
    </div>
  );
}
