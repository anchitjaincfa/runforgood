-- =============================================================================
-- 0005_api_views_rpc.sql  (PROPOSAL)
-- runforgood_api: the ONLY schema exposed to PostgREST.
--   * views are security_invoker = true (RLS of the CALLER applies); public views also filter explicitly
--   * RPCs: SECURITY DEFINER + `set search_path = ''`, strict validation, explicit GRANT EXECUTE.
--     Charity-workspace RPCs are SECURITY INVOKER on purpose (RLS is the authorization).
--   * Error codes (SQLSTATE): RF400 validation, RF401 unauthenticated, RF403 forbidden, RF404 not
--     found / invalid or expired token (same code for both: no oracle), RF409 conflict/blocked.
--     Domain/CHECK violations (23514, 23502, 22P02, 22007, 22023) also mean VALIDATION.
--   * RPC jsonb results use the camelCase shape of src/contract (output of the matching operation);
--     views use snake_case columns (mapping in supabase/proposals/API.md).
--   * Service-only RPCs (anything that creates data or sends email for an unauthenticated caller) are
--     callable ONLY with the service_role key, so the Next.js server owns rate limiting + IP hashing.
-- =============================================================================

-- Pure counter predicates: ONE definition shared by v_counters_public, v_race_public, v_charity_public.
create or replace function runforgood_security.is_confirmed_accepting(
  p_application_status text, p_listing_kind text, p_verification_status text, p_inventory_level text, p_freshness text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_application_status = 'accepting'
     and p_listing_kind <> 'official_roster_only'
     and p_verification_status in ('charity_confirmed','admin_verified')
     and p_inventory_level in ('available','limited')
     and p_freshness <> 'expired'
$$;

create or replace function runforgood_security.is_unknown_partner(
  p_listing_kind text, p_inventory_level text, p_verification_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_listing_kind = 'official_roster_only'
      or (p_inventory_level = 'unknown' and p_verification_status not in ('charity_confirmed','admin_verified'))
$$;

revoke all on function runforgood_security.is_confirmed_accepting(text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.is_unknown_partner(text, text, text) from public, anon, authenticated, service_role;
grant execute on function runforgood_security.is_confirmed_accepting(text, text, text, text, text) to anon, authenticated, service_role;
grant execute on function runforgood_security.is_unknown_partner(text, text, text) to anon, authenticated, service_role;

-- Resolve "my charity": explicit id (must be a member at p_min_role) or the caller's only membership.
create or replace function runforgood_security.resolve_my_charity(p_charity_id uuid default null, p_min_role text default 'charity_member')
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_n integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = 'RF401';
  end if;
  if p_charity_id is not null then
    if not runforgood_security.is_charity_member(p_charity_id, p_min_role) then
      raise exception 'forbidden' using errcode = 'RF403';
    end if;
    return p_charity_id;
  end if;
  select count(*), min(m.charity_id::text)::uuid into v_n, v_id
    from runforgood_private.charity_membership m where m.user_id = v_uid;
  if v_n = 0 then
    raise exception 'forbidden' using errcode = 'RF403';
  elsif v_n > 1 then
    raise exception 'charity_id required' using errcode = 'RF400';
  end if;
  if not runforgood_security.is_charity_member(v_id, p_min_role) then
    raise exception 'forbidden' using errcode = 'RF403';
  end if;
  return v_id;
end
$$;
revoke all on function runforgood_security.resolve_my_charity(uuid, text) from public, anon, authenticated, service_role;
grant execute on function runforgood_security.resolve_my_charity(uuid, text) to authenticated, service_role;

-- Invoker RPCs call these two pure validators, so authenticated needs EXECUTE on them.
grant execute on function runforgood_security.norm_email(text) to authenticated, service_role;

-- =============================================================================
-- VIEWS (security_invoker = true)
-- =============================================================================

-- Public listing board row. Explicitly excludes hidden + soft-deleted rows (RLS does too), internal notes,
-- owner ids (created_by, program_id, event_id, charity_id) and anything inquiry related.
-- freshness_status is DERIVED here with the engine rule; default_visible = "not stale>30d, roster-only always".
create or replace view runforgood_api.v_listing_public with (security_invoker = true) as
select
  b.*,
  (b.freshness_status <> 'stale' or b.listing_kind = 'official_roster_only') as default_visible
from (
  select
    l.id, l.slug, l.listing_kind, l.application_status, l.inventory_level,
    l.currency, l.minimum_minor, l.registration_fee_minor, l.fundraising_is_liability, l.shortfall_policy,
    l.deadline_at, l.apply_url, l.verification_status, l.last_confirmed_at,
    l.perks, l.commitments, l.coaching, l.experience_required, l.refund, l.transfer, l.deferral,
    l.minimum_age, l.residency, l.training_geography, l.disputed, l.is_demo, l.created_at, l.updated_at,
    s.slug as series_slug, s.name as race_name, ed.year as race_year, ev.slug as event_slug, ev.kind as event_kind,
    s.city as race_city, s.region as race_region, s.country_code as race_country_code,
    ev.start_at as race_start_at, ed.timezone as race_timezone,
    c.slug as charity_slug, c.name as charity_name, c.size as charity_size, c.causes as charity_causes, c.mission as charity_mission,
    runforgood_security.derive_freshness(l.last_confirmed_at, l.deadline_at, l.listing_kind, now()) as freshness_status
  from runforgood_private.listing l
  join runforgood_private.charity_program p on p.id = l.program_id
  join runforgood_private.charity c on c.id = p.charity_id
  join runforgood_private.race_event ev on ev.id = l.event_id
  join runforgood_private.race_edition ed on ed.id = ev.edition_id
  join runforgood_private.race_series s on s.id = ed.series_id
  where l.hidden = false
    and l.soft_deleted_at is null
    and c.verification in ('email_domain_match','admin_verified')
) b;

-- Evidence for visible listings. NO asserted_by (may be an email).
create or replace view runforgood_api.v_listing_evidence_public with (security_invoker = true) as
select
  e.listing_id, l.slug as listing_slug, e.field, e.source_type, e.source_url, e.observed_at, e.expires_at
from runforgood_private.listing_evidence e
join runforgood_private.listing l on l.id = e.listing_id
where l.hidden = false and l.soft_deleted_at is null;

create or replace view runforgood_api.v_charity_public with (security_invoker = true) as
select
  c.slug, c.name, c.mission, c.causes, c.size, c.website, c.identity_verified, c.official_partner_verified,
  c.is_demo, c.city, c.region, c.country_code,
  (select count(*) from runforgood_api.v_listing_public lp
    where lp.charity_slug = c.slug and lp.default_visible
      and lp.application_status = 'accepting' and lp.freshness_status <> 'expired')::integer as open_listing_count
from runforgood_private.charity c
where c.verification in ('email_domain_match','admin_verified');

-- One row per race EVENT (series x edition x event) with the SAME counter definitions as computeCounters.
create or replace view runforgood_api.v_race_public with (security_invoker = true) as
select
  s.slug as series_slug, s.name as series_name, s.official_url, s.city, s.region, s.country_code, s.lat, s.lng, s.blurb, s.is_demo,
  ed.year, ed.status as edition_status, ed.start_at as edition_start_at, ed.timezone,
  ed.lottery_opens_at, ed.lottery_closes_at, ed.lottery_results_at,
  ev.slug as event_slug, ev.kind as event_kind, ev.distance_m, ev.start_at as event_start_at, ev.currency,
  coalesce(a.confirmed_accepting_count, 0)::integer as confirmed_accepting_count,
  coalesce(a.unknown_partner_count, 0)::integer as unknown_partner_count
from runforgood_private.race_series s
join runforgood_private.race_edition ed on ed.series_id = s.id
join runforgood_private.race_event ev on ev.edition_id = ed.id
left join lateral (
  select
    count(*) filter (where runforgood_security.is_confirmed_accepting(
      lp.application_status, lp.listing_kind, lp.verification_status, lp.inventory_level, lp.freshness_status)) as confirmed_accepting_count,
    count(*) filter (where runforgood_security.is_unknown_partner(
      lp.listing_kind, lp.inventory_level, lp.verification_status)) as unknown_partner_count
  from runforgood_api.v_listing_public lp
  where lp.series_slug = s.slug and lp.race_year = ed.year and lp.event_slug = ev.slug and lp.default_visible
) a on true;

-- Global counters. Definitions follow docs/ENGINE-API.md computeCounters (visible = default_visible):
--   confirmed_accepting: accepting AND kind<>roster AND verification charity_confirmed|admin_verified
--                        AND inventory available|limited AND not expired
--   unknown_partner:     roster-only OR (inventory unknown AND not charity/admin confirmed)
--   demo:                is_demo
-- charity_count / race_count / soonest_deadline_at follow the CountersView shape (see API.md ambiguity #6).
create or replace view runforgood_api.v_counters_public with (security_invoker = true) as
select
  (select count(*) from runforgood_api.v_listing_public v
    where v.default_visible and runforgood_security.is_confirmed_accepting(
      v.application_status, v.listing_kind, v.verification_status, v.inventory_level, v.freshness_status))::integer as confirmed_accepting_count,
  (select count(*) from runforgood_api.v_listing_public v
    where v.default_visible and runforgood_security.is_unknown_partner(
      v.listing_kind, v.inventory_level, v.verification_status))::integer as unknown_partner_count,
  (select count(*) from runforgood_api.v_listing_public v where v.default_visible and v.is_demo)::integer as demo_count,
  (select count(*) from runforgood_api.v_charity_public)::integer as charity_count,
  (select count(distinct r.series_slug) from runforgood_api.v_race_public r)::integer as race_count,
  (select min(v.deadline_at) from runforgood_api.v_listing_public v
    where v.default_visible and v.application_status = 'accepting' and v.deadline_at > now()) as soonest_deadline_at;

-- ---- RLS-bound "full" listing view: public rows for everyone, own rows (incl. hidden) for members, all for staff.
create or replace view runforgood_api.v_listing_full with (security_invoker = true) as
select
  l.id, l.slug, l.program_id, p.charity_id, l.event_id, l.listing_kind, l.application_status, l.inventory_level,
  l.currency, l.minimum_minor, l.registration_fee_minor, l.fundraising_is_liability, l.shortfall_policy,
  l.deadline_at, l.apply_url, l.verification_status, l.last_confirmed_at,
  l.perks, l.commitments, l.coaching, l.experience_required, l.refund, l.transfer, l.deferral,
  l.minimum_age, l.residency, l.training_geography,
  l.hidden, l.disputed, l.soft_deleted_at, l.is_demo, l.created_at, l.updated_at,
  s.slug as series_slug, s.name as race_name, ed.year as race_year, ev.slug as event_slug, ev.kind as event_kind,
  s.city as race_city, s.region as race_region, s.country_code as race_country_code,
  ev.start_at as race_start_at, ed.timezone as race_timezone,
  c.slug as charity_slug, c.name as charity_name, c.size as charity_size, c.causes as charity_causes, c.mission as charity_mission,
  runforgood_security.derive_freshness(l.last_confirmed_at, l.deadline_at, l.listing_kind, now()) as freshness_status,
  (select count(*) from runforgood_private.report r where r.listing_id = l.id)::integer as report_count
from runforgood_private.listing l
join runforgood_private.charity_program p on p.id = l.program_id
join runforgood_private.charity c on c.id = p.charity_id
join runforgood_private.race_event ev on ev.id = l.event_id
join runforgood_private.race_edition ed on ed.id = ev.edition_id
join runforgood_private.race_series s on s.id = ed.series_id;

create or replace view runforgood_api.v_my_listings with (security_invoker = true) as
select * from runforgood_api.v_listing_full f
where runforgood_security.is_program_member(f.program_id, 'charity_member');

create or replace view runforgood_api.v_admin_listings with (security_invoker = true) as
select * from runforgood_api.v_listing_full f
where runforgood_security.is_staff();

create or replace view runforgood_api.v_freshness_audit with (security_invoker = true) as
select
  f.id as listing_id, f.slug, f.charity_name, f.last_confirmed_at, f.freshness_status,
  case when f.last_confirmed_at is null then null
       else floor(extract(epoch from (now() - f.last_confirmed_at)) / 86400)::integer end as days_since
from runforgood_api.v_listing_full f
where runforgood_security.is_staff() and f.hidden = false and f.soft_deleted_at is null;

create or replace view runforgood_api.v_my_charity with (security_invoker = true) as
select
  c.id, c.slug, c.name, c.mission, c.causes, c.size, c.website, c.identity_verified, c.official_partner_verified,
  c.verification, c.is_demo, c.city, c.region, c.country_code,
  (select p.partnership_status from runforgood_private.charity_program p
    where p.charity_id = c.id order by p.created_at desc limit 1) as partnership_status
from runforgood_private.charity c
where runforgood_security.is_charity_member(c.id, 'charity_member');

-- Members + pending invitations (invitations are only visible to owners by RLS).
create or replace view runforgood_api.v_my_members with (security_invoker = true) as
select m.charity_id, m.user_id, m.email, m.role, null::timestamptz as invited_at, m.created_at as accepted_at
from runforgood_private.charity_membership m
where runforgood_security.is_charity_member(m.charity_id, 'charity_member')
union all
select i.charity_id, null::uuid, i.email, i.role, i.created_at, null::timestamptz
from runforgood_private.charity_invitation i
where i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  and runforgood_security.is_charity_member(i.charity_id, 'charity_owner');

create or replace view runforgood_api.v_my_templates with (security_invoker = true) as
select t.id, t.charity_id, t.name, t.body
from runforgood_private.message_template t
where runforgood_security.is_charity_member(t.charity_id, 'charity_member');

create or replace view runforgood_api.v_my_embed_config with (security_invoker = true) as
select e.charity_id, c.slug as charity_slug, e.theme, e.max_items
from runforgood_private.embed_config e
join runforgood_private.charity c on c.id = e.charity_id
where runforgood_security.is_charity_member(e.charity_id, 'charity_member');

create or replace view runforgood_api.v_my_imports with (security_invoker = true) as
select b.id, b.charity_id, b.status, b.created_at,
  (select coalesce(jsonb_agg(jsonb_build_object('rowNumber', r.row_number, 'listing', r.listing, 'errors', r.errors, 'warnings', r.warnings) order by r.row_number), '[]'::jsonb)
     from runforgood_private.import_row r where r.batch_id = b.id) as rows
from runforgood_private.import_batch b
where runforgood_security.is_charity_member(b.charity_id, 'charity_member') or runforgood_security.is_staff();

create or replace view runforgood_api.v_my_extractions with (security_invoker = true) as
select x.id, x.charity_id, x.source_url, x.status, x.fields, x.source_hash, x.method, x.created_at
from runforgood_private.extraction_run x
where (x.charity_id is not null and runforgood_security.is_charity_member(x.charity_id, 'charity_member'))
   or runforgood_security.is_staff();

-- ---- Staff views (explicit is_staff() gate + RLS on the base tables)
create or replace view runforgood_api.v_admin_charities with (security_invoker = true) as
select
  c.id, c.slug, c.name, c.mission, c.causes, c.size, c.website, c.identity_verified, c.official_partner_verified,
  c.verification, c.is_demo, c.city, c.region, c.country_code, c.created_at,
  (select p.partnership_status from runforgood_private.charity_program p
    where p.charity_id = c.id order by p.created_at desc limit 1) as partnership_status,
  (select cc.contact_email from runforgood_private.charity_claim cc
    where cc.charity_id = c.id order by cc.created_at desc limit 1) as owner_email,
  (select count(*) from runforgood_api.v_listing_public lp
    where lp.charity_slug = c.slug and lp.default_visible and lp.application_status = 'accepting'
      and lp.freshness_status <> 'expired')::integer as open_listing_count
from runforgood_private.charity c
where runforgood_security.is_staff();

create or replace view runforgood_api.v_admin_reports with (security_invoker = true) as
select r.id, r.listing_id, l.slug as listing_slug, r.reason, r.status, r.details, r.created_at, r.resolution_note
from runforgood_private.report r
join runforgood_private.listing l on l.id = r.listing_id
where runforgood_security.is_staff();

-- audit_log RLS: admins see everything, moderators only listing/report/charity targets.
create or replace view runforgood_api.v_admin_audit with (security_invoker = true) as
select
  a.id, a.at,
  (a.actor_role || coalesce(':' || a.actor_id::text, '')) as actor,
  a.action, (a.target_type || coalesce(':' || a.target_id, '')) as target,
  a.detail ->> 'summary' as detail, a.detail as detail_json
from runforgood_private.audit_log a
where runforgood_security.is_staff();

create or replace view runforgood_api.v_admin_outreach with (security_invoker = true) as
select o.id, o.charity_name, o.contact_email, o.status, o.draft, o.notes, o.updated_at
from runforgood_private.outreach_contact o
where runforgood_security.is_staff();

create or replace view runforgood_api.v_admin_sources with (security_invoker = true) as
select d.id, d.domain, d.allowed, d.robots_ok, d.last_checked_at, d.last_hash,
  coalesce((select sn.changed from runforgood_private.source_snapshot sn where sn.domain_id = d.id order by sn.fetched_at desc limit 1), false) as changed
from runforgood_private.source_domain d
where runforgood_security.is_staff();

create or replace view runforgood_api.v_admin_duplicates with (security_invoker = true) as
select dc.id, dc.listing_a, dc.listing_b, dc.similarity, dc.reasons, dc.decision
from runforgood_private.duplicate_candidate dc
where runforgood_security.is_staff() and dc.decision is null;

create or replace view runforgood_api.v_admin_conflicts with (security_invoker = true) as
select ec.id, ec.listing_id, ec.field, ec.conflict_values as "values", ec.chosen_value, ec.resolved_at
from runforgood_private.evidence_conflict ec
where runforgood_security.is_staff() and ec.resolved_at is null;

create or replace view runforgood_api.v_admin_organizer_claims with (security_invoker = true) as
select oc.id, s.slug as series_slug, oc.contact_email, oc.status, oc.created_at
from runforgood_private.organizer_claim oc
join runforgood_private.race_series s on s.id = oc.series_id
where runforgood_security.is_staff();

-- Inquiries for staff: REDACTED (no message body, masked email).
create or replace view runforgood_api.v_admin_inquiries_redacted with (security_invoker = true) as
select
  i.id, i.listing_id, l.slug as listing_slug, i.charity_id, i.status, i.created_at,
  (left(split_part(i.runner_email, '@', 1), 1) || '***@' || split_part(i.runner_email, '@', 2)) as runner_email_masked
from runforgood_private.inquiry i
join runforgood_private.listing l on l.id = i.listing_id
where runforgood_security.is_staff();

-- View grants: nothing to PUBLIC; public views to anon; everything to authenticated/service (RLS decides rows).
revoke all on all tables in schema runforgood_api from public, anon, authenticated;
grant select on runforgood_api.v_listing_public, runforgood_api.v_listing_evidence_public,
  runforgood_api.v_charity_public, runforgood_api.v_race_public, runforgood_api.v_counters_public
  to anon, authenticated, service_role;
grant select on runforgood_api.v_listing_full, runforgood_api.v_my_listings, runforgood_api.v_my_charity,
  runforgood_api.v_my_members, runforgood_api.v_my_templates, runforgood_api.v_my_embed_config,
  runforgood_api.v_my_imports, runforgood_api.v_my_extractions,
  runforgood_api.v_admin_listings, runforgood_api.v_freshness_audit, runforgood_api.v_admin_charities,
  runforgood_api.v_admin_reports, runforgood_api.v_admin_audit, runforgood_api.v_admin_outreach,
  runforgood_api.v_admin_sources, runforgood_api.v_admin_duplicates, runforgood_api.v_admin_conflicts,
  runforgood_api.v_admin_organizer_claims, runforgood_api.v_admin_inquiries_redacted
  to authenticated, service_role;

-- =============================================================================
-- PUBLIC / RUNNER RPCs  (SECURITY DEFINER)
-- =============================================================================

-- ---- create_alert (service only: the server mints the raw token, emails it, passes only sha256 here)
create or replace function runforgood_api.create_alert(
  p_email text, p_query jsonb, p_frequency text, p_timezone text,
  p_token_hash bytea, p_expires_at timestamptz, p_policy_version text, p_accepted_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := runforgood_security.norm_email(p_email);
  v_hash text;
  v_id uuid;
  v_confirmed timestamptz;
  v_unsub timestamptz;
  v_suppressed timestamptz;
  v_count integer;
  v_send boolean := false;
begin
  if p_frequency is null or p_frequency not in ('daily','weekly') then
    raise exception 'invalid frequency' using errcode = 'RF400';
  end if;
  if p_query is null or jsonb_typeof(p_query) <> 'object' or octet_length(p_query::text) > 4096 then
    raise exception 'invalid query' using errcode = 'RF400';
  end if;
  if p_timezone is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_timezone) then
    raise exception 'invalid timezone' using errcode = 'RF400';
  end if;
  if p_token_hash is null or octet_length(p_token_hash) <> 32 then
    raise exception 'invalid token hash' using errcode = 'RF400';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '400 days' then
    raise exception 'invalid expiry' using errcode = 'RF400';
  end if;
  if p_policy_version is null or char_length(p_policy_version) not between 1 and 40
     or p_accepted_at is null or p_accepted_at > now() + interval '5 minutes' then
    raise exception 'invalid consent' using errcode = 'RF400';
  end if;

  v_hash := md5(p_query::text);

  select a.id, a.confirmed_at, a.unsubscribed_at, a.suppressed_at
    into v_id, v_confirmed, v_unsub, v_suppressed
    from runforgood_private.alert_subscription a
   where a.email = v_email and a.query_hash = v_hash and a.frequency = p_frequency;

  if found then
    -- Existing address: never reveal it. Re-issue a confirmation only if it is still unconfirmed or was
    -- voluntarily unsubscribed; a bounce/complaint suppression stays suppressed.
    if v_suppressed is null and (v_confirmed is null or v_unsub is not null) then
      update runforgood_private.alert_subscription a
         set token_hash = p_token_hash, expires_at = p_expires_at, timezone = p_timezone,
             confirmed_at = null, unsubscribed_at = null, updated_at = now()
       where a.id = v_id;
      v_send := true;
    end if;
  else
    select count(*) into v_count from runforgood_private.alert_subscription a where a.email = v_email;
    if v_count >= 5 then
      v_id := gen_random_uuid();          -- cap reached: same response shape, nothing stored
    else
      insert into runforgood_private.alert_subscription (email, query, query_hash, frequency, timezone, token_hash, expires_at)
      values (v_email, p_query, v_hash, p_frequency, p_timezone, p_token_hash, p_expires_at)
      returning id into v_id;
      insert into runforgood_private.consent_log (purpose, subject_id, email_hash, policy_version, accepted_at)
      values ('alert_subscribe', v_id, sha256(convert_to(v_email, 'UTF8')), p_policy_version, p_accepted_at);
      v_send := true;
    end if;
  end if;

  return jsonb_build_object('id', v_id, 'confirmationSent', v_send);
end
$$;

-- ---- confirm_alert (capability token; same error for unknown/expired)
create or replace function runforgood_api.confirm_alert(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_id uuid;
begin
  update runforgood_private.alert_subscription a
     set confirmed_at = coalesce(a.confirmed_at, now()),
         expires_at = now() + interval '365 days'          -- manage-link validity starts at confirmation
   where a.token_hash = v_hash and a.expires_at > now()
     and a.unsubscribed_at is null and a.suppressed_at is null
  returning a.id into v_id;
  if v_id is null then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  return jsonb_build_object('id', v_id);
end
$$;

create or replace function runforgood_api.get_alert_prefs(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  a runforgood_private.alert_subscription%rowtype;
begin
  select * into a from runforgood_private.alert_subscription s
   where s.token_hash = v_hash and s.expires_at > now() and s.unsubscribed_at is null;
  if not found then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id', a.id, 'email', a.email, 'query', a.query, 'frequency', a.frequency,
    'confirmedAt', a.confirmed_at,
    'quietHours', case when a.quiet_start_hour is null then null
                       else jsonb_build_object('startHour', a.quiet_start_hour, 'endHour', a.quiet_end_hour) end,
    'timezone', a.timezone,
    'history', coalesce((
        select jsonb_agg(jsonb_build_object('sentAt', h.sent_at, 'category', h.category, 'reason', h.template) order by h.sent_at desc)
          from (select o.sent_at, o.category, o.template from runforgood_private.outbox o
                 where o.subject_id = a.id and o.status = 'sent' order by o.sent_at desc limit 20) h
      ), '[]'::jsonb)
  )) || jsonb_build_object('query', a.query);   -- strip_nulls must not drop an empty-object query
end
$$;

create or replace function runforgood_api.update_alert_prefs(
  p_token text, p_frequency text default null, p_query jsonb default null,
  p_quiet_start integer default null, p_quiet_end integer default null, p_timezone text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_id uuid;
begin
  if p_frequency is not null and p_frequency not in ('daily','weekly') then
    raise exception 'invalid frequency' using errcode = 'RF400';
  end if;
  if p_query is not null and (jsonb_typeof(p_query) <> 'object' or octet_length(p_query::text) > 4096) then
    raise exception 'invalid query' using errcode = 'RF400';
  end if;
  if (p_quiet_start is null) <> (p_quiet_end is null)
     or p_quiet_start not between 0 and 23 or p_quiet_end not between 0 and 23 then
    raise exception 'invalid quiet hours' using errcode = 'RF400';
  end if;
  if p_timezone is not null and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_timezone) then
    raise exception 'invalid timezone' using errcode = 'RF400';
  end if;

  update runforgood_private.alert_subscription a
     set frequency = coalesce(p_frequency, a.frequency),
         query = coalesce(p_query, a.query),
         query_hash = case when p_query is null then a.query_hash else md5(p_query::text) end,
         quiet_start_hour = coalesce(p_quiet_start, a.quiet_start_hour),
         quiet_end_hour = coalesce(p_quiet_end, a.quiet_end_hour),
         timezone = coalesce(p_timezone, a.timezone),
         updated_at = now()
   where a.token_hash = v_hash and a.expires_at > now() and a.unsubscribed_at is null
  returning a.id into v_id;
  if v_id is null then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  return runforgood_api.get_alert_prefs(p_token);
exception
  when unique_violation then
    raise exception 'duplicate subscription' using errcode = 'RF409';
end
$$;

-- Unsubscribe always succeeds from the caller's point of view (no token oracle); expired tokens still unsubscribe.
create or replace function runforgood_api.unsubscribe_alert(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_id uuid;
  v_email text;
begin
  update runforgood_private.alert_subscription a
     set unsubscribed_at = coalesce(a.unsubscribed_at, now()), updated_at = now()
   where a.token_hash = v_hash
  returning a.id, a.email into v_id, v_email;
  if v_id is not null then
    insert into runforgood_private.consent_log (purpose, subject_id, email_hash, policy_version, accepted_at)
    values ('alert_withdraw', v_id, sha256(convert_to(v_email, 'UTF8')), 'withdrawn', now());
  end if;
  return jsonb_build_object('unsubscribed', true);
end
$$;

-- export_my_data / delete_my_data: service only (the server supplies the cookie-derived owner_key).
create or replace function runforgood_api.export_my_data(p_token text, p_owner_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_email text;
begin
  select a.email into v_email from runforgood_private.alert_subscription a
   where a.token_hash = v_hash and a.expires_at > now();
  if v_email is null then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  if p_owner_key is not null and char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  return jsonb_build_object(
    'generatedAt', now(),
    'alerts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'email', a.email, 'query', a.query, 'frequency', a.frequency, 'confirmedAt', a.confirmed_at,
        'timezone', a.timezone, 'history', '[]'::jsonb) order by a.created_at)
      from runforgood_private.alert_subscription a where a.email = v_email), '[]'::jsonb),
    'savedListingIds', coalesce((
      select jsonb_agg(sl.listing_id order by sl.created_at)
      from runforgood_private.saved_listing sl where sl.owner_key = p_owner_key), '[]'::jsonb),
    'presets', coalesce((
      select jsonb_agg(jsonb_build_object('id', sp.id, 'name', sp.name, 'query', sp.query, 'createdAt', sp.created_at) order by sp.created_at)
      from runforgood_private.saved_preset sp where sp.owner_key = p_owner_key), '[]'::jsonb),
    'outcomes', coalesce((
      select jsonb_agg(jsonb_build_object('listingId', o.listing_id, 'outcome', o.outcome, 'at', o.created_at) order by o.created_at)
      from runforgood_private.outcome o where o.owner_key = p_owner_key), '[]'::jsonb)
  );
end
$$;

create or replace function runforgood_api.delete_my_data(p_token text, p_owner_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_email text;
begin
  select a.email into v_email from runforgood_private.alert_subscription a
   where a.token_hash = v_hash and a.expires_at > now();
  if v_email is null then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  if p_owner_key is not null and char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  delete from runforgood_private.alert_subscription a where a.email = v_email;
  update runforgood_private.outbox o set to_email = 'redacted@invalid.example', payload = '{}'::jsonb where o.to_email = v_email;
  delete from runforgood_private.inquiry i where lower(i.runner_email) = v_email;
  update runforgood_private.report r set reporter_email = null where lower(r.reporter_email) = v_email;
  if p_owner_key is not null then
    delete from runforgood_private.saved_listing sl where sl.owner_key = p_owner_key;
    delete from runforgood_private.saved_preset sp where sp.owner_key = p_owner_key;
    delete from runforgood_private.outcome o where o.owner_key = p_owner_key;
    delete from runforgood_private.listing_signal ls where ls.owner_key = p_owner_key;
  end if;
  perform runforgood_security.write_audit('delete_my_data', 'alert', null,
    jsonb_build_object('summary', 'runner data deleted', 'emailHash', encode(sha256(convert_to(v_email, 'UTF8')), 'hex')));
  return jsonb_build_object('deleted', true);
end
$$;

-- ---- report_listing / create_inquiry / outbound / outcome / signal (service only)
create or replace function runforgood_api.report_listing(
  p_listing_id uuid, p_reason text, p_details text default null, p_reporter_email text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_id uuid;
begin
  if p_details is not null and char_length(p_details) > 1000 then
    raise exception 'details too long' using errcode = 'RF400';
  end if;
  if p_reporter_email is not null then
    v_email := runforgood_security.norm_email(p_reporter_email);
  end if;
  if not exists (select 1 from runforgood_private.listing l
                  where l.id = p_listing_id and l.hidden = false and l.soft_deleted_at is null) then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  insert into runforgood_private.report (listing_id, reason, details, reporter_email)
  values (p_listing_id, p_reason, nullif(btrim(p_details), ''), v_email)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end
$$;

create or replace function runforgood_api.create_inquiry(
  p_listing_id uuid, p_runner_name text, p_runner_email text, p_message text, p_consent_share boolean,
  p_policy_version text default 'unspecified')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := runforgood_security.norm_email(p_runner_email);
  v_name text := btrim(coalesce(p_runner_name, ''));
  v_msg text := btrim(coalesce(p_message, ''));
  v_start timestamptz;
  v_id uuid;
begin
  if p_consent_share is distinct from true then
    raise exception 'consent_share must be true' using errcode = 'RF400';
  end if;
  if char_length(v_name) not between 1 and 80 or char_length(v_msg) not between 1 and 1000 then
    raise exception 'invalid name or message' using errcode = 'RF400';
  end if;
  select ed.start_at into v_start
    from runforgood_private.listing l
    join runforgood_private.race_event ev on ev.id = l.event_id
    join runforgood_private.race_edition ed on ed.id = ev.edition_id
   where l.id = p_listing_id and l.hidden = false and l.soft_deleted_at is null;
  if not found then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  insert into runforgood_private.inquiry (listing_id, runner_name, runner_email, message, consent_share, retain_until)
  values (p_listing_id, v_name, v_email, v_msg, true, greatest(v_start, now()) + interval '90 days')
  returning id into v_id;
  insert into runforgood_private.consent_log (purpose, subject_id, email_hash, policy_version, accepted_at)
  values ('inquiry_share', v_id, sha256(convert_to(v_email, 'UTF8')), coalesce(nullif(p_policy_version, ''), 'unspecified'), now());
  return jsonb_build_object('id', v_id);
end
$$;

create or replace function runforgood_api.record_outbound(p_listing_id uuid, p_owner_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l runforgood_private.listing%rowtype;
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  select * into l from runforgood_private.listing x
   where x.id = p_listing_id and x.hidden = false and x.soft_deleted_at is null;
  if not found then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  -- engine applyAllowed=false cases: no url, roster-only, closed, filled, expired, disputed
  if l.apply_url is null or l.listing_kind = 'official_roster_only' or l.application_status in ('closed','filled')
     or l.disputed or (l.deadline_at is not null and l.deadline_at < now()) then
    raise exception 'apply not allowed' using errcode = 'RF409';
  end if;
  insert into runforgood_private.outcome (listing_id, owner_key, outcome) values (l.id, p_owner_key, 'outbound_clicked');
  return jsonb_build_object('applyUrl', l.apply_url);
end
$$;

create or replace function runforgood_api.report_outcome(p_listing_id uuid, p_owner_key text, p_outcome text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'note too long' using errcode = 'RF400';
  end if;
  if not exists (select 1 from runforgood_private.listing l
                  where l.id = p_listing_id and l.hidden = false and l.soft_deleted_at is null) then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  insert into runforgood_private.outcome (listing_id, owner_key, outcome, note)
  values (p_listing_id, p_owner_key, p_outcome, nullif(btrim(p_note), ''));
  return jsonb_build_object('recorded', true);
end
$$;

create or replace function runforgood_api.post_signal(p_listing_id uuid, p_owner_key text, p_signal text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  if not exists (select 1 from runforgood_private.listing l
                  where l.id = p_listing_id and l.hidden = false and l.soft_deleted_at is null) then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  insert into runforgood_private.listing_signal (listing_id, owner_key, signal)
  values (p_listing_id, p_owner_key, p_signal)
  on conflict on constraint listing_signal_owner_key do update set created_at = now();
  return jsonb_build_object('recorded', true);
end
$$;

-- Aggregate community signals for a visible listing (counts only; callable by anyone).
create or replace function runforgood_api.get_listing_signals(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'contacted',   count(*) filter (where s.signal = 'contacted'),
    'looksOpen',   count(*) filter (where s.signal = 'looks_open'),
    'looksClosed', count(*) filter (where s.signal = 'looks_closed'))
  from runforgood_private.listing l
  left join runforgood_private.listing_signal s on s.listing_id = l.id
  where l.slug = p_slug and l.hidden = false and l.soft_deleted_at is null
$$;

-- ---- saved listings / presets (service only; owner_key supplied by the server)
create or replace function runforgood_api.save_listing(p_owner_key text, p_listing_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  if not exists (select 1 from runforgood_private.listing l
                  where l.id = p_listing_id and l.hidden = false and l.soft_deleted_at is null) then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  if (select count(*) from runforgood_private.saved_listing sl where sl.owner_key = p_owner_key) >= 100 then
    raise exception 'saved limit reached' using errcode = 'RF409';
  end if;
  insert into runforgood_private.saved_listing (owner_key, listing_id) values (p_owner_key, p_listing_id)
  on conflict on constraint saved_listing_owner_listing_key do nothing;
  return jsonb_build_object('saved', true);
end
$$;

create or replace function runforgood_api.unsave_listing(p_owner_key text, p_listing_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  delete from runforgood_private.saved_listing sl where sl.owner_key = p_owner_key and sl.listing_id = p_listing_id;
  return jsonb_build_object('saved', false);
end
$$;

-- Returns listing ids of still-visible saved listings; the repo joins them to v_listing_public.
create or replace function runforgood_api.list_saved(p_owner_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  return coalesce((
    select jsonb_agg(sl.listing_id order by sl.created_at desc)
      from runforgood_private.saved_listing sl
      join runforgood_private.listing l on l.id = sl.listing_id
     where sl.owner_key = p_owner_key and l.hidden = false and l.soft_deleted_at is null), '[]'::jsonb);
end
$$;

create or replace function runforgood_api.save_preset(p_owner_key text, p_name text, p_query jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
  v_created timestamptz;
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  if char_length(v_name) not between 1 and 60 then
    raise exception 'invalid name' using errcode = 'RF400';
  end if;
  if p_query is null or jsonb_typeof(p_query) <> 'object' or octet_length(p_query::text) > 4096 then
    raise exception 'invalid query' using errcode = 'RF400';
  end if;
  if (select count(*) from runforgood_private.saved_preset sp where sp.owner_key = p_owner_key) >= 20 then
    raise exception 'preset limit reached' using errcode = 'RF409';
  end if;
  insert into runforgood_private.saved_preset (owner_key, name, query) values (p_owner_key, v_name, p_query)
  returning id, created_at into v_id, v_created;
  return jsonb_build_object('id', v_id, 'name', v_name, 'query', p_query, 'createdAt', v_created);
end
$$;

create or replace function runforgood_api.delete_preset(p_owner_key text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  delete from runforgood_private.saved_preset sp where sp.owner_key = p_owner_key and sp.id = p_id;
  return jsonb_build_object('deleted', true);
end
$$;

create or replace function runforgood_api.list_presets(p_owner_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_owner_key is null or char_length(p_owner_key) not between 8 and 128 then
    raise exception 'invalid owner key' using errcode = 'RF400';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', sp.id, 'name', sp.name, 'query', sp.query, 'createdAt', sp.created_at) order by sp.created_at desc)
      from runforgood_private.saved_preset sp where sp.owner_key = p_owner_key), '[]'::jsonb);
end
$$;

-- ---- confirm_listing_by_token (capability token, single use)
create or replace function runforgood_api.confirm_listing_by_token(
  p_token text, p_status text, p_inventory_level text default null, p_deadline_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_tok_id uuid;
  v_listing uuid;
  v_app text;
begin
  if p_status is null or p_status not in ('still_accepting','filled','closed','paused') then
    raise exception 'invalid status' using errcode = 'RF400';
  end if;
  select t.id, t.listing_id into v_tok_id, v_listing
    from runforgood_private.confirmation_token t
   where t.token_hash = v_hash and t.used_at is null and t.expires_at > now()
   for update;
  if not found then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;

  update runforgood_private.listing l
     set application_status = case p_status when 'still_accepting' then 'accepting' else p_status end,
         inventory_level = coalesce(p_inventory_level, case when p_status = 'filled' then 'unavailable' else l.inventory_level end),
         deadline_at = coalesce(p_deadline_at, l.deadline_at),
         last_confirmed_at = now(),
         verification_status = case when l.verification_status in ('unverified','source_verified')
                                    then 'charity_confirmed' else l.verification_status end
   where l.id = v_listing and l.soft_deleted_at is null
  returning l.application_status into v_app;
  if v_app is null then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;

  update runforgood_private.confirmation_token t set used_at = now() where t.id = v_tok_id;
  insert into runforgood_private.listing_evidence (listing_id, field, value_hash, source_type, observed_at)
  values (v_listing, 'application_status', encode(sha256(convert_to(v_app, 'UTF8')), 'hex'), 'charity_confirmed', now());
  perform runforgood_security.write_audit('confirm_listing_by_token', 'listing', v_listing::text,
    jsonb_build_object('summary', 'charity confirmed via emailed token', 'status', p_status));
  return jsonb_build_object('listingId', v_listing, 'applicationStatus', v_app);
end
$$;

-- ---- claim_charity (service only). Verification is ALWAYS 'pending': a typed-in email address proves nothing;
-- email_domain_match may only be set after proof of mailbox control (invitation acceptance) or by staff.
create or replace function runforgood_api.claim_charity(
  p_charity_name text, p_website text, p_contact_email text, p_ein_like text default null,
  p_mission text default null, p_causes text[] default '{}', p_size text default 'small', p_claimed_by uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_charity_name, ''));
  v_email text := runforgood_security.norm_email(p_contact_email);
  v_slug text;
  v_charity uuid;
  v_host text;
  v_match boolean;
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'invalid name' using errcode = 'RF400';
  end if;
  if p_website is null or p_website !~ '^https?://[^[:space:]]+$' or char_length(p_website) > 300 then
    raise exception 'invalid website' using errcode = 'RF400';
  end if;
  if p_ein_like is not null and p_ein_like !~ '^[0-9]{2}-?[0-9]{7}$' then
    raise exception 'invalid ein' using errcode = 'RF400';
  end if;
  if p_mission is not null and char_length(p_mission) > 600 then
    raise exception 'mission too long' using errcode = 'RF400';
  end if;
  if p_causes is not null and cardinality(p_causes) > 4 then
    raise exception 'too many causes' using errcode = 'RF400';
  end if;
  v_slug := left(trim(both '-' from lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g'))), 100);
  if v_slug = '' then
    v_slug := 'charity';
  end if;
  v_slug := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  v_host := regexp_replace(regexp_replace(lower(p_website), '^https?://(www\.)?', ''), '[/:?#].*$', '');
  v_match := split_part(v_email, '@', 2) = v_host;

  insert into runforgood_private.charity (slug, name, mission, causes, size, website, verification)
  values (v_slug, v_name, coalesce(p_mission, ''), coalesce(p_causes, '{}')::runforgood_private.cause[],
          coalesce(p_size, 'small'), p_website, 'pending')
  returning id into v_charity;
  insert into runforgood_private.charity_claim (charity_id, charity_name, website, contact_email, ein_like, mission, claimed_by)
  values (v_charity, v_name, p_website, v_email, p_ein_like, p_mission, p_claimed_by);
  perform runforgood_security.write_audit('claim_charity', 'charity', v_charity::text,
    jsonb_build_object('summary', 'charity claimed (pending review)', 'emailDomainMatchesWebsite', v_match));
  return jsonb_build_object('charityId', v_charity, 'verification', 'pending');
end
$$;

-- ---- create_organizer_claim (service only)
create or replace function runforgood_api.create_organizer_claim(
  p_series_slug text, p_contact_email text, p_role text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := runforgood_security.norm_email(p_contact_email);
  v_series uuid;
  v_id uuid;
begin
  if p_role is null or char_length(btrim(p_role)) not between 1 and 80 or (p_note is not null and char_length(p_note) > 500) then
    raise exception 'invalid input' using errcode = 'RF400';
  end if;
  select s.id into v_series from runforgood_private.race_series s where s.slug = p_series_slug;
  if v_series is null then
    raise exception 'series not found' using errcode = 'RF404';
  end if;
  insert into runforgood_private.organizer_claim (series_id, contact_email, role, note)
  values (v_series, v_email, btrim(p_role), nullif(btrim(p_note), ''))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end
$$;

-- ---- record_event (service only): allowlisted names (table CHECK) + allowlisted scalar props, no PII
create or replace function runforgood_api.record_event(p_name text, p_session_id text, p_props jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  v jsonb;
  v_n integer := 0;
begin
  if p_session_id is null or char_length(p_session_id) not between 8 and 64 then
    raise exception 'invalid session id' using errcode = 'RF400';
  end if;
  if p_props is null or jsonb_typeof(p_props) <> 'object' then
    raise exception 'invalid props' using errcode = 'RF400';
  end if;
  for k, v in select * from jsonb_each(p_props) loop
    v_n := v_n + 1;
    if v_n > 8
       or k not in ('route','view','results','filter','listingSlug','raceSlug','charitySlug','count','weeks','template',
                    'frequency','outcome','signal','reason','status','operation')
       or jsonb_typeof(v) not in ('string','number','boolean')
       or (jsonb_typeof(v) = 'string' and char_length(v #>> '{}') > 80) then
      raise exception 'invalid prop %', k using errcode = 'RF400';
    end if;
  end loop;
  insert into runforgood_private.event (name, props, session_hash)
  values (p_name, p_props, encode(sha256(convert_to(p_session_id, 'UTF8')), 'hex'));
  return jsonb_build_object('recorded', true);
end
$$;

-- ---- consume_rate_limit: atomic token bucket (single INSERT .. ON CONFLICT DO UPDATE statement)
create or replace function runforgood_api.consume_rate_limit(
  bucket_key_hash text, action text, capacity integer, refill_seconds integer, cost integer default 1)
returns table (allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_variable
declare
  v_rate double precision;
  v_tokens double precision;
  v_allowed boolean;
begin
  if bucket_key_hash is null or char_length(bucket_key_hash) not between 16 and 128
     or action is null or char_length(action) not between 1 and 60
     or capacity is null or capacity not between 1 and 100000
     or refill_seconds is null or refill_seconds not between 1 and 604800
     or cost is null or cost not between 1 and capacity then
    raise exception 'invalid rate limit arguments' using errcode = 'RF400';
  end if;
  v_rate := capacity::double precision / refill_seconds;     -- tokens per second

  insert into runforgood_private.rate_limit_bucket as b (bucket_key_hash, action, tokens, last_allowed, updated_at)
  values (bucket_key_hash, action, (capacity - cost)::double precision, true, now())
  on conflict on constraint rate_limit_bucket_pkey do update
    set tokens = case
          when least(capacity::double precision, b.tokens + extract(epoch from (now() - b.updated_at)) * v_rate) >= cost
            then least(capacity::double precision, b.tokens + extract(epoch from (now() - b.updated_at)) * v_rate) - cost
          else least(capacity::double precision, b.tokens + extract(epoch from (now() - b.updated_at)) * v_rate)
        end,
        last_allowed = (least(capacity::double precision, b.tokens + extract(epoch from (now() - b.updated_at)) * v_rate) >= cost),
        updated_at = now()
  returning b.tokens, b.last_allowed into v_tokens, v_allowed;

  allowed := v_allowed;
  remaining := floor(greatest(v_tokens, 0))::integer;
  retry_after_seconds := case when v_allowed then 0 else ceil((cost - v_tokens) / v_rate)::integer end;
  return next;
end
$$;

-- ---- health (anyone)
create or replace function runforgood_api.health()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('status', 'ok', 'time', now())
$$;

-- =============================================================================
-- JOBS / OUTBOX (service only)
-- =============================================================================

-- Enqueue only. Nothing is hidden or deleted here (stale>30d listings are hidden by the VIEW default
-- filter, never by a job). Digest content and confirm-tokens are built by the dispatcher, not in SQL.
create or replace function runforgood_api.run_daily_jobs()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alerts integer := 0;
  v_reminders integer := 0;
begin
  with ins as (
    insert into runforgood_private.outbox (category, template, to_email, subject_id, payload, idempotency_key, scheduled_at)
    select 'subscription', 'alert_digest', a.email, a.id, jsonb_build_object('alertId', a.id),
           'alert_digest:' || a.id::text || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD'), now()
      from runforgood_private.alert_subscription a
     where a.confirmed_at is not null and a.suppressed_at is null and a.unsubscribed_at is null and a.expires_at > now()
       and (a.last_sent_at is null
            or a.last_sent_at <= now() - (case a.frequency when 'daily' then interval '23 hours' else interval '6 days 23 hours' end))
       and not exists (select 1 from runforgood_private.outbox o
                        where o.subject_id = a.id and o.template = 'alert_digest' and o.status in ('queued','sending'))
    on conflict on constraint outbox_idempotency_key_key do nothing
    returning 1)
  select count(*) into v_alerts from ins;

  with due as (
    select l.id as listing_id,
           coalesce(
             (select m.email from runforgood_private.charity_membership m
               where m.charity_id = p.charity_id and m.role = 'charity_owner' and m.email is not null
               order by m.created_at limit 1),
             (select cc.contact_email from runforgood_private.charity_claim cc
               where cc.charity_id = p.charity_id order by cc.created_at desc limit 1)) as to_email
      from runforgood_private.listing l
      join runforgood_private.charity_program p on p.id = l.program_id
     where l.hidden = false and l.soft_deleted_at is null and l.is_demo = false
       and l.application_status in ('accepting','waitlist') and l.listing_kind <> 'official_roster_only'
       and (l.last_confirmed_at is null or l.last_confirmed_at < now() - interval '14 days')
       and not exists (select 1 from runforgood_private.outbox o
                        where o.subject_id = l.id and o.template = 'listing_confirm_reminder'
                          and o.created_at > now() - interval '7 days')),
  ins as (
    insert into runforgood_private.outbox (category, template, to_email, subject_id, payload, idempotency_key, scheduled_at)
    select 'service', 'listing_confirm_reminder', d.to_email, d.listing_id, jsonb_build_object('listingId', d.listing_id),
           'listing_reminder:' || d.listing_id::text || ':' || to_char(now() at time zone 'UTC', 'IYYY-IW'), now()
      from due d where d.to_email is not null
    on conflict on constraint outbox_idempotency_key_key do nothing
    returning 1)
  select count(*) into v_reminders from ins;

  delete from runforgood_private.rate_limit_bucket b where b.updated_at < now() - interval '2 days';
  return jsonb_build_object('alertsQueued', v_alerts, 'remindersQueued', v_reminders, 'hidden', 0);
end
$$;

-- Retention purge (separate from run_daily_jobs so it can be scheduled/enabled deliberately).
create or replace function runforgood_api.purge_expired_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inq integer;
  v_tok integer;
  v_alert integer;
  v_evt integer;
begin
  delete from runforgood_private.inquiry i where i.retain_until < now();
  get diagnostics v_inq = row_count;
  delete from runforgood_private.confirmation_token t where t.expires_at < now() - interval '30 days';
  get diagnostics v_tok = row_count;
  delete from runforgood_private.alert_subscription a where a.confirmed_at is null and a.expires_at < now() - interval '30 days';
  get diagnostics v_alert = row_count;
  delete from runforgood_private.event e where e.created_at < now() - interval '400 days';
  get diagnostics v_evt = row_count;
  return jsonb_build_object('inquiries', v_inq, 'tokens', v_tok, 'alerts', v_alert, 'events', v_evt);
end
$$;

create or replace function runforgood_api.claim_outbox_batch(p_limit integer default 25)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid limit' using errcode = 'RF400';
  end if;
  with picked as (
    select o.id from runforgood_private.outbox o
     where (o.status = 'queued' and o.scheduled_at <= now())
        or (o.status = 'sending' and o.updated_at < now() - interval '15 minutes' and o.attempts < 5)
     order by o.scheduled_at
     limit p_limit
     for update skip locked),
  upd as (
    update runforgood_private.outbox o
       set status = 'sending', attempts = o.attempts + 1
      from picked where o.id = picked.id
    returning o.id, o.category, o.template, o.to_email, o.subject_id, o.payload, o.idempotency_key, o.attempts)
  select coalesce(jsonb_agg(to_jsonb(upd)), '[]'::jsonb) into v from upd;
  return v;
end
$$;

create or replace function runforgood_api.complete_outbox(p_id uuid, p_status text, p_error text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o runforgood_private.outbox%rowtype;
begin
  if p_status is null or p_status not in ('sent','failed','skipped','suppressed','queued') then
    raise exception 'invalid status' using errcode = 'RF400';
  end if;
  select * into o from runforgood_private.outbox x where x.id = p_id for update;
  if not found then
    raise exception 'outbox row not found' using errcode = 'RF404';
  end if;
  update runforgood_private.outbox x
     set status = case when p_status = 'queued' and x.attempts >= 5 then 'failed' else p_status end,
         last_error = left(p_error, 500),
         sent_at = case when p_status = 'sent' then now() else x.sent_at end,
         scheduled_at = case when p_status = 'queued' then now() + make_interval(mins => x.attempts * x.attempts) else x.scheduled_at end
   where x.id = p_id;
  if p_status = 'sent' and o.template = 'alert_digest' and o.subject_id is not null then
    update runforgood_private.alert_subscription a set last_sent_at = now() where a.id = o.subject_id;
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- =============================================================================
-- CHARITY WORKSPACE RPCs (SECURITY INVOKER: RLS + column grants are the authorization)
-- =============================================================================

create or replace function runforgood_api.create_listing(p_input jsonb, p_charity_id uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_charity uuid := runforgood_security.resolve_my_charity(p_charity_id, 'charity_member');
  v_charity_slug text;
  v_event uuid;
  v_edition uuid;
  v_event_slug text;
  v_program uuid;
  v_slug text;
  v_id uuid;
begin
  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    raise exception 'invalid input' using errcode = 'RF400';
  end if;
  v_event := (p_input ->> 'eventId')::uuid;
  select ev.edition_id, ev.slug into v_edition, v_event_slug from runforgood_private.race_event ev where ev.id = v_event;
  if not found then
    raise exception 'event not found' using errcode = 'RF404';
  end if;
  select c.slug into v_charity_slug from runforgood_private.charity c where c.id = v_charity;

  select p.id into v_program from runforgood_private.charity_program p
   where p.charity_id = v_charity and p.edition_id = v_edition;
  if v_program is null then
    insert into runforgood_private.charity_program (charity_id, edition_id) values (v_charity, v_edition)
    returning id into v_program;
  end if;

  v_slug := left(v_charity_slug || '-' || v_event_slug, 113) || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);

  insert into runforgood_private.listing (
    program_id, event_id, slug, listing_kind, minimum_minor, currency, registration_fee_minor, fundraising_is_liability,
    shortfall_policy, deadline_at, apply_url, application_status, inventory_level, perks, commitments, coaching,
    experience_required, refund, transfer, deferral, minimum_age, residency, training_geography)
  values (
    v_program, v_event, v_slug, p_input ->> 'listingKind', (p_input ->> 'minimumMinor')::bigint, p_input ->> 'currency',
    (p_input ->> 'registrationFeeMinor')::bigint, (p_input ->> 'fundraisingIsLiability')::boolean,
    coalesce(p_input ->> 'shortfallPolicy', 'unknown'), (p_input ->> 'deadlineAt')::timestamptz, p_input ->> 'applyUrl',
    p_input ->> 'applicationStatus', coalesce(p_input ->> 'inventoryLevel', 'unknown'),
    array(select jsonb_array_elements_text(p_input -> 'perks')),
    array(select jsonb_array_elements_text(p_input -> 'commitments')),
    coalesce((p_input ->> 'coaching')::boolean, false), coalesce((p_input ->> 'experienceRequired')::boolean, false),
    p_input ->> 'refund', p_input ->> 'transfer', p_input ->> 'deferral', (p_input ->> 'minimumAge')::smallint,
    array(select jsonb_array_elements_text(p_input -> 'residency')),
    array(select jsonb_array_elements_text(p_input -> 'trainingGeography')))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'slug', v_slug);
end
$$;

-- p_patch keys (camelCase, same as listingInput): only these may be present; others are rejected.
create or replace function runforgood_api.update_listing(p_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bad text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'RF401';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid patch' using errcode = 'RF400';
  end if;
  select string_agg(k, ', ') into v_bad from jsonb_object_keys(p_patch) k
   where k not in ('listingKind','minimumMinor','currency','registrationFeeMinor','fundraisingIsLiability','shortfallPolicy',
                   'deadlineAt','applyUrl','applicationStatus','inventoryLevel','perks','commitments','coaching',
                   'experienceRequired','refund','transfer','deferral','minimumAge','residency','trainingGeography');
  if v_bad is not null then
    raise exception 'unknown or immutable fields: %', v_bad using errcode = 'RF400';
  end if;

  update runforgood_private.listing l set
    listing_kind = case when p_patch ? 'listingKind' then p_patch ->> 'listingKind' else l.listing_kind end,
    minimum_minor = case when p_patch ? 'minimumMinor' then (p_patch ->> 'minimumMinor')::bigint else l.minimum_minor end,
    currency = case when p_patch ? 'currency' then p_patch ->> 'currency' else l.currency end,
    registration_fee_minor = case when p_patch ? 'registrationFeeMinor' then (p_patch ->> 'registrationFeeMinor')::bigint else l.registration_fee_minor end,
    fundraising_is_liability = case when p_patch ? 'fundraisingIsLiability' then (p_patch ->> 'fundraisingIsLiability')::boolean else l.fundraising_is_liability end,
    shortfall_policy = case when p_patch ? 'shortfallPolicy' then p_patch ->> 'shortfallPolicy' else l.shortfall_policy end,
    deadline_at = case when p_patch ? 'deadlineAt' then (p_patch ->> 'deadlineAt')::timestamptz else l.deadline_at end,
    apply_url = case when p_patch ? 'applyUrl' then p_patch ->> 'applyUrl' else l.apply_url end,
    application_status = case when p_patch ? 'applicationStatus' then p_patch ->> 'applicationStatus' else l.application_status end,
    inventory_level = case when p_patch ? 'inventoryLevel' then p_patch ->> 'inventoryLevel' else l.inventory_level end,
    perks = case when p_patch ? 'perks' then array(select jsonb_array_elements_text(p_patch -> 'perks')) else l.perks end,
    commitments = case when p_patch ? 'commitments' then array(select jsonb_array_elements_text(p_patch -> 'commitments')) else l.commitments end,
    coaching = case when p_patch ? 'coaching' then (p_patch ->> 'coaching')::boolean else l.coaching end,
    experience_required = case when p_patch ? 'experienceRequired' then (p_patch ->> 'experienceRequired')::boolean else l.experience_required end,
    refund = case when p_patch ? 'refund' then p_patch ->> 'refund' else l.refund end,
    transfer = case when p_patch ? 'transfer' then p_patch ->> 'transfer' else l.transfer end,
    deferral = case when p_patch ? 'deferral' then p_patch ->> 'deferral' else l.deferral end,
    minimum_age = case when p_patch ? 'minimumAge' then (p_patch ->> 'minimumAge')::smallint else l.minimum_age end,
    residency = case when p_patch ? 'residency' then array(select jsonb_array_elements_text(p_patch -> 'residency')) else l.residency end,
    training_geography = case when p_patch ? 'trainingGeography' then array(select jsonb_array_elements_text(p_patch -> 'trainingGeography')) else l.training_geography end
  where l.id = p_id
  returning l.id into v_id;
  if v_id is null then
    raise exception 'listing not found' using errcode = 'RF404';     -- also what a non-member gets (RLS hides it)
  end if;
  return jsonb_build_object('id', v_id);
end
$$;

-- set_listing_status / delete_listing are DEFINER because they touch moderation-adjacent columns
-- (last_confirmed_at, verification_status, soft_deleted_at) that authenticated has NO column grant on.
create or replace function runforgood_api.set_listing_status(p_id uuid, p_action text, p_deadline_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app text;
begin
  if p_action is null or p_action not in ('still_accepting','filled','closed','paused') then
    raise exception 'invalid action' using errcode = 'RF400';
  end if;
  if not runforgood_security.is_listing_member(p_id, 'charity_member') then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  update runforgood_private.listing l
     set application_status = case p_action when 'still_accepting' then 'accepting' else p_action end,
         inventory_level = case when p_action = 'filled' then 'unavailable' else l.inventory_level end,
         deadline_at = coalesce(p_deadline_at, l.deadline_at),
         last_confirmed_at = now(),
         verification_status = case when l.verification_status in ('unverified','source_verified')
                                    then 'charity_confirmed' else l.verification_status end
   where l.id = p_id and l.soft_deleted_at is null
  returning l.application_status into v_app;
  if v_app is null then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  perform runforgood_security.write_audit('set_listing_status', 'listing', p_id::text,
    jsonb_build_object('summary', 'charity set status', 'action', p_action));
  return jsonb_build_object('id', p_id, 'applicationStatus', v_app);
end
$$;

create or replace function runforgood_api.delete_listing(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not runforgood_security.is_listing_member(p_id, 'charity_owner') then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  update runforgood_private.listing l set soft_deleted_at = now()
   where l.id = p_id and l.soft_deleted_at is null returning l.id into v_id;
  if v_id is null then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  perform runforgood_security.write_audit('delete_listing', 'listing', p_id::text, jsonb_build_object('summary', 'owner soft-deleted listing'));
  return jsonb_build_object('deleted', true);
end
$$;

-- invite_member: INVOKER so the charity_invitation INSERT policy (invited role <= inviter role) decides.
create or replace function runforgood_api.invite_member(
  p_email text, p_role text, p_token_hash bytea, p_expires_at timestamptz, p_charity_id uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_charity uuid := runforgood_security.resolve_my_charity(p_charity_id, 'charity_owner');
  v_email text := runforgood_security.norm_email(p_email);
begin
  if p_token_hash is null or octet_length(p_token_hash) <> 32 then
    raise exception 'invalid token hash' using errcode = 'RF400';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '30 days' then
    raise exception 'invalid expiry' using errcode = 'RF400';
  end if;
  insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
  values (v_charity, v_email, p_role, auth.uid(), p_token_hash, p_expires_at);
  return jsonb_build_object('invited', true);
end
$$;

create or replace function runforgood_api.accept_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_hash bytea := runforgood_security.token_hash(p_token);
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  i runforgood_private.charity_invitation%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = 'RF401';
  end if;
  select * into i from runforgood_private.charity_invitation x
   where x.token_hash = v_hash and x.accepted_at is null and x.revoked_at is null and x.expires_at > now()
   for update;
  if not found or v_email = '' or i.email <> v_email then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  insert into runforgood_private.charity_membership (charity_id, user_id, role, email)
  values (i.charity_id, v_uid, i.role, v_email)
  on conflict on constraint charity_membership_charity_user_key do update
    set role = case when runforgood_private.charity_membership.role = 'charity_owner'
                    then runforgood_private.charity_membership.role else excluded.role end;
  update runforgood_private.charity_invitation x set accepted_at = now() where x.id = i.id;
  perform runforgood_security.write_audit('accept_invitation', 'charity', i.charity_id::text,
    jsonb_build_object('summary', 'invitation accepted', 'role', i.role));
  return jsonb_build_object('charityId', i.charity_id, 'role', i.role);
end
$$;

-- list_inquiries is DEFINER because every read of runner PII is access-logged.
create or replace function runforgood_api.list_inquiries(
  p_status text default null, p_limit integer default 20, p_offset integer default 0, p_charity_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_charity uuid := runforgood_security.resolve_my_charity(p_charity_id, 'charity_member');
  v_items jsonb;
  v_total integer;
begin
  if p_limit is null or p_limit not between 1 and 50 or p_offset is null or p_offset < 0 then
    raise exception 'invalid paging' using errcode = 'RF400';
  end if;
  if p_status is not null and p_status not in ('new','contacted','accepted','declined','withdrawn') then
    raise exception 'invalid status' using errcode = 'RF400';
  end if;
  select count(*) into v_total from runforgood_private.inquiry i
   where i.charity_id = v_charity and (p_status is null or i.status = p_status);
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'listingId', q.listing_id, 'listingSlug', q.slug, 'runnerName', q.runner_name,
      'runnerEmail', q.runner_email, 'message', q.message, 'status', q.status, 'createdAt', q.created_at
    ) order by q.created_at desc), '[]'::jsonb)
    into v_items
    from (select i.id, i.listing_id, l.slug, i.runner_name, i.runner_email, i.message, i.status, i.created_at
            from runforgood_private.inquiry i join runforgood_private.listing l on l.id = i.listing_id
           where i.charity_id = v_charity and (p_status is null or i.status = p_status)
           order by i.created_at desc limit p_limit offset p_offset) q;
  insert into runforgood_private.access_log (actor_id, action, target_type, target_count, charity_id)
  values (auth.uid(), 'list_inquiries', 'inquiry', jsonb_array_length(v_items), v_charity);
  return jsonb_build_object('items', v_items, 'total', v_total);
end
$$;

create or replace function runforgood_api.update_inquiry_status(p_id uuid, p_status text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'RF401';
  end if;
  update runforgood_private.inquiry i set status = p_status where i.id = p_id returning i.id into v_id;
  if v_id is null then
    raise exception 'inquiry not found' using errcode = 'RF404';
  end if;
  return jsonb_build_object('id', v_id);
end
$$;

create or replace function runforgood_api.save_template(p_name text, p_body text, p_id uuid default null, p_charity_id uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_charity uuid := runforgood_security.resolve_my_charity(p_charity_id, 'charity_member');
  v_id uuid;
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or p_body is null or char_length(p_body) not between 1 and 1500 then
    raise exception 'invalid template' using errcode = 'RF400';
  end if;
  if p_id is null then
    insert into runforgood_private.message_template (charity_id, name, body) values (v_charity, btrim(p_name), p_body)
    returning id into v_id;
  else
    update runforgood_private.message_template t set name = btrim(p_name), body = p_body
     where t.id = p_id and t.charity_id = v_charity returning t.id into v_id;
    if v_id is null then
      raise exception 'template not found' using errcode = 'RF404';
    end if;
  end if;
  return jsonb_build_object('id', v_id, 'name', btrim(p_name), 'body', p_body);
end
$$;

create or replace function runforgood_api.save_embed_config(p_theme text, p_max_items integer, p_charity_id uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_charity uuid := runforgood_security.resolve_my_charity(p_charity_id, 'charity_member');
  v_slug text;
begin
  if p_theme is null or p_theme not in ('light','dark') or p_max_items is null or p_max_items not between 1 and 12 then
    raise exception 'invalid embed config' using errcode = 'RF400';
  end if;
  insert into runforgood_private.embed_config (charity_id, theme, max_items) values (v_charity, p_theme, p_max_items)
  on conflict (charity_id) do update set theme = excluded.theme, max_items = excluded.max_items;
  select c.slug into v_slug from runforgood_private.charity c where c.id = v_charity;
  return jsonb_build_object('charitySlug', v_slug, 'theme', p_theme, 'maxItems', p_max_items);
end
$$;

-- Aggregates only (no runner PII). Views = events 'listing_viewed' by listingSlug.
create or replace function runforgood_api.get_charity_analytics(p_charity_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_charity uuid := runforgood_security.resolve_my_charity(p_charity_id, 'charity_member');
  v_views integer;
  v_saves integer;
  v_clicks integer;
  v_inq integer;
  v_outcomes integer;
  v_filled integer;
  v_by jsonb;
begin
  select count(*) into v_views from runforgood_private.event e
   where e.name = 'listing_viewed' and e.props ->> 'listingSlug' in (
     select l.slug from runforgood_private.listing l join runforgood_private.charity_program p on p.id = l.program_id
      where p.charity_id = v_charity);
  select count(*) into v_saves from runforgood_private.saved_listing sl
   join runforgood_private.listing l on l.id = sl.listing_id join runforgood_private.charity_program p on p.id = l.program_id
   where p.charity_id = v_charity;
  select count(*) filter (where o.outcome = 'outbound_clicked'), count(*) filter (where o.outcome <> 'outbound_clicked')
    into v_clicks, v_outcomes
    from runforgood_private.outcome o join runforgood_private.listing l on l.id = o.listing_id
    join runforgood_private.charity_program p on p.id = l.program_id where p.charity_id = v_charity;
  select count(*) into v_inq from runforgood_private.inquiry i where i.charity_id = v_charity;
  select count(*) into v_filled from runforgood_private.listing l join runforgood_private.charity_program p on p.id = l.program_id
   where p.charity_id = v_charity and l.application_status = 'filled' and l.soft_deleted_at is null;
  select coalesce(jsonb_agg(jsonb_build_object('listingId', x.id, 'slug', x.slug, 'views', x.views, 'clicks', x.clicks) order by x.slug), '[]'::jsonb)
    into v_by
    from (select l.id, l.slug,
                 (select count(*) from runforgood_private.event e where e.name = 'listing_viewed' and e.props ->> 'listingSlug' = l.slug) as views,
                 (select count(*) from runforgood_private.outcome o where o.listing_id = l.id and o.outcome = 'outbound_clicked') as clicks
            from runforgood_private.listing l join runforgood_private.charity_program p on p.id = l.program_id
           where p.charity_id = v_charity and l.soft_deleted_at is null) x;
  return jsonb_build_object('views', v_views, 'saves', v_saves, 'outboundClicks', v_clicks, 'inquiries', v_inq,
    'outcomesReported', v_outcomes, 'filledCount', v_filled,
    'conversion', case when v_views > 0 then round(v_clicks::numeric / v_views, 4) else 0 end,
    'byListing', v_by);
end
$$;

-- =============================================================================
-- ADMIN RPCs (SECURITY DEFINER; staff gate inside; every call writes audit_log)
-- =============================================================================

create or replace function runforgood_api.verify_charity(
  p_charity_id uuid, p_identity_verified boolean, p_official_partner_verified boolean, p_verification text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not runforgood_security.is_staff() then
    raise exception 'forbidden' using errcode = 'RF403';
  end if;
  if p_identity_verified is null or p_official_partner_verified is null or p_note is not null and char_length(p_note) > 300 then
    raise exception 'invalid input' using errcode = 'RF400';
  end if;
  update runforgood_private.charity c
     set identity_verified = p_identity_verified, official_partner_verified = p_official_partner_verified,
         verification = p_verification
   where c.id = p_charity_id returning c.id into v_id;
  if v_id is null then
    raise exception 'charity not found' using errcode = 'RF404';
  end if;
  perform runforgood_security.write_audit('verify_charity', 'charity', v_id::text,
    jsonb_build_object('summary', coalesce(p_note, 'charity verification updated'), 'verification', p_verification,
                       'identityVerified', p_identity_verified, 'officialPartnerVerified', p_official_partner_verified));
  return jsonb_build_object('charityId', v_id);
end
$$;

create or replace function runforgood_api.moderate_listing(p_listing_id uuid, p_action text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not runforgood_security.is_staff() then
    raise exception 'forbidden' using errcode = 'RF403';
  end if;
  if p_action is null or p_action not in ('hide','unhide','mark_disputed','clear_dispute','soft_delete','restore')
     or (p_note is not null and char_length(p_note) > 300) then
    raise exception 'invalid input' using errcode = 'RF400';
  end if;
  update runforgood_private.listing l set
    hidden = case p_action when 'hide' then true when 'unhide' then false else l.hidden end,
    disputed = case p_action when 'mark_disputed' then true when 'clear_dispute' then false else l.disputed end,
    soft_deleted_at = case p_action when 'soft_delete' then coalesce(l.soft_deleted_at, now()) when 'restore' then null else l.soft_deleted_at end
  where l.id = p_listing_id returning l.id into v_id;
  if v_id is null then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  perform runforgood_security.write_audit('moderate_listing', 'listing', v_id::text,
    jsonb_build_object('summary', coalesce(p_note, p_action), 'action', p_action));
  return jsonb_build_object('id', v_id);
end
$$;

create or replace function runforgood_api.resolve_report(p_report_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not runforgood_security.is_staff() then
    raise exception 'forbidden' using errcode = 'RF403';
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'note too long' using errcode = 'RF400';
  end if;
  update runforgood_private.report r
     set status = p_status, resolution_note = p_note,
         resolved_by = case when p_status in ('resolved','dismissed') then auth.uid() else null end,
         resolved_at = case when p_status in ('resolved','dismissed') then now() else null end,
         updated_at = now()
   where r.id = p_report_id returning r.id into v_id;
  if v_id is null then
    raise exception 'report not found' using errcode = 'RF404';
  end if;
  perform runforgood_security.write_audit('resolve_report', 'report', v_id::text,
    jsonb_build_object('summary', coalesce(p_note, p_status), 'status', p_status));
  return jsonb_build_object('id', v_id);
end
$$;

-- Raw inputs for KpiView; derived percentages are computed by the engine (computeKpis) from these + v_admin_listings.
create or replace function runforgood_api.admin_kpi_inputs()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not runforgood_security.is_staff() then
    raise exception 'forbidden' using errcode = 'RF403';
  end if;
  return jsonb_build_object(
    'alertOptInCount', (select count(*) from runforgood_private.alert_subscription a where a.confirmed_at is not null and a.unsubscribed_at is null),
    'unsubscribeCount', (select count(*) from runforgood_private.alert_subscription a where a.unsubscribed_at is not null),
    'outboundClicks', (select count(*) from runforgood_private.outcome o where o.outcome = 'outbound_clicked'),
    'listingViews', (select count(*) from runforgood_private.event e where e.name = 'listing_viewed'),
    'reportCount', (select count(*) from runforgood_private.report),
    'visibleListingCount', (select count(*) from runforgood_private.listing l where l.hidden = false and l.soft_deleted_at is null),
    'editionCount', (select count(*) from runforgood_private.race_edition),
    'medianConfirmationAgeDays', (select percentile_cont(0.5) within group (order by extract(epoch from (now() - l.last_confirmed_at)) / 86400)
                                    from runforgood_private.listing l where l.last_confirmed_at is not null and l.hidden = false and l.soft_deleted_at is null));
end
$$;

-- =============================================================================
-- FUNCTION GRANTS: REVOKE from everyone, then grant exactly the intended roles.
-- =============================================================================
do $$
declare
  r record;
begin
  -- Safety net: strip every default EXECUTE on all functions in runforgood_api before explicit grants below.
  for r in
    select p.oid::regprocedure as sig
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'runforgood_api'
  loop
    execute pg_catalog.format('revoke all on function %s from public, anon, authenticated, service_role', r.sig);
  end loop;
end
$$;

-- service_role ONLY (create data / send email / owner_key based / rate limiting)
grant execute on function runforgood_api.create_alert(text, jsonb, text, text, bytea, timestamptz, text, timestamptz) to service_role;
grant execute on function runforgood_api.export_my_data(text, text) to service_role;
grant execute on function runforgood_api.delete_my_data(text, text) to service_role;
grant execute on function runforgood_api.report_listing(uuid, text, text, text) to service_role;
grant execute on function runforgood_api.create_inquiry(uuid, text, text, text, boolean, text) to service_role;
grant execute on function runforgood_api.record_outbound(uuid, text) to service_role;
grant execute on function runforgood_api.report_outcome(uuid, text, text, text) to service_role;
grant execute on function runforgood_api.post_signal(uuid, text, text) to service_role;
grant execute on function runforgood_api.save_listing(text, uuid) to service_role;
grant execute on function runforgood_api.unsave_listing(text, uuid) to service_role;
grant execute on function runforgood_api.list_saved(text) to service_role;
grant execute on function runforgood_api.save_preset(text, text, jsonb) to service_role;
grant execute on function runforgood_api.delete_preset(text, uuid) to service_role;
grant execute on function runforgood_api.list_presets(text) to service_role;
grant execute on function runforgood_api.claim_charity(text, text, text, text, text, text[], text, uuid) to service_role;
grant execute on function runforgood_api.record_event(text, text, jsonb) to service_role;
grant execute on function runforgood_api.create_organizer_claim(text, text, text, text) to service_role;
grant execute on function runforgood_api.consume_rate_limit(text, text, integer, integer, integer) to service_role;
grant execute on function runforgood_api.run_daily_jobs() to service_role;
grant execute on function runforgood_api.purge_expired_data() to service_role;
grant execute on function runforgood_api.claim_outbox_batch(integer) to service_role;
grant execute on function runforgood_api.complete_outbox(uuid, text, text) to service_role;

-- capability-token RPCs (256-bit random token == the credential; identical error for unknown/expired)
grant execute on function runforgood_api.confirm_alert(text) to anon, authenticated, service_role;
grant execute on function runforgood_api.get_alert_prefs(text) to anon, authenticated, service_role;
grant execute on function runforgood_api.update_alert_prefs(text, text, jsonb, integer, integer, text) to anon, authenticated, service_role;
grant execute on function runforgood_api.unsubscribe_alert(text) to anon, authenticated, service_role;
grant execute on function runforgood_api.confirm_listing_by_token(text, text, text, timestamptz) to anon, authenticated, service_role;

-- aggregates / health: anyone
grant execute on function runforgood_api.get_listing_signals(text) to anon, authenticated, service_role;
grant execute on function runforgood_api.health() to anon, authenticated, service_role;

-- signed-in charity workspace (INVOKER RPCs rely on RLS; DEFINER ones check membership inside)
grant execute on function runforgood_api.create_listing(jsonb, uuid) to authenticated;
grant execute on function runforgood_api.update_listing(uuid, jsonb) to authenticated;
grant execute on function runforgood_api.set_listing_status(uuid, text, timestamptz) to authenticated;
grant execute on function runforgood_api.delete_listing(uuid) to authenticated;
grant execute on function runforgood_api.invite_member(text, text, bytea, timestamptz, uuid) to authenticated;
grant execute on function runforgood_api.accept_invitation(text) to authenticated;
grant execute on function runforgood_api.list_inquiries(text, integer, integer, uuid) to authenticated;
grant execute on function runforgood_api.update_inquiry_status(uuid, text) to authenticated;
grant execute on function runforgood_api.save_template(text, text, uuid, uuid) to authenticated;
grant execute on function runforgood_api.save_embed_config(text, integer, uuid) to authenticated;
grant execute on function runforgood_api.get_charity_analytics(uuid) to authenticated;

-- staff (gate inside the function; authenticated JWT required)
grant execute on function runforgood_api.verify_charity(uuid, boolean, boolean, text, text) to authenticated;
grant execute on function runforgood_api.moderate_listing(uuid, text, text) to authenticated;
grant execute on function runforgood_api.resolve_report(uuid, text, text) to authenticated;
grant execute on function runforgood_api.admin_kpi_inputs() to authenticated;
