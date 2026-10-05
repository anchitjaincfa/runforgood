# Authorization matrix (frozen before UI work)
Roles: `anon`, `runner` (signed in), `charity_member`, `charity_owner`, `moderator`, `admin`, `service`. Per-operation role sets are in `src/contract/operations.ts` (`OPERATIONS[*].roles`) — that is the app-layer authority; the DB matrix below is the RLS authority. Both must agree (W1 tests).

## Schemas
- `runforgood_private` — NOT exposed to PostgREST: tokens (hashed), consent_log, inquiries, access_log, outbox, rate_limits, audit_log, events, signals, outcomes, saved_*, alert_subscriptions.
- `runforgood_api` — exposed: security_invoker views + RPCs with explicit GRANTs. Only place anon/authenticated read.
- `runforgood_security` — helper fns (SECURITY DEFINER, fixed `search_path`), not exposed.

## Table × role (C=create R=read U=update D=delete, `own`=row scoped to caller's charity/session, `—` none)
| Table | anon | runner | charity_member | charity_owner | moderator | admin | service |
|---|---|---|---|---|---|---|---|
| race_series/edition/event | R(view) | R | R | R | R | CRUD | CRUD |
| charity | R(view, public cols) | R | R own (full) U own | R/U own | RU | CRUD | CRUD |
| charity_membership | — | R self | R own org | CRUD own org (role ≤ owner) | R | CRUD | CRUD |
| charity_program | R(view) | R | CRU own | CRUD own | RU | CRUD | CRUD |
| listing | R(view: not hidden, not soft-deleted, not stale>30d by default) | R(view) | CRU own | CRUD own | RU(moderation cols) | CRUD | CRUD |
| listing_evidence | R(view, no assertedBy emails) | R(view) | C own | CRU own | CRUD | CRUD | CRUD |
| inquiry | C (via RPC, rate-limited) | C | R/U status own | R/U own | R (redacted) | R (redacted) | CRUD |
| alert_subscription | C (RPC) / token ops | own | — | — | — | R(redacted) | CRUD |
| saved_listing/preset | own session (RPC) | own | — | — | — | — | CRUD |
| report | C (RPC) | C | R own listings | R own listings | RU | CRUD | CRUD |
| outcome/signal | C (RPC) | C | R aggregate own | R aggregate own | R | R | CRUD |
| import/extraction | — | — | CRU own | CRU own | CRU | CRUD | CRUD |
| outreach_contact / source / duplicate / conflict | — | — | — | — | RU | CRUD | CRUD |
| audit_log | — | — | — | — | R(restricted) | R | C only (append-only; NO update/delete grant for any role) |
| outbox / rate_limits / consent_log / access_log | — | — | — | — | — | R(redacted) | CRUD |
| events (analytics) | C (RPC, allowlisted) | C | — | — | — | R | CRUD |

## Hard rules
1. Every table `ENABLE ROW LEVEL SECURITY`; every view `security_invoker = true`; `anon`/`authenticated` have NO grants on `runforgood_private`.
2. Membership checks go through `runforgood_security.is_charity_member(charity_id, min_role)` (SECURITY DEFINER, `SET search_path = ''`) — policies never subquery `charity_membership` directly (recursion).
3. Invitation INSERT: invited role must be ≤ inviter role (owner cannot create admin/moderator).
4. UPDATE policies always have BOTH `USING` and `WITH CHECK`; ownership/foreign-key columns are immutable via column grants.
5. Handle `auth.uid() IS NULL` explicitly (anon → deny unless the policy is a public-view policy).
6. Soft-deleted rows excluded in EVERY public view.
7. service-role client only in `src/lib/server/admin-client.ts` (`import "server-only"`), never `NEXT_PUBLIC_*`.
8. Tokens: random ≥ 32 bytes, stored sha256, expiry, single-use where noted; responses are account-enumeration-safe (same shape whether email exists).
9. Inquiry: message ≤ 1000 chars, no attachments, retained 90 days after edition close, access-logged, separate consent_share flag.
10. Authz tests (W1): anon, runner, member-of-A, owner-of-B, moderator, admin, service × every table/op; cross-charity read/write MUST fail. Run as role-simulated queries in rolled-back transactions.
