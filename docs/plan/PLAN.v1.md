# Run for Good — Plan v1
Source: IdeaBrowser 2026-10-04 "Run for Good - Marathon Charity Platform". Thesis: NYC Marathon lottery took 240k+ applications, ~1% accepted; charity spots (670 NYRR charities, $80M raised) are the backup. Build a LIVE BOARD of every open charity spot in major marathons; runners filter by race / fundraising minimum / deadline; small charities list spots free at first (supply seeding), later charge charities $75–150 placement fee or runners a small finder fee. Start with one race + Airtable; email 50 charities; post in running subreddits after lottery results.

## 0. Constraints / non-goals
- Private GitHub repo anchitjaincfa/runforgood; NOTHING built on user's disk (Contents API / Git Data API / Actions as workstation). Subagents get an explicit DISK RULE.
- Vercel links for UI at the end. Free tiers only. Stripe/payments = preview-only (no keys).
- Honesty: race facts (names, cities, months) are public; fundraising minimums/deadlines/charity rosters are ILLUSTRATIVE SEED DATA, visibly labeled "Demo data — confirm with the charity". Never present invented numbers as real. We are NOT affiliated with NYRR/any race. No fabricated testimonials.
- Not a bib marketplace: we list official charity-partner spots only; never resell bibs.

## 1. Users & jobs
1. Runner (rejected from lottery): "find me any charity spot I can still get, for a race I can run, with a fundraising minimum I can hit, before deadline X".
2. Charity coordinator (small nonprofit): "list my unfilled spots in 5 minutes, get qualified runners, stop losing spots".
3. Admin/curator (us): verify charities, keep data fresh, moderate.
4. Race organizer (later): claim race page, official feed.

## 2. Feature set (exhaustive)
### Runner side
- Home: hero, live counters (open spots, charities, races, soonest deadline), "closing soon" strip, lottery-reject CTA.
- Board (/spots): table+card views; filters: race, city/country, month, distance (marathon/half), fundraising min (slider), deadline window, spot type (guaranteed bib / waitlist / team), cause category, charity size, "no experience needed", "has training program", "has fundraising coach", currency; sort by deadline, minimum, spots remaining, freshness; URL-synced filters; saved filter presets.
- Spot detail: race, charity, minimum, fee, deadline, spots remaining, what's included (jersey, coaching, cheer squad), commitments, fundraising-progress benchmarks, "last confirmed N days ago" freshness badge, apply/inquire form, share, add-to-calendar (ICS), report a problem.
- Race pages (/races/[slug]): facts, how lottery works, open-spot count, typical charity-minimum range (computed), timeline, FAQ, other ways in (time-qualifying, guaranteed entry, tours — informational only).
- Charity pages (/charities/[slug]): mission, causes, past results (labeled), open spots across races, verification status.
- Compare: select up to 4 spots, side-by-side (minimum, fee, deadline, perks, effective "cost to you").
- Fundraising planner: pick spot -> weekly target, suggested ask schedule, email/text templates, shareable progress page mock.
- "Can I afford it?" calculator: minimum + registration fee + travel optional.
- Eligibility quiz ("Spot Finder"): 6 questions -> ranked spots with reasons.
- Alerts: email-me when new spot matches filters / deadline in 7 days; double opt-in; unsubscribe; digest frequency.
- Watchlist (saved spots) without account via magic link; accounts via Supabase email magic link.
- Lottery-results mode: banner + landing page switch when a lottery drops (/after-the-lottery), pre-filled for rejected applicants.
- Guides (SEO): "how charity marathon spots work", "fundraising minimums explained", per-race guides, glossary, FAQ; JSON-LD (Event, FAQPage, Organization); sitemap, robots, OG images.
- Public feed: /feed.xml (RSS), /spots.ics, /api/v1/spots (JSON, rate-limited, CORS) for Reddit bots/newsletters.
### Charity side
- Claim/register charity: EIN-like field (format-validated only), website domain email check, status pending->verified by admin.
- Dashboard: spots list, add/edit/pause/close spot, bulk CSV upload, spots-filled counter, inquiries inbox (status: new/contacted/accepted/declined), runner message templates, expiry reminders ("still open?" weekly nudge keeps freshness), analytics (views, saves, inquiries, conversion).
- Free listing tier with placement-fee preview ($75–150) + "featured" upgrade (Stripe preview-only, no real charge).
- Embed widget (iframe/JS snippet) showing their open spots on their site.
### Admin
- Review queue (charities, spots, reports), freshness audit (stale >14d auto-hide), duplicate detection, CSV import of spots, race CRUD, audit log, outreach tracker (50-charity email campaign CRM: contacted/replied/listed), email template previews, KPI dashboard.
### Platform
- Supabase Postgres schema `runforgood` (RLS everywhere), Auth magic links, Next.js 16 App Router, TypeScript, Tailwind, Vercel. Server actions validated with zod. Rate limits, honeypot+turnstile-less spam guard, GDPR-style delete/export for alert subscribers, privacy/terms, accessibility (WCAG AA), responsive, dark mode, i18n-ready currency/date formatting.
- Observability: event table (analytics-lite), error boundary pages, health endpoint.
- Tests: vitest (domain engine: filters, sorting, freshness, matching), Playwright smoke on Vercel preview, contract tests for API shape.

## 3. Domain model
race(id, slug, name, city, country, date, distance, lottery_open/close dates, lottery_results_date, url)
charity(id, slug, name, mission, causes[], size, website, verified_status, owner_user_id, ein_format_ok)
spot(id, race_id, charity_id, type, min_fundraise_cents, currency, reg_fee_cents, deadline, spots_total, spots_remaining, perks[], commitments, last_confirmed_at, status[open|paused|filled|expired], source[charity|admin|import], is_demo)
inquiry(id, spot_id, runner_name, email, message, status), alert_subscription(id,email,filters jsonb,frequency,confirmed_at,token), saved_spot, report, event, audit_log, outreach_contact.

## 4. Architecture & agent work split (file-tree ownership, frozen contract)
- Contract package src/contract/*.ts: types, zod schemas, payload shapes, enums, demo tenant/ids.
- W1 schema+seed+RLS (supabase/**), W2 domain engine (src/lib/engine/** pure functions + tests), W3 runner UI (src/app/(public)/**), W4 charity dashboard (src/app/charity/**), W5 admin (src/app/admin/**), W6 SEO/content/guides/API/feeds, W7 alerts/email + cron, W8 CI/infra/Playwright.
- Integration pass: seed live data, golden e2e test, Codex review of integrated bundle.

## 5. Phases
P0 repo+scaffold+CI (Actions workstation: scaffold.yml, lockfile.yml) -> P1 contract+schema+seed+engine -> P2 parallel UI workstreams -> P3 integration + e2e -> P4 Codex review + fixes -> P5 deploy, smoke, Vercel links, docs/STATUS.md.

## 6. Risks
Stale data (mitigate: freshness badges, auto-hide, weekly nudges); trust (verification badges, report button); legal (no bib resale, disclaimers, no affiliation claims); cold-start supply (outreach CRM, free tier); fake data misuse (demo labels everywhere); spam (rate limits).

## 7. Success metrics
open spots listed, charities claimed, alerts confirmed, inquiries/spot, listing freshness %, time-to-list < 5 min.
