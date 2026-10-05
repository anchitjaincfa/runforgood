import { EmptyState } from "@/components/system";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";

/** Same message for any bad token. It never says whether an email address or alert exists. */
export function InvalidLink() {
  return <EmptyState title="This link is not valid" body="It may have expired or been copied incompletely. Open the most recent email we sent you, or sign up for alerts again." action={<ButtonLink href={ROUTES.spots()}>Browse spots</ButtonLink>} />;
}
