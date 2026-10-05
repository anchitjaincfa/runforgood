# Supabase API mapping (W1 proposal)

Mechanical guide for a future `SupabaseRepo`. Schemas: `runforgood_api` (exposed) -> `runforgood_private` (tables) -> `runforgood_security` (helpers).
All objects below are in `runforgood_api`. Three client identities exist:

| Identity | How the server connects | Used for |
|---|---|---|
| `anon` | anon key, no user JWT | public views, capability-token RPCs, `get_listing_signals`, `health` |
| `user` | anon key + the signed-in user's access token (so `auth.uid()` works) | charity workspace + staff views/RPCs |
| `service` | service-role key, **only** in `src/lib/server/admin-client.ts` | every RPC that creates data for unauthenticated callers, jobs, outbox, rate limiting, admin writes with no RPC |

## Conventions

* **Views** return snake_case columns; **RPCs** return `jsonb` already shaped like the contract output (camelCase). Money = integer minor units (`*_minor`, bigint -> JS number is safe < 2^53). Timestamps = ISO strings from PostgREST.
* **Errors (SQLSTATE -> ApiResult code)**: `RF400`, `23502`, `23514`, `22P02`, `22007`, `22023` -> `VALIDATION`; `RF401` -> `UNAUTHENTICATED`; `RF403`, `42501` -> `FORBIDDEN`; `RF404` -> `NOT_FOUND` (this is also what an unknown/expired/used token returns: never distinguish them); `RF409` -> `CONFLICT`. PostgREST returns the code in `error.code`.
* **Trust labels / badges** are NOT stored or computed in SQL beyond `freshness_status`. The repo feeds view rows to the engine (`trustLabel`, `toListingSummary`, `isPublicVisible`...). A `ListingRow` can be rebuilt from `v_listing_public` (column list below); `hidden`/`softDeletedAt` are absent because the view already excludes them (use `false`/`undefined`).
* **Default visibility**: `v_listing_public.default_visible` = not stale (>30d) OR roster-only. `includeStale=false` => `.eq('default_visible', true)`.
* **Owner key**: server derives `owner_key = sha256hex(rf_sid)` (or `"u:"+uid`), 8..128 chars, passes it to the saved/outcome/signal RPCs. Never the raw cookie.
* **Rate limiting**: call `consume_rate_limit` (service) before every service-only write RPC; key = sha256 hex of (ip + route).
* **Raw tokens**: server generates >=32 random bytes, stores only `sha256` via the RPC argument (`p_token_hash` as `\x...` hex bytea) and emails the raw token. Token-consuming RPCs take the RAW token and hash it in SQL.

## Column -> read-model mapping

### `v_listing_public` / `v_listing_full` / `v_my_listings` / `v_admin_listings` -> `ListingSummary` (+ `ListingDetail`)
| Column | Read-model field |
|---|---|
| `id`, `slug` | `id`, `slug` |
| `series_slug`, `race_name`, `race_year`, `event_slug`, `event_kind`, `race_city`, `race_region`, `race_country_code`, `race_start_at`, `race_timezone` | `race.{seriesSlug,name,year,eventSlug,eventKind,city,region,countryCode,startAt,timezone}` |
| `charity_slug`, `charity_name`, `charity_size`, `charity_causes` | `charity.{slug,name,size,causes}` |
| `listing_kind`, `application_status`, `inventory_level` | `listingKind`, `applicationStatus`, `inventoryLevel` |
| `currency`, `minimum_minor`, `registration_fee_minor`, `fundraising_is_liability` | `money.{currency,minimumMinor,registrationFeeMinor,fundraisingIsLiability}` |
| `deadline_at` | `deadlineAt` |
| `coaching`, `experience_required` | `capabilities.{coaching,experienceRequired}` |
| `verification_status`, `freshness_status`, `last_confirmed_at` | `trust.{verificationStatus,freshnessStatus,lastConfirmedAt}`; `trust.label` = engine `trustLabel` (needs `disputed`, `is_demo`, `listing_kind`) |
| `is_demo` | `isDemo` |
| detail: `charity_mission` | `charityMission` |
| detail: `perks`, `commitments` | `perks`, `commitments` |
| detail: `shortfall_policy`, `refund`, `transfer`, `deferral` | `policies.{shortfall,refund,transfer,deferral}` |
| detail: `minimum_age`, `residency`, `training_geography` | `constraints.{minimumAge,residency,trainingGeography}` |
| detail: `apply_url` | `application.applyUrl`; `applyAllowed`/`blockedReason` = engine (`toListingDetail`) |
| detail: `disputed`, `created_at`, `updated_at` | feeds engine / `ListingRow.createdAt` |
| `v_listing_full`/`v_my_listings`/`v_admin_listings` extras: `program_id`, `charity_id`, `event_id`, `hidden`, `disputed`, `soft_deleted_at`, `report_count` | `AdminListingRow.{hidden,disputed,softDeleted,reportCount}` (`softDeleted = soft_deleted_at != null`); `decisionTrace` = engine |
| `v_listing_evidence_public` (`listing_slug`, `field`, `source_type`, `source_url`, `observed_at`, `expires_at`) | `ListingDetail.evidence[]` = `EvidenceView` (no `assertedBy`: it can be an email, never exposed) |
| `get_listing_signals(p_slug)` -> `{contacted, looksOpen, looksClosed}` | `communitySignals` (feed to `toListingDetail`) |
| (none) | `alternatives` = static/engine copy, not DB |

### Other views
| View | Columns -> model |
|---|---|
| `v_race_public` (1 row per series x edition x event) | `RaceIndexItem`: group by `series_slug` -> `{seriesSlug, name=series_name, city, countryCode=country_code, editions[{year, status=edition_status, startAt=edition_start_at, eventSlugs}] , confirmedAcceptingCount=sum, unknownPartnerCount=sum}`. `RacePageView`: `lottery.{opensAt,closesAt,resultsAt}` = `lottery_*_at`, `officialUrl=official_url`, `timezone`, `eventKind=event_kind`, `startAt=event_start_at`, `isDemo=is_demo`, counts = `confirmed_accepting_count`/`unknown_partner_count` of that row; `minimumRange` from the listing rows; `faq`/`alternativeWays` static |
| `v_charity_public` | `CharityCard`: `slug,name,size,causes,identityVerified=identity_verified,officialPartnerVerified=official_partner_verified,openListingCount=open_listing_count,isDemo=is_demo`; `CharityPageView` adds `mission`, `website`, listings from `v_listing_public?charity_slug=eq.X`; `pastResults` not stored (unmapped, optional field) |
| `v_counters_public` (1 row) | `CountersView`: `confirmedAcceptingCount=confirmed_accepting_count`, `unknownPartnerCount=unknown_partner_count`, `demoCount=demo_count`, `charityCount=charity_count`, `raceCount=race_count`, `soonestDeadlineAt=soonest_deadline_at` |
| `v_my_charity` | `MyCharity`: CharityCard fields + `verification`, `partnership=partnership_status`; `members` from `v_my_members` (`userId=user_id`, `email`, `role`, `invitedAt=invited_at`, `acceptedAt=accepted_at`) |
| `v_my_templates` | `MessageTemplate {id,name,body}` |
| `v_my_embed_config` | `EmbedConfig {charitySlug=charity_slug, theme, maxItems=max_items}`; `snippet` built by app |
| `v_my_imports` | `ImportView {id,status,createdAt=created_at, rows}`; `rows` is jsonb already shaped `{rowNumber,listing,errors,warnings}` |
| `v_my_extractions` | `ExtractionView {id, sourceUrl=source_url, status, fields, sourceHash=source_hash, method, createdAt}` |
| `v_admin_charities` | `AdminCharityRow`: CharityCard + `verification`, `partnership=partnership_status`, `ownerEmail=owner_email`, `createdAt` |
| `v_admin_reports` | `ReportView`: `id,listingId=listing_id,listingSlug=listing_slug,reason,status,details,createdAt,resolutionNote=resolution_note` |
| `v_admin_audit` | `AuditEntry`: `id, at, actor, action, target, detail` |
| `v_admin_outreach` | `OutreachView`: `id,charityName=charity_name,contactEmail=contact_email,status,draft,notes,updatedAt=updated_at` |
| `v_admin_sources` | `SourceView`: `id,domain,allowed,robotsOk=robots_ok,lastCheckedAt=last_checked_at,lastHash=last_hash,changed` |
| `v_admin_duplicates` | `DuplicateView`: `id`, `similarity`, `reasons`; `a`/`b` = `ListingSummary` of `listing_a`/`listing_b` fetched from `v_admin_listings` |
| `v_admin_conflicts` | `EvidenceConflictView`: `id, listingId=listing_id, field, values` (jsonb `[{value,sourceType,observedAt}]`) |
| `v_freshness_audit` | `FreshnessAuditRow`: `listingId=listing_id, slug, charityName=charity_name, lastConfirmedAt, freshness=freshness_status, daysSince=days_since` |
| `v_admin_organizer_claims` | `OrganizerClaimView`: `id, seriesSlug=series_slug, contactEmail=contact_email, status, createdAt` |
| `v_admin_inquiries_redacted` | staff-only redacted inquiries (no message, masked email); not an operation, available for moderation tooling |

## Operation -> implementation

Legend: **V** = view, **R** = RPC, **S** = service-side (server action validates the app role from `ctx`, then uses the service-role client against `runforgood_private` through the admin client; there is no PostgREST path because `runforgood_private` is not exposed), **E** = engine post-processing on rows from the named view.

### Public reads (anon)
| Operation | Implementation |
|---|---|
| searchListings | V `v_listing_public` (all `default_visible` rows, or all when `includeStale`) -> **E** `searchListings`. SQL pushdown optional: `event_slug`, `application_status`, `currency`, `deadline_at`. |
| getListing | V `v_listing_public?slug=eq.X` + V `v_listing_evidence_public?listing_slug=eq.X` + R `get_listing_signals(p_slug)` -> **E** `toListingDetail`. |
| compareListings | V `v_listing_public?id=in.(...)` -> **E** `compareListings`. |
| getClosingSoon | V `v_listing_public` (`default_visible`, `deadline_at` asc, `freshness_status<>expired`) -> **E** `closingSoon`. |
| getCounters | V `v_counters_public` (single row). |
| listRaces | V `v_race_public` grouped as above. |
| getRacePage | V `v_race_public?series_slug=eq.X&year=eq.Y&event_slug=eq.Z` + V `v_listing_public` same triple -> **E** `racePageView`. |
| listCharities | V `v_charity_public` (`name.ilike.*q*`, `order=name`, range for paging). |
| getCharityPage | V `v_charity_public?slug=eq.X` + V `v_listing_public?charity_slug=eq.X`. |
| getAfterLottery | `v_counters_public` + closing-soon query; headline/steps static. |
| getGuide / listGuides | **Not DB**: static content in W11. |
| getFeedListings | V `v_listing_public?is_demo=eq.false&default_visible=eq.true`. |
| getEmbedListings | V `v_listing_public?charity_slug=eq.X&default_visible=eq.true&limit=maxItems` (maxItems comes from input; `v_my_embed_config` is not public). Demo rows keep `is_demo=true`. |
| spotFinder / planFundraising / calcCost | V `v_listing_public` rows -> **E** `rankFit` / `planFundraising` / `costExposure`. |
| getHealth | R `health()` (anon) + app adds `mode/adapter/commit`. |

### Runner mutations (all service-side calls; the server rate-limits first)
| Operation | Implementation |
|---|---|
| createAlert | R `create_alert(p_email,p_query,p_frequency,p_timezone,p_token_hash,p_expires_at,p_policy_version,p_accepted_at)` (**service**). Returns `{id, confirmationSent}`; if `confirmationSent` the server emails the raw token. The server MUST return the same HTTP body whether the email existed (`confirmationSent` is internal). |
| confirmAlert | R `confirm_alert(p_token)` (anon/user/service) -> `{id}`. |
| getAlertPrefs | R `get_alert_prefs(p_token)` -> `AlertPrefs` (camelCase jsonb; `quietHours` omitted when unset). |
| updateAlertPrefs | R `update_alert_prefs(p_token,p_frequency,p_query,p_quiet_start,p_quiet_end,p_timezone)` -> `AlertPrefs` (`quietHours.startHour/endHour` -> `p_quiet_start/p_quiet_end`). |
| unsubscribeAlert | R `unsubscribe_alert(p_token)` -> `{unsubscribed:true}` (always, even for unknown token). |
| exportMyData | R `export_my_data(p_token,p_owner_key)` (**service**) -> `MyDataExport`. |
| deleteMyData | R `delete_my_data(p_token,p_owner_key)` (**service**) -> `{deleted:true}`. |
| saveListing / unsaveListing | R `save_listing(p_owner_key,p_listing_id)` / `unsave_listing(...)` (**service**). |
| listSavedListings | R `list_saved(p_owner_key)` -> ids -> V `v_listing_public?id=in.(...)`. |
| savePreset / deletePreset / listPresets | R `save_preset(p_owner_key,p_name,p_query)` / `delete_preset(p_owner_key,p_id)` / `list_presets(p_owner_key)` (**service**) -> `SavedPreset`. |
| reportListing | R `report_listing(p_listing_id,p_reason,p_details,p_reporter_email)` (**service**) -> `{id}`. |
| recordOutbound | R `record_outbound(p_listing_id,p_owner_key)` (**service**) -> `{applyUrl}`; `RF409` = apply not allowed. |
| reportOutcome | R `report_outcome(p_listing_id,p_owner_key,p_outcome,p_note)` (**service**). |
| postSignal | R `post_signal(p_listing_id,p_owner_key,p_signal)` (**service**). |
| createInquiry | R `create_inquiry(p_listing_id,p_runner_name,p_runner_email,p_message,p_consent_share,p_policy_version)` (**service**) -> `{id}`. |
| recordEvent | R `record_event(p_name,p_session_id,p_props)` (**service**) after the TS allowlist check. |
| organizerClaim | R `create_organizer_claim(p_series_slug,p_contact_email,p_role,p_note)` (**service**). |

### Charity workspace (user JWT)
| Operation | Implementation |
|---|---|
| confirmListingByToken | R `confirm_listing_by_token(p_token,p_status,p_inventory_level,p_deadline_at)` (anon/user/service) -> `{listingId, applicationStatus}`. The dispatcher inserts the `confirmation_token` row (S) when it sends the reminder. |
| claimCharity | R `claim_charity(...)` (**service**, optionally `p_claimed_by`) -> `{charityId, verification:'pending'}`. |
| getMyCharity | V `v_my_charity` + V `v_my_members`. Several memberships: pass `p_charity_id` on RPCs; views return all. |
| listMyListings | V `v_my_listings` (`status` filter on `application_status`), `softDeleted` rows included -> filter in repo. |
| getMyListing | V `v_my_listings?id=eq.X` + V `v_listing_evidence_public` (own hidden listings: evidence read via RLS). |
| createListing | R `create_listing(p_input jsonb, p_charity_id)` (**user**, INVOKER) -> `{id, slug}`; `p_input` = `listingInput` camelCase. |
| updateListing | R `update_listing(p_id, p_patch jsonb)` (**user**, INVOKER); `p_patch` = `listingInput.partial()` camelCase keys only. |
| setListingStatus | R `set_listing_status(p_id,p_action,p_deadline_at)` (**user**) -> `{id, applicationStatus}`. Sets `last_confirmed_at` and promotes unverified/source_verified to charity_confirmed. |
| deleteListing | R `delete_listing(p_id)` (**user**, owner only) -> soft delete. |
| inviteMember | R `invite_member(p_email,p_role,p_token_hash,p_expires_at,p_charity_id)` (**user**, owner) -> `{invited:true}`; server emails the raw token. Invitee later calls R `accept_invitation(p_token)` (user JWT, email must match). |
| listInquiries | R `list_inquiries(p_status,p_limit,p_offset,p_charity_id)` (**user**) -> `{items:[InquiryView], total}`; access-logged. Cursor = offset. |
| updateInquiryStatus | R `update_inquiry_status(p_id,p_status)` (**user**, INVOKER). |
| listTemplates / saveTemplate | V `v_my_templates` / R `save_template(p_name,p_body,p_id,p_charity_id)`. |
| getCharityAnalytics | R `get_charity_analytics(p_charity_id)` -> `CharityAnalytics`. |
| getEmbedConfig / saveEmbedConfig | V `v_my_embed_config` / R `save_embed_config(p_theme,p_max_items,p_charity_id)`. |
| getImport | V `v_my_imports?id=eq.X`. |
| stageImport | **S** (validate CSV in app, insert `import_batch` + `import_row` with the service client; `charity_id` taken from `ctx`, never from input). **No RPC** (could be added later). |
| commitImport | **S** (creates listings via service client in one transaction; sets batch `committed`). |
| extractFromUrl | **S** (`safeFetch` + engine `extractFieldsFromHtml`, insert `extraction_run`; `charity_id` from ctx or null for staff). |
| reviewExtraction | **S** (update `extraction_run.status`, optional listing insert). |

### Admin / organizer (user JWT with staff role)
| Operation | Implementation |
|---|---|
| adminListCharities | V `v_admin_charities` (`status` -> `verification`). |
| adminVerifyCharity | R `verify_charity(p_charity_id,p_identity_verified,p_official_partner_verified,p_verification,p_note)`. |
| adminListReports | V `v_admin_reports`. |
| adminResolveReport | R `resolve_report(p_report_id,p_status,p_note)`. |
| adminListListings | V `v_admin_listings` (+ engine `decisionTrace`). |
| adminModerateListing | R `moderate_listing(p_listing_id,p_action,p_note)`. |
| adminListRaces | V `v_race_public` grouped (same as listRaces). |
| adminUpsertRace | **S** (admin-only upsert of series/edition/events via service client after `is_admin` check in app). No RPC. |
| adminListDuplicates | V `v_admin_duplicates` and/or **E** `findDuplicates`. |
| adminResolveDuplicate | **S** (update `duplicate_candidate.decision/decided_by`; `merge` = app logic). |
| adminListConflicts | V `v_admin_conflicts` and/or **E** `detectEvidenceConflicts`. |
| adminResolveConflict | **S** (update `evidence_conflict.chosen_value/resolved_*`). |
| adminFreshnessAudit | V `v_freshness_audit`. |
| adminListAudit | V `v_admin_audit` (RLS: admins all, moderators only listing/report/charity targets). Operation is ADMIN-only in `OPERATIONS`; moderators simply get fewer rows if ever allowed. |
| adminPreviewEmail | **Not DB** (template rendering in W10). |
| adminListOutreach / adminUpsertOutreach | V `v_admin_outreach` / **S** upsert `outreach_contact`. |
| adminListSources / adminUpsertSource | V `v_admin_sources` / **S** upsert `source_domain` (admin only). |
| adminListTriage | **E** `buildTriage` over `v_admin_listings` + `v_admin_sources` + `v_admin_conflicts` + `v_admin_duplicates`. |
| adminGetKpis | R `admin_kpi_inputs()` + `v_admin_listings` -> **E** `computeKpis`. |
| adminListOrganizerClaims | V `v_admin_organizer_claims`. |
| adminDecideOrganizerClaim | **S** (update `organizer_claim.status/decided_*`, admin only). |

### System / jobs (service)
| Operation | Implementation |
|---|---|
| runDailyJobs | R `run_daily_jobs()` -> `{alertsQueued, remindersQueued, hidden}` (`hidden` is always 0: no job hides listings). Retention: R `purge_expired_data()` scheduled separately. |
| dispatchOutbox | R `claim_outbox_batch(p_limit)` -> rows `{id,category,template,to_email,subject_id,payload,idempotency_key,attempts}`; after sending call R `complete_outbox(p_id,p_status,p_error)`. Digest content/tokens are built by the dispatcher, not in SQL. |
| (rate limiting) | R `consume_rate_limit(bucket_key_hash,action,capacity,refill_seconds,cost)` -> `[{allowed,remaining,retry_after_seconds}]` = `Limiter.consume` (`retryAfterSeconds`). |

### Operations that could not be fully mapped to a view/RPC
`getGuide`, `listGuides`, `adminPreviewEmail` (static/no data); `stageImport`, `commitImport`, `extractFromUrl`, `reviewExtraction`, `adminUpsertRace`, `adminResolveDuplicate`, `adminResolveConflict`, `adminUpsertOutreach`, `adminUpsertSource`, `adminDecideOrganizerClaim` (service-side only, no RPC); `CharityPageView.pastResults` (no column; optional). Each service-side op writes only after the app-layer role check from `OPERATIONS[*].roles`; the service client bypasses RLS, so those server actions MUST derive `charity_id`/actor from `ctx` and write an `audit_log` row.

## Ambiguities resolved (integrator: confirm or overrule)
1. **Where do anon/authenticated read?** AUTHZ says "no grants on runforgood_private" yet also wants `security_invoker` views. A security-invoker view needs the caller to hold SELECT on the base tables, so anon/authenticated hold *column-limited* SELECT on the 7 public catalog tables only (`race_series, race_edition, race_event, charity, charity_program, listing, listing_evidence`), RLS-filtered. `runforgood_private` is not exposed to PostgREST, and a tripwire in 0004 fails the migration if anon can read any other private table or write any table.
2. **Column grants are per DB role.** Moderator/admin-only columns (`hidden`, `disputed`, `soft_deleted_at`, `verification_status`, report status...) are not grantable to `authenticated` without also granting them to charity members, so moderator/admin writes go through DEFINER RPCs (`moderate_listing`, `resolve_report`, `verify_charity`) that check `is_staff()` and write `audit_log`. Direct UPDATE policies for staff exist only for content columns.
3. **Owner "CRUD charity_membership"**: owners may change `role`/remove members but cannot INSERT memberships (that would let an owner enrol any user id). Rows are created by `accept_invitation`, admin, or service. A "last owner" guard is NOT implemented (known gap).
4. **Anonymous writes are service-only.** Direct anon PostgREST calls cannot be rate limited by the DB, so `create_alert`, `report_listing`, `create_inquiry`, `record_*`, `post_signal`, `claim_charity`, `record_event`, saved/preset RPCs are `service_role` only; the Next.js server rate-limits via `consume_rate_limit` and passes hashed keys. Token RPCs (`confirm/get/update/unsubscribe alert`, `confirm_listing_by_token`) are also anon-callable because the 256-bit token is the credential and failures are uniform.
5. **Freshness boundaries**: engine doc says "fresh<=14d, aging 15-30d, stale>30d". SQL uses whole elapsed days (`floor(epoch/86400)`): 14.9 days = 14 = fresh. Never-confirmed => `stale`, except `official_roster_only` => `aging` (per the W1 brief; ENGINE-API.md says the roster label is handled by `trustLabel`). Verify against the engine's `daysBetween` rounding and the GOLDEN fixtures.
6. **Counters**: `confirmed_accepting_count`, `unknown_partner_count`, `demo_count` follow ENGINE-API.md exactly over `default_visible` rows (the `disputed` flag does not exclude a row from counts; only `verification_status` does). "unknown_partner = roster-only OR (inventory unknown AND not charity/admin confirmed)" interprets "unconfirmed". `charity_count` = verified public charities, `race_count` = distinct series, `soonest_deadline_at` = earliest future deadline among accepting visible listings: the doc does not define these three.
7. **`open_listing_count`** = visible, accepting, not expired, `default_visible` listings of the charity (not defined in the engine doc).
8. **Charity claims** always create `verification='pending'`, invisible publicly (charity policy only shows `email_domain_match|admin_verified`). Typing an email whose domain matches the website proves nothing, so `email_domain_match` must only be set after mailbox control is proven (invitation acceptance) or by staff.
9. **Alert tokens**: one token (sha256 stored) covers confirm + manage; at confirmation expiry extends to 365 days. Re-subscribing an existing unconfirmed/unsubscribed address silently re-issues a token; suppressed (bounced/complained) addresses are never re-enabled; max 5 subscriptions per address, extra ones are accepted silently (same response).
10. **Soft delete only**: `delete_listing` soft-deletes (owner). No authenticated DELETE grant on `listing`.
11. **Admin "R(redacted)" on alert/outbox/consent/rate-limit tables** is not exposed through views; admins see aggregates via `admin_kpi_inputs()` and inquiries via `v_admin_inquiries_redacted`.
12. **Import/extraction CRU for charity members** is realised server-side (service client, charity from ctx); members only have RLS SELECT on their own runs. Everything else in the AUTHZ matrix is implemented as written.
13. **Domain names**: enum domains are `runforgood_private.<snake_case>`; `ROLE` -> `app_role`, `OUTCOME` -> `outcome_kind`, `LISTING_SIGNAL` -> `listing_signal_kind` (table names `outcome`/`listing_signal` would clash with the table's composite type).
14. **`staff_role`** is the only source of moderator/admin (no JWT claim trusted). Staff are inserted by migration/service only.
