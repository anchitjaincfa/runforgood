-- =============================================================================
-- 0004_security.sql  (PROPOSAL)
-- Helper functions, RLS (ENABLE + FORCE on EVERY runforgood_private table), grants, policies.
-- docs/AUTHZ.md is the authority. Key design decisions (also listed in API.md):
--   * Column grants are per DB role, not per app role. So anything only moderators/admins may
--     change (hidden, disputed, soft_deleted_at, verification, report status ...) is NOT granted
--     to `authenticated` at all; it is done through SECURITY DEFINER admin RPCs (0005) that check
--     is_staff()/is_admin() and write audit_log.
--   * authenticated has NO insert on charity_membership (owner cannot enrol arbitrary user ids):
--     memberships are created by accept_invitation / admin / service.
--   * Policies never subquery charity_membership: they call is_charity_member()/is_program_member()
--     (SECURITY DEFINER, search_path ''). The definer functions read the tables as their OWNER,
--     which therefore MUST have BYPASSRLS (Supabase `postgres` does). Tripwire below.
--   * service_role has BYPASSRLS in Supabase; explicit `service_all` policies are still created
--     so the matrix is explicit and survives a role without BYPASSRLS.
-- =============================================================================

-- Tripwire: the migration owner must bypass RLS or the FORCE RLS + definer helpers would recurse.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_roles r
    where r.rolname = current_user and (r.rolbypassrls or r.rolsuper)
  ) then
    raise exception 'runforgood: migration owner % must have BYPASSRLS (SECURITY DEFINER helpers read RLS tables)', current_user;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------
create or replace function runforgood_security.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;                       -- anon / no JWT subject: never staff
  end if;
  return exists (
    select 1 from runforgood_private.staff_role s where s.user_id = v_uid and s.role = 'admin'
  );
end
$$;

create or replace function runforgood_security.is_staff()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;
  return exists (
    select 1 from runforgood_private.staff_role s where s.user_id = v_uid and s.role in ('moderator','admin')
  );
end
$$;

-- is_charity_member(charity, min_role): true when the CALLER holds at least min_role in that charity.
create or replace function runforgood_security.is_charity_member(p_charity_id uuid, p_min_role text default 'charity_member')
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null or p_charity_id is null then
    return false;
  end if;
  if p_min_role is null or p_min_role not in ('charity_member','charity_owner') then
    return false;                       -- unknown role names deny
  end if;
  select m.role into v_role
    from runforgood_private.charity_membership m
   where m.charity_id = p_charity_id and m.user_id = v_uid;
  if v_role is null then
    return false;
  end if;
  if p_min_role = 'charity_member' then
    return true;
  end if;
  return v_role = 'charity_owner';
end
$$;

create or replace function runforgood_security.is_program_member(p_program_id uuid, p_min_role text default 'charity_member')
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select runforgood_security.is_charity_member(p.charity_id, p_min_role)
       from runforgood_private.charity_program p
      where p.id = p_program_id),
    false)
$$;

create or replace function runforgood_security.is_listing_member(p_listing_id uuid, p_min_role text default 'charity_member')
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select runforgood_security.is_charity_member(p.charity_id, p_min_role)
       from runforgood_private.listing l
       join runforgood_private.charity_program p on p.id = l.program_id
      where l.id = p_listing_id),
    false)
$$;

-- can_invite: only owners invite; the invitable roles are the two charity roles (<= owner).
-- Staff roles (moderator/admin) can never be granted through invitations.
create or replace function runforgood_security.can_invite(p_charity_id uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_role in ('charity_member','charity_owner')
     and runforgood_security.is_charity_member(p_charity_id, 'charity_owner')
$$;

create or replace function runforgood_security.current_role_name()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if auth.role() = 'service_role' then
    return 'service';
  end if;
  if v_uid is null then
    return 'anon';
  end if;
  if runforgood_security.is_admin() then
    return 'admin';
  end if;
  if runforgood_security.is_staff() then
    return 'moderator';
  end if;
  if exists (select 1 from runforgood_private.charity_membership m where m.user_id = v_uid and m.role = 'charity_owner') then
    return 'charity_owner';
  end if;
  if exists (select 1 from runforgood_private.charity_membership m where m.user_id = v_uid) then
    return 'charity_member';
  end if;
  return 'runner';
end
$$;

-- Validators used only by SECURITY DEFINER RPCs (callers never need EXECUTE; the owner runs them).
create or replace function runforgood_security.token_hash(p_token text)
returns bytea
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_token is null or char_length(p_token) < 16 or char_length(p_token) > 200 then
    raise exception 'invalid_or_expired_token' using errcode = 'RF404';
  end if;
  return sha256(convert_to(p_token, 'UTF8'));
end
$$;

create or replace function runforgood_security.norm_email(p_email text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(p_email, '')));
begin
  if char_length(v) < 3 or char_length(v) > 200 or v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid email' using errcode = 'RF400';
  end if;
  return v;
end
$$;

-- Records one audit row. SECURITY DEFINER so SECURITY INVOKER callers need no insert grant.
create or replace function runforgood_security.write_audit(p_action text, p_target_type text, p_target_id text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into runforgood_private.audit_log (actor_id, actor_role, action, target_type, target_id, detail)
  values (auth.uid(), runforgood_security.current_role_name(), p_action, p_target_type, p_target_id, coalesce(p_detail, '{}'::jsonb));
end
$$;

-- Pure freshness derivation (matches engine deriveFreshness; see API.md for the rounding note).
create or replace function runforgood_security.derive_freshness(p_last_confirmed_at timestamptz, p_deadline_at timestamptz, p_kind text, p_now timestamptz default now())
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_deadline_at is not null and p_deadline_at < p_now then 'expired'
    when p_last_confirmed_at is null then (case when p_kind = 'official_roster_only' then 'aging' else 'stale' end)
    when floor(extract(epoch from (p_now - p_last_confirmed_at)) / 86400) <= 14 then 'fresh'
    when floor(extract(epoch from (p_now - p_last_confirmed_at)) / 86400) <= 30 then 'aging'
    else 'stale'
  end
$$;

-- EXECUTE: nothing for PUBLIC; only the roles that evaluate policies/views.
revoke all on function runforgood_security.is_admin() from public, anon, authenticated, service_role;
revoke all on function runforgood_security.is_staff() from public, anon, authenticated, service_role;
revoke all on function runforgood_security.is_charity_member(uuid, text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.is_program_member(uuid, text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.is_listing_member(uuid, text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.can_invite(uuid, text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.current_role_name() from public, anon, authenticated, service_role;
revoke all on function runforgood_security.token_hash(text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.norm_email(text) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.write_audit(text, text, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function runforgood_security.derive_freshness(timestamptz, timestamptz, text, timestamptz) from public, anon, authenticated, service_role;

grant execute on function runforgood_security.is_admin() to authenticated, service_role;
grant execute on function runforgood_security.is_staff() to authenticated, service_role;
grant execute on function runforgood_security.is_charity_member(uuid, text) to authenticated, service_role;
grant execute on function runforgood_security.is_program_member(uuid, text) to authenticated, service_role;
grant execute on function runforgood_security.is_listing_member(uuid, text) to authenticated, service_role;
grant execute on function runforgood_security.can_invite(uuid, text) to authenticated, service_role;
grant execute on function runforgood_security.current_role_name() to anon, authenticated, service_role;
-- views evaluated as the invoker call derive_freshness, so every API role needs it:
grant execute on function runforgood_security.derive_freshness(timestamptz, timestamptz, text, timestamptz) to anon, authenticated, service_role;
-- token_hash / norm_email / write_audit: no grants (only SECURITY DEFINER RPC bodies call them).

-- ---------------------------------------------------------------------------
-- RLS: ENABLE + FORCE on every table in the schema (loop = future tables cannot be missed)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'runforgood_private' and c.relkind in ('r','p')
  loop
    execute pg_catalog.format('alter table runforgood_private.%I enable row level security', r.relname);
    execute pg_catalog.format('alter table runforgood_private.%I force row level security', r.relname);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- GRANTS (table/column level). Start from zero, then add exactly what the matrix needs.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema runforgood_private from public, anon, authenticated;
revoke all on all sequences in schema runforgood_private from public, anon, authenticated;

-- anon: public catalog, read only. Column lists exclude created_by / asserted_by (owner ids, emails).
grant select on runforgood_private.race_series, runforgood_private.race_edition, runforgood_private.race_event,
  runforgood_private.charity, runforgood_private.charity_program to anon, authenticated;

grant select (id, slug, program_id, event_id, listing_kind, minimum_minor, currency, registration_fee_minor,
  fundraising_is_liability, shortfall_policy, deadline_at, apply_url, application_status, inventory_level,
  verification_status, last_confirmed_at, perks, commitments, coaching, experience_required, refund, transfer,
  deferral, minimum_age, residency, training_geography, hidden, disputed, soft_deleted_at, is_demo, created_at, updated_at)
  on runforgood_private.listing to anon, authenticated;

grant select (id, listing_id, field, value_hash, source_type, source_url, observed_at, expires_at, created_at)
  on runforgood_private.listing_evidence to anon, authenticated;

-- authenticated: RLS-gated reads
grant select on runforgood_private.charity_membership, runforgood_private.charity_invitation, runforgood_private.inquiry,
  runforgood_private.audit_log, runforgood_private.staff_role, runforgood_private.outreach_contact,
  runforgood_private.source_domain, runforgood_private.source_snapshot, runforgood_private.duplicate_candidate,
  runforgood_private.evidence_conflict, runforgood_private.organizer_claim, runforgood_private.charity_claim,
  runforgood_private.internal_note, runforgood_private.message_template, runforgood_private.embed_config,
  runforgood_private.import_batch, runforgood_private.import_row, runforgood_private.extraction_run
  to authenticated;
-- report: reporter_email deliberately NOT selectable by any API role
grant select (id, listing_id, reason, details, status, resolution_note, resolved_by, resolved_at, created_at, updated_at)
  on runforgood_private.report to authenticated;

-- authenticated: RLS-gated writes (charity workspace). Immutable/ownership columns are absent from every list.
grant insert (program_id, event_id, slug, listing_kind, minimum_minor, currency, registration_fee_minor,
  fundraising_is_liability, shortfall_policy, deadline_at, apply_url, application_status, inventory_level,
  perks, commitments, coaching, experience_required, refund, transfer, deferral, minimum_age, residency, training_geography)
  on runforgood_private.listing to authenticated;
grant update (listing_kind, minimum_minor, currency, registration_fee_minor, fundraising_is_liability, shortfall_policy,
  deadline_at, apply_url, application_status, inventory_level, perks, commitments, coaching, experience_required,
  refund, transfer, deferral, minimum_age, residency, training_geography)
  on runforgood_private.listing to authenticated;
grant update (mission, causes, size, website, city, region, country_code, lat, lng) on runforgood_private.charity to authenticated;
grant insert (charity_id, edition_id, official_program_url) on runforgood_private.charity_program to authenticated;
grant update (official_program_url) on runforgood_private.charity_program to authenticated;
grant delete on runforgood_private.charity_program to authenticated;
grant update (role) on runforgood_private.charity_membership to authenticated;
grant delete on runforgood_private.charity_membership to authenticated;
grant insert (charity_id, email, role, invited_by, token_hash, expires_at) on runforgood_private.charity_invitation to authenticated;
grant update (revoked_at) on runforgood_private.charity_invitation to authenticated;
grant insert (listing_id, field, value_hash, source_type, source_url, observed_at, expires_at)
  on runforgood_private.listing_evidence to authenticated;
grant update (status) on runforgood_private.inquiry to authenticated;
grant insert (charity_id, name, body), update (name, body), delete on runforgood_private.message_template to authenticated;
grant insert (charity_id, theme, max_items), update (theme, max_items) on runforgood_private.embed_config to authenticated;

-- service_role: everything, EXCEPT audit_log which is append-only for every role.
grant all on all tables in schema runforgood_private to service_role;
grant usage, select on all sequences in schema runforgood_private to service_role;
revoke update, delete, truncate on runforgood_private.audit_log from service_role;
revoke update, delete, truncate on runforgood_private.audit_log from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- POLICIES. All are role-scoped (TO ...), never PUBLIC. Every UPDATE has USING + WITH CHECK.
-- Convention: <table>_<who>_<op>. Intent is stated above each group.
-- ---------------------------------------------------------------------------

-- Catalog (series/edition/event): everyone reads; writes are service/admin-client only.
do $$
declare
  t text;
begin
  foreach t in array array['race_series','race_edition','race_event']
  loop
    execute pg_catalog.format('drop policy if exists %I on runforgood_private.%I', t || '_public_read', t);
    execute pg_catalog.format('create policy %I on runforgood_private.%I for select to anon, authenticated using (true)', t || '_public_read', t);
  end loop;
end
$$;

-- charity: anon/runners see only VERIFIED charities (pending self-claims stay invisible).
drop policy if exists charity_public_read on runforgood_private.charity;
create policy charity_public_read on runforgood_private.charity for select to anon, authenticated
  using (verification in ('email_domain_match','admin_verified'));
drop policy if exists charity_member_read on runforgood_private.charity;
create policy charity_member_read on runforgood_private.charity for select to authenticated
  using (runforgood_security.is_charity_member(id, 'charity_member'));
drop policy if exists charity_staff_read on runforgood_private.charity;
create policy charity_staff_read on runforgood_private.charity for select to authenticated
  using (runforgood_security.is_staff());
drop policy if exists charity_member_update on runforgood_private.charity;
create policy charity_member_update on runforgood_private.charity for update to authenticated
  using (runforgood_security.is_charity_member(id, 'charity_member'))
  with check (runforgood_security.is_charity_member(id, 'charity_member'));
drop policy if exists charity_staff_update on runforgood_private.charity;
create policy charity_staff_update on runforgood_private.charity for update to authenticated
  using (runforgood_security.is_staff())
  with check (runforgood_security.is_staff());

-- charity_membership: self, same-org members and staff read; owners/admins change role or remove.
drop policy if exists charity_membership_read on runforgood_private.charity_membership;
create policy charity_membership_read on runforgood_private.charity_membership for select to authenticated
  using ((auth.uid() is not null and user_id = auth.uid())
         or runforgood_security.is_charity_member(charity_id, 'charity_member')
         or runforgood_security.is_staff());
drop policy if exists charity_membership_owner_update on runforgood_private.charity_membership;
create policy charity_membership_owner_update on runforgood_private.charity_membership for update to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_admin())
  with check (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_admin());
drop policy if exists charity_membership_owner_delete on runforgood_private.charity_membership;
create policy charity_membership_owner_delete on runforgood_private.charity_membership for delete to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_admin()
         or (auth.uid() is not null and user_id = auth.uid()));

-- charity_invitation: owners (and staff) see them; INSERT requires invited role <= inviter role.
drop policy if exists charity_invitation_read on runforgood_private.charity_invitation;
create policy charity_invitation_read on runforgood_private.charity_invitation for select to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_staff());
drop policy if exists charity_invitation_insert on runforgood_private.charity_invitation;
create policy charity_invitation_insert on runforgood_private.charity_invitation for insert to authenticated
  with check (auth.uid() is not null and invited_by = auth.uid()
              and (runforgood_security.can_invite(charity_id, role) or runforgood_security.is_admin()));
drop policy if exists charity_invitation_revoke on runforgood_private.charity_invitation;
create policy charity_invitation_revoke on runforgood_private.charity_invitation for update to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_admin())
  with check (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_admin());

-- charity_program: public read (the views join to verified charities); members CRU, owners D; staff U.
drop policy if exists charity_program_public_read on runforgood_private.charity_program;
create policy charity_program_public_read on runforgood_private.charity_program for select to anon, authenticated using (true);
drop policy if exists charity_program_member_insert on runforgood_private.charity_program;
create policy charity_program_member_insert on runforgood_private.charity_program for insert to authenticated
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists charity_program_member_update on runforgood_private.charity_program;
create policy charity_program_member_update on runforgood_private.charity_program for update to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'))
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists charity_program_owner_delete on runforgood_private.charity_program;
create policy charity_program_owner_delete on runforgood_private.charity_program for delete to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_owner') or runforgood_security.is_admin());
drop policy if exists charity_program_staff_update on runforgood_private.charity_program;
create policy charity_program_staff_update on runforgood_private.charity_program for update to authenticated
  using (runforgood_security.is_staff())
  with check (runforgood_security.is_staff());

-- listing: public = not hidden and not soft-deleted (stale handling is a view column, not a policy).
drop policy if exists listing_public_read on runforgood_private.listing;
create policy listing_public_read on runforgood_private.listing for select to anon, authenticated
  using (hidden = false and soft_deleted_at is null);
drop policy if exists listing_member_read on runforgood_private.listing;
create policy listing_member_read on runforgood_private.listing for select to authenticated
  using (runforgood_security.is_program_member(program_id, 'charity_member'));
drop policy if exists listing_staff_read on runforgood_private.listing;
create policy listing_staff_read on runforgood_private.listing for select to authenticated
  using (runforgood_security.is_staff());
drop policy if exists listing_member_insert on runforgood_private.listing;
create policy listing_member_insert on runforgood_private.listing for insert to authenticated
  with check (runforgood_security.is_program_member(program_id, 'charity_member') and hidden = false and soft_deleted_at is null);
drop policy if exists listing_member_update on runforgood_private.listing;
create policy listing_member_update on runforgood_private.listing for update to authenticated
  using (runforgood_security.is_program_member(program_id, 'charity_member') and soft_deleted_at is null)
  with check (runforgood_security.is_program_member(program_id, 'charity_member') and soft_deleted_at is null);
drop policy if exists listing_staff_update on runforgood_private.listing;
create policy listing_staff_update on runforgood_private.listing for update to authenticated
  using (runforgood_security.is_staff())
  with check (runforgood_security.is_staff());

-- listing_evidence: readable wherever the parent listing is readable (listing RLS applies inside the
-- subquery); members may add charity_confirmed evidence for their own listings only.
drop policy if exists listing_evidence_read on runforgood_private.listing_evidence;
create policy listing_evidence_read on runforgood_private.listing_evidence for select to anon, authenticated
  using (exists (select 1 from runforgood_private.listing l where l.id = listing_id));
drop policy if exists listing_evidence_member_insert on runforgood_private.listing_evidence;
create policy listing_evidence_member_insert on runforgood_private.listing_evidence for insert to authenticated
  with check (runforgood_security.is_listing_member(listing_id, 'charity_member') and source_type = 'charity_confirmed');

-- inquiry: only the owning charity's members (and staff, redacted by view) read; members update status only.
drop policy if exists inquiry_member_read on runforgood_private.inquiry;
create policy inquiry_member_read on runforgood_private.inquiry for select to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists inquiry_staff_read on runforgood_private.inquiry;
create policy inquiry_staff_read on runforgood_private.inquiry for select to authenticated
  using (runforgood_security.is_staff());
drop policy if exists inquiry_member_update on runforgood_private.inquiry;
create policy inquiry_member_update on runforgood_private.inquiry for update to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'))
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));

-- report: charity members read reports about their own listings; staff read all. Writes: RPC only.
drop policy if exists report_member_read on runforgood_private.report;
create policy report_member_read on runforgood_private.report for select to authenticated
  using (runforgood_security.is_listing_member(listing_id, 'charity_member'));
drop policy if exists report_staff_read on runforgood_private.report;
create policy report_staff_read on runforgood_private.report for select to authenticated
  using (runforgood_security.is_staff());

-- audit_log: admins read all; moderators only moderation-related targets; service appends.
drop policy if exists audit_log_admin_read on runforgood_private.audit_log;
create policy audit_log_admin_read on runforgood_private.audit_log for select to authenticated
  using (runforgood_security.is_admin());
drop policy if exists audit_log_moderator_read on runforgood_private.audit_log;
create policy audit_log_moderator_read on runforgood_private.audit_log for select to authenticated
  using (runforgood_security.is_staff() and target_type in ('listing','report','charity'));
drop policy if exists audit_log_service_insert on runforgood_private.audit_log;
create policy audit_log_service_insert on runforgood_private.audit_log for insert to service_role with check (true);
drop policy if exists audit_log_service_read on runforgood_private.audit_log;
create policy audit_log_service_read on runforgood_private.audit_log for select to service_role using (true);

-- staff_role: admins can see who is staff; nobody but service writes.
drop policy if exists staff_role_admin_read on runforgood_private.staff_role;
create policy staff_role_admin_read on runforgood_private.staff_role for select to authenticated
  using (runforgood_security.is_admin());

-- Staff-only operational tables (reads; writes are service_role / admin RPCs).
do $$
declare
  t text;
begin
  foreach t in array array['outreach_contact','source_domain','source_snapshot','duplicate_candidate','evidence_conflict','organizer_claim','charity_claim','internal_note']
  loop
    execute pg_catalog.format('drop policy if exists %I on runforgood_private.%I', t || '_staff_read', t);
    execute pg_catalog.format('create policy %I on runforgood_private.%I for select to authenticated using (runforgood_security.is_staff())', t || '_staff_read', t);
  end loop;
end
$$;

-- Charity workspace tables (templates, embed config): own charity only.
drop policy if exists message_template_member_read on runforgood_private.message_template;
create policy message_template_member_read on runforgood_private.message_template for select to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists message_template_member_insert on runforgood_private.message_template;
create policy message_template_member_insert on runforgood_private.message_template for insert to authenticated
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists message_template_member_update on runforgood_private.message_template;
create policy message_template_member_update on runforgood_private.message_template for update to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'))
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists message_template_member_delete on runforgood_private.message_template;
create policy message_template_member_delete on runforgood_private.message_template for delete to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'));

drop policy if exists embed_config_member_read on runforgood_private.embed_config;
create policy embed_config_member_read on runforgood_private.embed_config for select to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists embed_config_member_insert on runforgood_private.embed_config;
create policy embed_config_member_insert on runforgood_private.embed_config for insert to authenticated
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));
drop policy if exists embed_config_member_update on runforgood_private.embed_config;
create policy embed_config_member_update on runforgood_private.embed_config for update to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member'))
  with check (runforgood_security.is_charity_member(charity_id, 'charity_member'));

-- import/extraction: members read their own charity's runs; staff read all; writes are server-side (service_role).
drop policy if exists import_batch_read on runforgood_private.import_batch;
create policy import_batch_read on runforgood_private.import_batch for select to authenticated
  using (runforgood_security.is_charity_member(charity_id, 'charity_member') or runforgood_security.is_staff());
drop policy if exists import_row_read on runforgood_private.import_row;
create policy import_row_read on runforgood_private.import_row for select to authenticated
  using (exists (select 1 from runforgood_private.import_batch b where b.id = batch_id));
drop policy if exists extraction_run_read on runforgood_private.extraction_run;
create policy extraction_run_read on runforgood_private.extraction_run for select to authenticated
  using ((charity_id is not null and runforgood_security.is_charity_member(charity_id, 'charity_member'))
         or runforgood_security.is_staff());

-- Tables with NO authenticated/anon policy at all (service_role only; RLS default-deny):
--   alert_subscription, consent_log, saved_listing, saved_preset, outcome, listing_signal, event, outbox,
--   rate_limit_bucket, access_log, confirmation_token.
-- Runner-owned data is reached ONLY through token/owner_key RPCs (0005).

-- service_all on everything except audit_log (which has its own insert/select-only policies above)
do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'runforgood_private' and c.relkind in ('r','p') and c.relname <> 'audit_log'
  loop
    execute pg_catalog.format('drop policy if exists service_all on runforgood_private.%I', r.relname);
    execute pg_catalog.format(
      'create policy service_all on runforgood_private.%I for all to service_role using (true) with check (true)', r.relname);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- TRIPWIRES: the migration fails (loudly) if any invariant is violated.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  bad text;
begin
  -- 1. RLS enabled + forced on every table
  select string_agg(c.relname, ', ') into bad
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'runforgood_private' and c.relkind in ('r','p')
     and not (c.relrowsecurity and c.relforcerowsecurity);
  if bad is not null then
    raise exception 'tripwire: RLS not enabled+forced on: %', bad;
  end if;

  -- 2. anon: SELECT only on the public-catalog allowlist; never any write privilege anywhere
  for r in
    select c.oid, c.relname
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'runforgood_private' and c.relkind in ('r','p')
  loop
    if r.relname not in ('race_series','race_edition','race_event','charity','charity_program','listing','listing_evidence')
       and pg_catalog.has_any_column_privilege('anon', r.oid, 'SELECT') then
      raise exception 'tripwire: anon can read private table %', r.relname;
    end if;
    if pg_catalog.has_table_privilege('anon', r.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or pg_catalog.has_any_column_privilege('anon', r.oid, 'INSERT,UPDATE') then
      raise exception 'tripwire: anon has a write privilege on %', r.relname;
    end if;
    -- 3. alert/consent/outbox/token tables are never reachable by authenticated either
    if r.relname in ('alert_subscription','consent_log','saved_listing','saved_preset','outcome','listing_signal','event',
                     'outbox','rate_limit_bucket','access_log','confirmation_token')
       and (pg_catalog.has_any_column_privilege('authenticated', r.oid, 'SELECT,INSERT,UPDATE')
            or pg_catalog.has_table_privilege('authenticated', r.oid, 'DELETE,TRUNCATE')) then
      raise exception 'tripwire: authenticated has a grant on service-only table %', r.relname;
    end if;
  end loop;

  -- 4. audit_log is append-only for every role
  if pg_catalog.has_table_privilege('anon', 'runforgood_private.audit_log', 'UPDATE,DELETE,TRUNCATE')
     or pg_catalog.has_table_privilege('authenticated', 'runforgood_private.audit_log', 'UPDATE,DELETE,TRUNCATE,INSERT')
     or pg_catalog.has_table_privilege('service_role', 'runforgood_private.audit_log', 'UPDATE,DELETE,TRUNCATE') then
    raise exception 'tripwire: audit_log has a mutating grant';
  end if;
end
$$;
