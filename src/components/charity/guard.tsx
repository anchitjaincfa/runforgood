import Link from "next/link";
import type { ReactElement } from "react";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, Unauthorized } from "@/components/system";
import type { ApiErr } from "@/contract/result";
import type { Role } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";

export const CHARITY_ROLES: Role[] = ["charity_member", "charity_owner"];

/**
 * Maps a failed ApiResult to a never-blank view.
 * forbidden="role": FORBIDDEN means the signed-in demo role cannot use the workspace.
 * forbidden="resource": FORBIDDEN means the record belongs to another charity.
 */
export function ErrorView({ error, forbidden = "role" }: { error: ApiErr["error"]; forbidden?: "role" | "resource" }): ReactElement {
  if (error.code === "UNAUTHENTICATED" || (error.code === "FORBIDDEN" && forbidden === "role")) {
    return (
      <div className="space-y-3">
        <Unauthorized as="h1" role={CHARITY_ROLES} />
        <div className="mx-auto max-w-xl">
          <Banner tone="info">
            Demo roles: the <Link href={ROUTES.signIn()} className="underline">sign-in page</Link> lets you pick a demo role. Choose <strong>charity owner</strong> (can also invite members and delete listings) or <strong>charity member</strong>. No real account is created.
          </Banner>
        </div>
      </div>
    );
  }
  if (error.code === "FORBIDDEN") {
    return (
      <EmptyState
        as="h1"
        title="This listing belongs to another charity"
        body="You can only view and edit listings owned by your own charity. Check the link, or go back to your listings."
        action={<ButtonLink href={ROUTES.dash.listings()} variant="secondary">Back to my listings</ButtonLink>}
      />
    );
  }
  if (error.code === "NOT_FOUND") {
    return (
      <EmptyState as="h1" title="Not found" body={error.message || "We could not find that record."} action={<ButtonLink href={ROUTES.dash.listings()} variant="secondary">Back to my listings</ButtonLink>} />
    );
  }
  return <ErrorState as="h1" error={error} />;
}
