-- =============================================================================
-- 0001_foundation.sql  (PROPOSAL - applied by the integrator, never by W1)
-- Run for Good: schemas, value domains, shared trigger helpers.
--
-- Scope rules (shared Supabase project hosts many other projects):
--   * creates ONLY runforgood_* schemas/objects
--   * does NOT touch pgrst.db_schemas, ALTER ROLE, or any other project's config
--   * the integrator adds `runforgood_api` to the exposed schemas separately
--   * no extensions are required: gen_random_uuid(), sha256() are PostgreSQL core
--
-- Enum strategy: TEXT DOMAINS WITH CHECK (== text+CHECK), not CREATE TYPE ... AS ENUM.
--   Why: enum values can never be removed and ALTER TYPE ADD VALUE has transaction
--   restrictions; a domain's value list lives in ONE named constraint
--   (`<domain>_chk`) that can be swapped additively with ALTER DOMAIN.
--   The value strings below mirror src/contract/enums.ts exactly and in order.
-- =============================================================================

-- Guard: Supabase roles must exist (tripwire: fail loudly on a non-Supabase DB).
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    raise exception 'runforgood: anon/authenticated/service_role roles are required';
  end if;
  if not exists (select 1 from pg_catalog.pg_namespace where nspname = 'auth') then
    raise exception 'runforgood: auth schema (Supabase Auth) is required';
  end if;
end
$$;

create schema if not exists runforgood_private;   -- tables; NOT exposed to PostgREST
create schema if not exists runforgood_api;       -- exposed: security_invoker views + RPCs
create schema if not exists runforgood_security;  -- helper functions, not exposed

comment on schema runforgood_private is 'Run for Good tables. Never listed in pgrst.db_schemas.';
comment on schema runforgood_api is 'Run for Good PostgREST surface: views + RPCs only.';
comment on schema runforgood_security is 'Run for Good authorization helpers (SECURITY DEFINER, fixed search_path).';

-- Schema USAGE. PUBLIC gets nothing. anon/authenticated need USAGE on runforgood_private
-- ONLY so security_invoker views can resolve base tables; table/column grants (0004) are
-- what actually limit them, and the schema is not exposed through PostgREST.
revoke all on schema runforgood_private from public;
revoke all on schema runforgood_api from public;
revoke all on schema runforgood_security from public;
grant usage on schema runforgood_private to anon, authenticated, service_role;
grant usage on schema runforgood_api to anon, authenticated, service_role;
grant usage on schema runforgood_security to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Value domains (mirror src/contract/enums.ts; one domain per exported constant).
-- Naming: snake_case of the constant; ROLE -> app_role; OUTCOME -> outcome_kind and
-- LISTING_SIGNAL -> listing_signal_kind because tables named outcome/listing_signal own a
-- same-named composite type in the schema (name clash).
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  v_list text;
begin
  for r in
    select * from (values
      ('application_status', array['accepting','waitlist','paused','closed','filled']),
      ('inventory_level', array['available','limited','unavailable','unknown']),
      ('verification_status', array['unverified','source_verified','charity_confirmed','admin_verified','disputed']),
      ('freshness_status', array['fresh','aging','stale','expired']),
      ('listing_kind', array['guaranteed_entry','application_required','interest_form','official_roster_only']),
      ('source_type', array['official_roster','charity_confirmed','admin_verified','community_report','demo_seed']),
      ('outcome_kind', array['outbound_clicked','runner_reported_applied','charity_acknowledged','accepted','rejected','waitlisted','withdrawn','unknown']),
      ('race_event_kind', array['marathon','half','10k','5k','wheelchair','virtual']),
      ('cause', array['health','youth','education','environment','animals','housing','hunger','disability','veterans','arts','research','community']),
      ('charity_size', array['small','medium','large']),
      ('currency', array['USD','GBP','EUR','CAD','AUD']),
      ('shortfall_policy', array['charged_to_card','none','unknown']),
      ('alert_frequency', array['daily','weekly']),
      ('app_role', array['anon','runner','charity_member','charity_owner','moderator','admin','service']),
      ('report_reason', array['stale','wrong_minimum','wrong_deadline','already_full','not_a_real_partner','scam_or_unsafe','duplicate','other']),
      ('report_status', array['open','investigating','resolved','dismissed']),
      ('inquiry_status', array['new','contacted','accepted','declined','withdrawn']),
      ('edition_status', array['past','current','upcoming']),
      ('partnership_status', array['unknown','claimed','official_partner_verified','not_a_partner']),
      ('charity_verification', array['pending','email_domain_match','admin_verified','rejected']),
      ('email_category', array['transactional','service','subscription','marketing','manual_outreach']),
      ('sort_key', array['deadline_asc','minimum_asc','freshness_desc','availability']),
      ('view_mode', array['table','cards']),
      ('listing_signal_kind', array['contacted','looks_open','looks_closed']),
      ('fit_reason', array['WITHIN_BUDGET','OVER_BUDGET','DEADLINE_OK','DEADLINE_RISK','DEADLINE_PASSED','GEOGRAPHY_MATCH','GEOGRAPHY_MISMATCH','LIABILITY_UNKNOWN','LIABILITY_NONE','COACHING_MATCH','BEGINNER_OK','EXPERIENCE_REQUIRED','CAUSE_MATCH','APPLICATIONS_UNKNOWN','VERIFIED_RECENTLY','STALE_DATA']),
      ('import_status', array['staged','reviewed','committed','rejected']),
      ('extraction_status', array['pending_review','approved','rejected','failed']),
      ('outreach_status', array['not_contacted','drafted','contacted','replied','listed','declined']),
      ('moderation_action', array['hide','unhide','mark_disputed','clear_dispute','soft_delete','restore']),
      ('guide_topic', array['how-charity-spots-work','fundraising-minimums','after-the-lottery','race-guide','glossary','faq']),
      ('listing_status_action', array['still_accepting','filled','closed','paused']),
      ('dedupe_decision', array['merge','keep_both','dismiss']),
      ('organizer_claim_status', array['pending','approved','rejected']),
      ('event_log_level', array['info','warn','error'])
    ) as t(dname, vals)
  loop
    if not exists (
      select 1
      from pg_catalog.pg_type t
      join pg_catalog.pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'runforgood_private' and t.typname = r.dname
    ) then
      select string_agg(pg_catalog.quote_literal(x), ', ' order by ord)
        into v_list
        from unnest(r.vals) with ordinality as u(x, ord);
      execute pg_catalog.format(
        'create domain runforgood_private.%I as text constraint %I check (value in (%s))',
        r.dname, r.dname || '_chk', v_list
      );
    end if;
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Shared trigger functions (SECURITY INVOKER, pure; used by 0002/0003)
-- ---------------------------------------------------------------------------
create or replace function runforgood_security.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end
$$;

revoke all on function runforgood_security.set_updated_at() from public;
grant execute on function runforgood_security.set_updated_at() to anon, authenticated, service_role;

-- Generic "these columns never change" guard. TG_ARGV = column names (checked with to_jsonb).
create or replace function runforgood_security.guard_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  c text;
begin
  foreach c in array tg_argv loop
    if pg_catalog.to_jsonb(new) -> c is distinct from pg_catalog.to_jsonb(old) -> c then
      raise exception 'column % is immutable on %.%', c, tg_table_schema, tg_table_name
        using errcode = 'RF403';
    end if;
  end loop;
  return new;
end
$$;

revoke all on function runforgood_security.guard_immutable_columns() from public;
grant execute on function runforgood_security.guard_immutable_columns() to anon, authenticated, service_role;
