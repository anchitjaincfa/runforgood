import { z } from "zod";

// Allowlisted event catalog. Server rejects unknown names/props. NEVER email, message text, token, full URL.
const p = { listingSlug: z.string().max(120), raceSlug: z.string().max(80), view: z.enum(["table", "cards"]), reason: z.string().max(40), count: z.number().int(), template: z.string().max(60) };
export const ANALYTICS_EVENTS = {
  page_viewed: z.object({ route: z.string().max(80) }).strict(),
  board_viewed: z.object({ view: p.view.optional(), results: p.count.optional() }).strict(),
  filter_applied: z.object({ filter: z.string().max(30) }).strict(),
  listing_viewed: z.object({ listingSlug: p.listingSlug }).strict(),
  race_viewed: z.object({ raceSlug: p.raceSlug }).strict(),
  charity_viewed: z.object({ charitySlug: z.string().max(80) }).strict(),
  compare_used: z.object({ count: p.count }).strict(),
  finder_completed: z.object({ results: p.count }).strict(),
  planner_used: z.object({ weeks: p.count }).strict(),
  cost_calculated: z.object({ listingSlug: p.listingSlug.optional() }).strict(),
  listing_saved: z.object({ listingSlug: p.listingSlug }).strict(),
  preset_saved: z.object({}).strict(),
  alert_requested: z.object({ frequency: z.enum(["daily", "weekly"]) }).strict(),
  alert_confirmed: z.object({}).strict(),
  alert_unsubscribed: z.object({}).strict(),
  outbound_clicked: z.object({ listingSlug: p.listingSlug }).strict(),
  outcome_reported: z.object({ outcome: z.string().max(30) }).strict(),
  signal_posted: z.object({ signal: z.string().max(20) }).strict(),
  report_submitted: z.object({ reason: p.reason }).strict(),
  inquiry_submitted: z.object({ listingSlug: p.listingSlug }).strict(),
  charity_claimed: z.object({}).strict(),
  listing_created: z.object({}).strict(),
  listing_confirmed: z.object({ status: z.string().max(20) }).strict(),
  email_previewed: z.object({ template: p.template }).strict(),
  preview_mutation_simulated: z.object({ operation: z.string().max(40) }).strict(),
} as const;
export type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS;
