import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted">We could not find that page. The listing may have been removed or the link may be out of date.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <ButtonLink href={ROUTES.spots()}>Browse spots</ButtonLink>
        <ButtonLink href={ROUTES.home()} variant="secondary">Home</ButtonLink>
      </div>
    </div>
  );
}
