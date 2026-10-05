import { Badge } from "@/components/ui/badge";

/** Identity verification and official-partner verification are separate facts; both are stated in text. */
export function VerificationChips({ identityVerified, officialPartnerVerified }: { identityVerified: boolean; officialPartnerVerified: boolean }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Verification">
      <li><Badge tone={identityVerified ? "ok" : "neutral"}>{identityVerified ? "Identity verified" : "Identity not verified"}</Badge></li>
      <li><Badge tone={officialPartnerVerified ? "ok" : "neutral"}>{officialPartnerVerified ? "Official partner verified" : "Official partner not verified"}</Badge></li>
    </ul>
  );
}
