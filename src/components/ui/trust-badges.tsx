import type { ListingSummary } from "@/contract/read-models";
import { Badge, type Tone } from "./badge";

const FRESH: Record<string, Tone> = { fresh: "ok", aging: "warn", stale: "bad", expired: "bad" };
const FRESH_LABEL: Record<string, string> = { fresh: "Fresh", aging: "Aging", stale: "Stale", expired: "Deadline passed" };
const VER: Record<string, Tone> = { admin_verified: "ok", charity_confirmed: "ok", source_verified: "info", unverified: "neutral", disputed: "bad" };

/** Renders derived trust state. Label text comes from engine badges.ts (trust.label) — never recompute here. */
export function ProvenanceBadge({ trust }: { trust: ListingSummary["trust"] }) {
  return <Badge tone={VER[trust.verificationStatus] ?? "neutral"} title={`Verification: ${trust.verificationStatus}`}>{trust.label}</Badge>;
}
export function FreshnessBadge({ trust }: { trust: ListingSummary["trust"] }) {
  return <Badge tone={FRESH[trust.freshnessStatus] ?? "neutral"} title={`Freshness: ${trust.freshnessStatus}`}>{FRESH_LABEL[trust.freshnessStatus] ?? trust.freshnessStatus}</Badge>;
}
export function DemoBadge() { return <Badge tone="warn" title="Illustrative data — not a real listing">Demo</Badge>; }
