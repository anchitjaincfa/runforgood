# Run for Good — Plan v2 (supersedes v1; changes driven by Codex round 1)
Read PLAN.v1.md for the base feature list (all v1 features REMAIN in scope, now tiered T0/T1/T2). Below are the binding changes.

## A. Honesty & data model (responds to R1 #2,3,5,7,8,9)
- RACE vs EDITION: race(id, slug, name, org) 1—N edition(id, race_id, year, date, distance, tz, lottery_open/close/results dates, official_charity_url, charity_program_url, status). Spots attach to EDITIONS.
- Every spot carries PROVENANCE: source_type [official_roster | charity_confirmed | admin_verified | community_report | demo_seed], source_url, verified_by, verified_at, last_confirmed_at, confirmation_method. UI shows a status badge: "Confirmed by charity · 3d ago" / "Official roster listing — availability unknown" / "Unconfirmed" / "Demo". Availability is a tri-state enum {open, limited, unknown, waitlist, full, closed}; NEVER a fabricated integer. spots_remaining is optional + only shown when charity-reported.
- Freshness SLA: >14d unconfirmed → "Stale" badge + demoted; >30d → hidden from default board (still on charity page). Deadline in edition tz with time shown.
- DEMO QUARANTINE: demo_seed rows live behind is_demo=true; the whole public site shows a persistent banner in demo mode; demo spots are excluded from RSS/ICS/API/sitemap/JSON-LD/alerts emails/OG and noindex; demo charities have obviously-fictional names ("Demo Charity Alpha") — no real charity names are used as listings, no invented minimums attributed to real organizations. Real races/editions facts are limited to public basics (name, city, month) and marked "verify on official site".
- Runner cost model: min_fundraise, fundraising_is_liability (guarantee vs. goal), registration_fee, deadline_to_pay, shortfall_policy (card charged / none / unknown), refund/transfer policy, deferral policy, training geography, residency/age constraints, application fee. Cost calculator shows exposure ranges and "unknown" explicitly.
- No bib resale, no transfer facilitation. We are not an agent of any race/charity. Disclosures page: "how we make money & how ranking works": default sort = deadline soonest/freshness-verified; paid placement never changes organic rank; "Featured" is labeled "Sponsored" and separate slot (T2, preview only).
- Compliance docs (T0): Terms, Privacy, Data retention table, Listing policy, Takedown/correction policy, Charity verification policy, CAN-SPAM/GDPR/CASL-aware email policy (double opt-in, one-click unsubscribe, physical address footer, consent log, suppression list; outreach emails are manual/draft-only in v1 — no automated cold email).

## B. Product loop (R1 #1,2,4,12)
- T0 "validation release" first (deployable alone): one featured race edition + the multi-race schema; board with filters (race/edition, deadline, minimum, availability, cause), spot detail with provenance + outbound "Apply on charity's official page" link tracked (click events), report-a-problem, alerts signup (double opt-in, email sink in preview), charity claim + confirm-still-open flow (magic link one-click "Still open / Filled / Closed"), admin queue, Terms/Privacy/Methodology pages.
- T1: compare, calculator, spot-finder quiz, fundraising planner, race/charity pages, guides + JSON-LD, RSS/ICS/API read-only (non-demo only), charity dashboard with CSV import, inquiry inbox (with consent, retention, scoped access), outreach CRM (manual drafts), analytics dashboard, embed widget, saved filters/watchlist (magic link), after-the-lottery landing.
- T2: Stripe preview-only placement fee/feature slots, race-organizer claim, i18n/currency conversion with timestamp, A/B hero.
- Cold-start: supply = official public charity-partner rosters linked as "official roster (availability unknown)" entries created by admin/importer (with source URL) — honest by construction; charity confirmation upgrades the badge. Outreach CRM tracks the 50-charity campaign.

## C. Security/Privacy/Authz (R1 #6,14,16)
- Roles: anon, runner(auth), charity_member, charity_owner, moderator, admin, service. org model: charity_membership(user_id, charity_id, role) + invitation — no single owner_user_id.
- Authorization matrix committed at docs/AUTHZ.md BEFORE UI work: per table × role × op. RLS policies auto-tested with a cross-charity negative test suite (SQL tests run via migration check + vitest against a test namespace).
- Public data only via security-invoker views that exclude emails/tokens; tokens stored hashed (sha256) with expiry; account-enumeration-safe responses; inquiry messages capped, no attachments, retention 90d after edition close, charity-scoped access, access log, separate consent checkbox for sharing details with the charity; audit_log append-only (no update/delete grants).
- Verification tiers: unverified → email-domain-match → admin-verified (public IRS/charity registry lookup link, human check). EIN format validation only; we state we don't guarantee.

## D. Architecture & environments (R1 #15,17,20)
- One production Supabase schema `runforgood` in the shared project (READ pgrst.db_schemas first and append; never overwrite). Preview deployments: DEMO-ONLY mode flag (env APP_ENV=preview) → read-only demo adapter, no writes to DB, email sink, cron disabled. Only production APP_ENV writes to DB. Env identity asserted at startup and in server actions.
- Mock/fixture adapter implements the same repository interface (src/contract/repo.ts) → UI agents build against fixtures; a factory builds fixtures (no shared mutable IDs).
- Frozen INTEGRATION CONTRACT (merged before parallel work): types+zod, repository interfaces, route map & layout ownership, error envelope {ok,error:{code,message}}, auth/session helpers, design tokens + shared UI primitives (Button, Badge, Card, Table, Field, Banner, ProvenanceBadge, FreshnessBadge), env var names, OpenAPI for /api/v1 with examples, payload shapes with golden fixtures.
- Rate limiting: Postgres-backed token bucket table (works across serverless); honeypot + time-trap + per-IP/email buckets; escalation hook for Turnstile (T2).
- Email: Resend if key present else logged "outbox" table (sink) — no real sends without key; idempotency key per send; Vercel Cron daily (one route, idempotent via run-lock row). Free-tier budget documented in docs/CAPACITY.md.
- Analytics: first-party events table, sampled, no PII, 90d retention.

## E. Build protocol — serialized GitHub-only (R1 #18,19)
- P0 bootstrap serial by me: scaffold.yml (pinned create-next-app) → lockfile.yml → ci.yml (typecheck=next typegen&&tsc, lint, vitest, build; fast independent jobs) → verified green on main before any agent starts.
- Single integration owner (me) owns package.json, lockfile, contract/**, supabase/migrations/**, .github/**. Agents propose dependency/migration changes in a requests file docs/requests/<agent>.md; I apply.
- Each agent: own branch agent/<ws>, base SHA pinned in prompt, writes ONLY inside its file-tree prefix, pushes via Git Data API single atomic commit per batch (read HEAD → tree with base_tree → commit → PATCH ref force:false), then CI on that branch. I merge via /merges in order contract→schema→engine→UIs→admin→content, re-running CI each merge. DISK RULE paragraph in every agent prompt.
- Deploy: Vercel project from the private repo; verify deployment SHA == merged SHA; Playwright smoke vs preview in preview mode (anonymous browse, filter, spot detail, provenance badge, report form, stale hidden, demo banner, noindex headers). Rollback = re-alias prior deployment; migrations additive only.
- Quality gates: golden e2e across seams (seed→engine→UI payload), adversarial Codex review of integrated bundle, a11y axe check, no-demo-in-public-feeds test, tripwire tests (guard checks must assert non-empty matches).

## F. Metrics & launch guardrails (R1 #21)
Verified coverage %, median confirmation age, sampled accuracy audit, outbound-apply CTR, report rate, alert opt-in/unsub/complaint rates, charity response time. Guardrail: "live" (non-demo) mode stays OFF until ≥X verified listings and accuracy audit passes; ships in demo mode by default.
