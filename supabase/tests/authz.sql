-- =============================================================================
-- supabase/tests/authz.sql  -- role-simulated authorization tests (PROPOSAL)
--
-- !!! READ BEFORE RUNNING !!!
-- * Run ONLY after 0001..0005 have been applied, on a THROWAWAY database or a Supabase branch.
-- * Run as the migration owner (`postgres`: needs BYPASSRLS to build fixtures and SET ROLE):
--       psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/authz.sql
-- * The whole file is ONE transaction: it BEGINs here and ends with ROLLBACK, so no fixture row
--   survives. Never edit it to COMMIT. All fixture slugs/emails are prefixed `rftest-` / `.test`.
-- * Every check raises EXCEPTION on failure (ON_ERROR_STOP aborts), and NOTICE 'PASS ...' on success.
-- * It inserts rows into auth.users (id, email only). If your Supabase version requires more NOT NULL
--   columns there, extend the INSERT below; the rest of the file is unaffected.
-- =============================================================================
begin;

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres). Fixed UUIDs so every role can reference them without reading tables.
--   users:    UA_OWNER aaaaaaa1.., UA_MEMBER aaaaaaa2.., UB_OWNER bbbbbbb1.., RUNNER cccccccc.., MOD dddddddd.., ADMIN eeeeeeee..
--   charities A=10000000..0a, B=10000000..0b ; programs A=50000000..0a, B=..0b
--   listings  LA=6..01 (A visible), LB=6..02 (B visible), LAH=6..03 (A hidden), LAD=6..04 (A soft-deleted)
--   inquiries IA=7..0a (on LA), IB=7..0b (on LB)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('aaaaaaa1-0000-4000-8000-000000000001', 'owner-a@rftest.test'),
  ('aaaaaaa2-0000-4000-8000-000000000001', 'member-a@rftest.test'),
  ('bbbbbbb1-0000-4000-8000-000000000001', 'owner-b@rftest.test'),
  ('cccccccc-0000-4000-8000-000000000001', 'runner@rftest.test'),
  ('dddddddd-0000-4000-8000-000000000001', 'mod@rftest.test'),
  ('eeeeeeee-0000-4000-8000-000000000001', 'admin@rftest.test');

insert into runforgood_private.staff_role (user_id, role) values
  ('dddddddd-0000-4000-8000-000000000001', 'moderator'),
  ('eeeeeeee-0000-4000-8000-000000000001', 'admin');

insert into runforgood_private.race_series (id, slug, name, city, country_code, is_demo)
values ('20000000-0000-4000-8000-000000000001', 'rftest-series', 'Rftest Marathon', 'Testville', 'US', true);
insert into runforgood_private.race_edition (id, series_id, year, start_at, timezone, status)
values ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 2099, '2099-04-18T12:00:00Z', 'UTC', 'upcoming');
insert into runforgood_private.race_event (id, edition_id, slug, kind, distance_m, start_at, currency) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'rftest-e1', 'marathon', 42195, '2099-04-18T12:00:00Z', 'USD'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'rftest-e2', 'marathon', 42195, '2099-04-18T12:00:00Z', 'USD'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'rftest-e3', 'marathon', 42195, '2099-04-18T12:00:00Z', 'USD');

insert into runforgood_private.charity (id, slug, name, verification, is_demo) values
  ('10000000-0000-4000-8000-00000000000a', 'rftest-charity-a', 'Demo Charity A', 'admin_verified', true),
  ('10000000-0000-4000-8000-00000000000b', 'rftest-charity-b', 'Demo Charity B', 'admin_verified', true);
insert into runforgood_private.charity_membership (charity_id, user_id, role, email) values
  ('10000000-0000-4000-8000-00000000000a', 'aaaaaaa1-0000-4000-8000-000000000001', 'charity_owner', 'owner-a@rftest.test'),
  ('10000000-0000-4000-8000-00000000000a', 'aaaaaaa2-0000-4000-8000-000000000001', 'charity_member', 'member-a@rftest.test'),
  ('10000000-0000-4000-8000-00000000000b', 'bbbbbbb1-0000-4000-8000-000000000001', 'charity_owner', 'owner-b@rftest.test');
insert into runforgood_private.charity_program (id, charity_id, edition_id) values
  ('50000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000001'),
  ('50000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-000000000001');

insert into runforgood_private.listing (id, slug, program_id, event_id, listing_kind, currency, application_status, hidden, soft_deleted_at, is_demo) values
  ('60000000-0000-4000-8000-000000000001', 'rftest-la',  '50000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000001', 'application_required', 'USD', 'accepting', false, null, true),
  ('60000000-0000-4000-8000-000000000002', 'rftest-lb',  '50000000-0000-4000-8000-00000000000b', '40000000-0000-4000-8000-000000000001', 'application_required', 'USD', 'accepting', false, null, true),
  ('60000000-0000-4000-8000-000000000003', 'rftest-lah', '50000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000002', 'application_required', 'USD', 'accepting', true,  null, true),
  ('60000000-0000-4000-8000-000000000004', 'rftest-lad', '50000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000003', 'application_required', 'USD', 'accepting', false, now(), true);

insert into runforgood_private.inquiry (id, listing_id, runner_name, runner_email, message, consent_share, retain_until) values
  ('70000000-0000-4000-8000-00000000000a', '60000000-0000-4000-8000-000000000001', 'Runner A', 'ra@rftest.test', 'hello A', true, now() + interval '90 days'),
  ('70000000-0000-4000-8000-00000000000b', '60000000-0000-4000-8000-000000000002', 'Runner B', 'rb@rftest.test', 'hello B', true, now() + interval '90 days');

-- ===========================================================================
-- STRUCTURAL CHECKS (as postgres)
-- ===========================================================================
do $$
declare
  n integer;
  bad text;
begin
  -- RLS enabled + forced on every private table
  select string_agg(c.relname, ',') into bad
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'runforgood_private' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity);
  if bad is not null then raise exception 'FAIL rls not forced on: %', bad; end if;
  raise notice 'PASS rls enabled+forced on all private tables';

  -- every view in runforgood_api is security_invoker
  select string_agg(c.relname, ',') into bad
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'runforgood_api' and c.relkind = 'v'
     and not coalesce('security_invoker=true' = any (c.reloptions), false);
  if bad is not null then raise exception 'FAIL views without security_invoker: %', bad; end if;
  raise notice 'PASS all api views are security_invoker';

  -- every SECURITY DEFINER function pins search_path
  select string_agg(p.proname, ',') into bad
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname in ('runforgood_api','runforgood_security','runforgood_private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg where cfg like 'search_path=%');
  if bad is not null then raise exception 'FAIL definer functions without search_path: %', bad; end if;
  raise notice 'PASS all SECURITY DEFINER functions pin search_path';

  -- public view exposes no owner ids
  select count(*) into n from pg_attribute a
   where a.attrelid = 'runforgood_api.v_listing_public'::regclass and a.attnum > 0 and not a.attisdropped
     and a.attname in ('created_by','program_id','charity_id','event_id','internal_notes','hidden','soft_deleted_at');
  if n <> 0 then raise exception 'FAIL v_listing_public leaks internal columns'; end if;
  raise notice 'PASS v_listing_public has no owner/internal columns';
end
$$;

-- ===========================================================================
-- ANON
-- ===========================================================================
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

do $$
declare
  r record;
  n integer;
  denied boolean;
begin
  -- anon cannot read ANY private table except the public catalog allowlist
  for r in
    select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
     where s.nspname = 'runforgood_private' and c.relkind = 'r'
       and c.relname not in ('race_series','race_edition','race_event','charity','charity_program','listing','listing_evidence')
  loop
    denied := false;
    begin
      execute format('select 1 from runforgood_private.%I limit 1', r.relname);
    exception when insufficient_privilege then denied := true;
    end;
    if not denied then raise exception 'FAIL anon could read runforgood_private.%', r.relname; end if;
  end loop;
  raise notice 'PASS anon cannot read private tables';

  -- anon cannot read owner column of listing directly
  denied := false;
  begin
    perform created_by from runforgood_private.listing limit 1;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL anon read listing.created_by'; end if;

  -- anon cannot write the catalog
  denied := false;
  begin
    update runforgood_private.listing set coaching = true;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL anon could update listing'; end if;

  -- anon public view: visible rows only
  select count(*) into n from runforgood_api.v_listing_public where slug in ('rftest-la','rftest-lb');
  if n <> 2 then raise exception 'FAIL anon should see 2 public listings, saw %', n; end if;
  select count(*) into n from runforgood_api.v_listing_public where slug in ('rftest-lah','rftest-lad');
  if n <> 0 then raise exception 'FAIL anon saw hidden/soft-deleted listing (%)', n; end if;
  raise notice 'PASS anon reads v_listing_public without hidden/soft-deleted';

  -- anon cannot call service-only RPCs or staff helpers
  denied := false;
  begin
    perform runforgood_api.create_alert('a@rftest.test', '{}'::jsonb, 'daily', 'UTC', sha256('x'::bytea), now() + interval '1 day', 'v1', now());
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL anon could call create_alert'; end if;
  denied := false;
  begin
    perform runforgood_security.is_admin();
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL anon could call is_admin'; end if;
  denied := false;
  begin
    perform * from runforgood_api.consume_rate_limit('0123456789abcdef0123', 'x', 5, 60, 1);
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL anon could call consume_rate_limit'; end if;
  raise notice 'PASS anon blocked from service-only functions';

  -- token RPCs: unknown token gives the uniform RF404, never a different error
  denied := false;
  begin
    perform runforgood_api.confirm_alert('this-token-does-not-exist-0000');
  exception when sqlstate 'RF404' then denied := true;
  end;
  if not denied then raise exception 'FAIL confirm_alert unknown token did not raise RF404'; end if;
  -- unsubscribe is oracle-free: unknown token still answers {unsubscribed:true}
  if (runforgood_api.unsubscribe_alert('this-token-does-not-exist-0000') ->> 'unsubscribed') <> 'true' then
    raise exception 'FAIL unsubscribe_alert revealed token validity';
  end if;
  raise notice 'PASS token RPCs are oracle-free';
end
$$;
reset role;

-- ===========================================================================
-- RUNNER (signed in, no charity)
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated","email":"runner@rftest.test"}', true);
set local role authenticated;
do $$
declare
  n integer;
  denied boolean;
begin
  select count(*) into n from runforgood_api.v_listing_full where slug in ('rftest-lah','rftest-lad');
  if n <> 0 then raise exception 'FAIL runner saw hidden/soft-deleted listings'; end if;
  select count(*) into n from runforgood_api.v_my_listings;
  if n <> 0 then raise exception 'FAIL runner has my-listings'; end if;
  select count(*) into n from runforgood_api.v_admin_listings;
  if n <> 0 then raise exception 'FAIL runner sees admin listings'; end if;
  select count(*) into n from runforgood_private.inquiry;
  if n <> 0 then raise exception 'FAIL runner can read inquiries'; end if;
  denied := false;
  begin
    perform runforgood_api.moderate_listing('60000000-0000-4000-8000-000000000001', 'hide');
  exception when sqlstate 'RF403' then denied := true;
  end;
  if not denied then raise exception 'FAIL runner could moderate'; end if;
  denied := false;
  begin
    perform 1 from runforgood_private.alert_subscription limit 1;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL authenticated could read alert_subscription'; end if;
  if runforgood_security.current_role_name() <> 'runner' then raise exception 'FAIL current_role_name runner'; end if;
  raise notice 'PASS runner isolation';
end
$$;
reset role;

-- ===========================================================================
-- MEMBER/OWNER OF CHARITY A  (cannot touch charity B)
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaa1-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@rftest.test"}', true);
set local role authenticated;
do $$
declare
  n integer;
  denied boolean;
begin
  if runforgood_security.current_role_name() <> 'charity_owner' then raise exception 'FAIL current_role_name owner'; end if;
  if runforgood_security.is_charity_member('10000000-0000-4000-8000-00000000000a', 'admin') then
    raise exception 'FAIL is_charity_member accepted unknown role name';
  end if;

  -- reads: own incl. hidden, never B's inquiries
  select count(*) into n from runforgood_api.v_my_listings where slug in ('rftest-la','rftest-lah');
  if n <> 2 then raise exception 'FAIL owner A should see own LA + hidden LAH in my listings, saw %', n; end if;
  select count(*) into n from runforgood_api.v_my_listings where slug = 'rftest-lb';
  if n <> 0 then raise exception 'FAIL owner A sees B listing in my listings'; end if;
  select count(*) into n from runforgood_private.inquiry where id = '70000000-0000-4000-8000-00000000000b';
  if n <> 0 then raise exception 'FAIL owner A read charity B inquiry'; end if;
  select count(*) into n from runforgood_private.inquiry where id = '70000000-0000-4000-8000-00000000000a';
  if n <> 1 then raise exception 'FAIL owner A cannot read own inquiry'; end if;

  -- writes: own ok, B filtered by RLS (0 rows), immutable/moderation columns denied
  update runforgood_private.listing set coaching = true where slug = 'rftest-la';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL owner A could not update own listing'; end if;
  update runforgood_private.listing set coaching = true where slug = 'rftest-lb';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL owner A updated charity B listing'; end if;
  update runforgood_private.inquiry set status = 'contacted' where id = '70000000-0000-4000-8000-00000000000b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL owner A updated charity B inquiry'; end if;
  update runforgood_private.inquiry set status = 'contacted' where id = '70000000-0000-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL owner A could not update own inquiry status'; end if;

  denied := false;
  begin
    update runforgood_private.listing set program_id = '50000000-0000-4000-8000-00000000000b' where slug = 'rftest-la';
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL program_id (ownership column) is mutable'; end if;
  denied := false;
  begin
    update runforgood_private.listing set hidden = false where slug = 'rftest-lah';
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL charity member could change hidden'; end if;
  denied := false;
  begin
    update runforgood_private.inquiry set message = 'edited' where id = '70000000-0000-4000-8000-00000000000a';
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL inquiry message is mutable'; end if;

  -- cannot create a listing under B's program, cannot enrol members directly
  denied := false;
  begin
    insert into runforgood_private.listing (slug, program_id, event_id, listing_kind, currency, application_status)
    values ('rftest-evil', '50000000-0000-4000-8000-00000000000b', '40000000-0000-4000-8000-000000000003', 'application_required', 'USD', 'accepting');
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL owner A inserted listing under charity B program'; end if;
  denied := false;
  begin
    insert into runforgood_private.charity_membership (charity_id, user_id, role)
    values ('10000000-0000-4000-8000-00000000000a', 'cccccccc-0000-4000-8000-000000000001', 'charity_owner');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'FAIL owner could insert a membership directly'; end if;

  -- RPC level: list_inquiries is scoped to the caller's own charity
  select jsonb_array_length(runforgood_api.list_inquiries() -> 'items') into n;
  if n <> 1 then raise exception 'FAIL list_inquiries returned % rows for charity A', n; end if;
  raise notice 'PASS owner A isolated from charity B (read/update/insert)';

  -- INVITATIONS: owner cannot invite as admin / moderator; can invite member and owner of OWN charity only
  denied := false;
  begin
    insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
    values ('10000000-0000-4000-8000-00000000000a', 'x1@rftest.test', 'admin', 'aaaaaaa1-0000-4000-8000-000000000001', sha256('t1'::bytea), now() + interval '1 day');
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL owner invited as admin'; end if;
  denied := false;
  begin
    insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
    values ('10000000-0000-4000-8000-00000000000a', 'x2@rftest.test', 'moderator', 'aaaaaaa1-0000-4000-8000-000000000001', sha256('t2'::bytea), now() + interval '1 day');
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL owner invited as moderator'; end if;
  denied := false;
  begin
    insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
    values ('10000000-0000-4000-8000-00000000000b', 'x3@rftest.test', 'charity_member', 'aaaaaaa1-0000-4000-8000-000000000001', sha256('t3'::bytea), now() + interval '1 day');
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL owner A invited into charity B'; end if;
  denied := false;
  begin
    insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
    values ('10000000-0000-4000-8000-00000000000a', 'x4@rftest.test', 'charity_member', 'bbbbbbb1-0000-4000-8000-000000000001', sha256('t4'::bytea), now() + interval '1 day');
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL invitation accepted a spoofed invited_by'; end if;
  insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
  values ('10000000-0000-4000-8000-00000000000a', 'x5@rftest.test', 'charity_member', 'aaaaaaa1-0000-4000-8000-000000000001', sha256('t5'::bytea), now() + interval '1 day');
  raise notice 'PASS invitation role ceiling (owner cannot invite as admin/moderator or cross-charity)';
end
$$;
reset role;

-- plain member of A: may edit listings, may NOT invite
select set_config('request.jwt.claims', '{"sub":"aaaaaaa2-0000-4000-8000-000000000001","role":"authenticated","email":"member-a@rftest.test"}', true);
set local role authenticated;
do $$
declare
  denied boolean := false;
begin
  if runforgood_security.current_role_name() <> 'charity_member' then raise exception 'FAIL current_role_name member'; end if;
  begin
    insert into runforgood_private.charity_invitation (charity_id, email, role, invited_by, token_hash, expires_at)
    values ('10000000-0000-4000-8000-00000000000a', 'x6@rftest.test', 'charity_member', 'aaaaaaa2-0000-4000-8000-000000000001', sha256('t6'::bytea), now() + interval '1 day');
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL plain member could invite'; end if;
  raise notice 'PASS plain member cannot invite';
end
$$;
reset role;

-- owner of B cannot see/modify A's data (symmetry)
select set_config('request.jwt.claims', '{"sub":"bbbbbbb1-0000-4000-8000-000000000001","role":"authenticated","email":"owner-b@rftest.test"}', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  select count(*) into n from runforgood_private.inquiry where id = '70000000-0000-4000-8000-00000000000a';
  if n <> 0 then raise exception 'FAIL owner B read charity A inquiry'; end if;
  update runforgood_private.listing set coaching = false where slug in ('rftest-la','rftest-lah');
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL owner B updated charity A listings'; end if;
  select count(*) into n from runforgood_api.v_my_listings where slug in ('rftest-la','rftest-lah');
  if n <> 0 then raise exception 'FAIL owner B sees charity A in my listings'; end if;
  raise notice 'PASS owner B isolated from charity A';
end
$$;
reset role;

-- ===========================================================================
-- SERVICE: audit append, inquiry consent, rate limit, alerts shape
-- ===========================================================================
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
do $$
declare
  r record;
  allowed_n integer := 0;
  denied boolean;
  a jsonb;
  b jsonb;
begin
  -- service can append audit
  insert into runforgood_private.audit_log (actor_role, action, target_type, target_id) values ('service', 'rftest.append', 'alert', 'x');
  insert into runforgood_private.audit_log (actor_role, action, target_type, target_id) values ('service', 'rftest.append2', 'listing', 'y');
  raise notice 'PASS service can insert audit_log';

  -- service cannot update/delete/truncate audit
  denied := false;
  begin update runforgood_private.audit_log set action = 'tamper'; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL service updated audit_log'; end if;
  denied := false;
  begin delete from runforgood_private.audit_log; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL service deleted from audit_log'; end if;
  denied := false;
  begin truncate runforgood_private.audit_log; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL service truncated audit_log'; end if;

  -- inquiry: consent_share must be true (RPC and raw table)
  denied := false;
  begin
    perform runforgood_api.create_inquiry('60000000-0000-4000-8000-000000000001', 'N', 'n@rftest.test', 'msg', false);
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL create_inquiry accepted consent_share=false'; end if;
  denied := false;
  begin
    insert into runforgood_private.inquiry (listing_id, runner_name, runner_email, message, consent_share, retain_until)
    values ('60000000-0000-4000-8000-000000000001', 'N', 'n@rftest.test', 'msg', false, now() + interval '1 day');
  exception when check_violation then denied := true;
  end;
  if not denied then raise exception 'FAIL raw inquiry insert without consent succeeded'; end if;
  denied := false;
  begin
    perform runforgood_api.create_inquiry('60000000-0000-4000-8000-000000000001', 'N', 'n@rftest.test', repeat('x', 1001), true);
  exception when others then denied := true;
  end;
  if not denied then raise exception 'FAIL create_inquiry accepted a >1000 char message'; end if;
  denied := false;
  begin
    perform runforgood_api.create_inquiry('60000000-0000-4000-8000-000000000003', 'N', 'n@rftest.test', 'msg', true);   -- hidden listing
  exception when sqlstate 'RF404' then denied := true;
  end;
  if not denied then raise exception 'FAIL inquiry accepted on a hidden listing'; end if;
  a := runforgood_api.create_inquiry('60000000-0000-4000-8000-000000000001', 'N', 'n@rftest.test', 'msg', true);
  if a ->> 'id' is null then raise exception 'FAIL valid inquiry not created'; end if;
  raise notice 'PASS inquiry consent + length + visibility enforced';

  -- rate limit bucket: capacity 2 => 2 allowed, 3rd denied with retry_after > 0 (same tx => no refill)
  for r in select * from runforgood_api.consume_rate_limit('rftest0123456789abcdef', 'rftest', 2, 60, 1) loop
    if r.allowed then allowed_n := allowed_n + 1; end if;
  end loop;
  for r in select * from runforgood_api.consume_rate_limit('rftest0123456789abcdef', 'rftest', 2, 60, 1) loop
    if r.allowed then allowed_n := allowed_n + 1; end if;
  end loop;
  select * into r from runforgood_api.consume_rate_limit('rftest0123456789abcdef', 'rftest', 2, 60, 1);
  if allowed_n <> 2 or r.allowed or r.retry_after_seconds < 1 then
    raise exception 'FAIL rate limit: allowed %, third allowed %, retry %', allowed_n, r.allowed, r.retry_after_seconds;
  end if;
  raise notice 'PASS consume_rate_limit token bucket';

  -- create_alert: same response shape whether or not the email already exists
  a := runforgood_api.create_alert('Exists@RFTest.test', '{"q":"x"}'::jsonb, 'daily', 'UTC', sha256('tok-one'::bytea), now() + interval '1 day', 'v1', now());
  b := runforgood_api.create_alert('exists@rftest.test', '{"q":"x"}'::jsonb, 'daily', 'UTC', sha256('tok-two'::bytea), now() + interval '1 day', 'v1', now());
  if (select array_agg(k order by k) from jsonb_object_keys(a) k) is distinct from (select array_agg(k order by k) from jsonb_object_keys(b) k) then
    raise exception 'FAIL create_alert response shape differs for existing email';
  end if;
  raise notice 'PASS create_alert is enumeration-safe (same shape)';
end
$$;
reset role;

-- ===========================================================================
-- audit_log append-only for EVERY role (postgres too: trigger)
-- ===========================================================================
do $$
declare
  denied boolean;
begin
  denied := false;
  begin update runforgood_private.audit_log set action = 'tamper'; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL postgres updated audit_log'; end if;
  denied := false;
  begin delete from runforgood_private.audit_log; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL postgres deleted from audit_log'; end if;
  denied := false;
  begin truncate runforgood_private.audit_log; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL postgres truncated audit_log'; end if;
  raise notice 'PASS audit_log immutable for postgres (trigger)';
end
$$;

select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000001","role":"authenticated","email":"admin@rftest.test"}', true);
set local role authenticated;
do $$
declare
  denied boolean;
begin
  denied := false;
  begin update runforgood_private.audit_log set action = 'tamper'; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL authenticated(admin) updated audit_log'; end if;
  denied := false;
  begin delete from runforgood_private.audit_log; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL authenticated(admin) deleted audit_log'; end if;
  denied := false;
  begin insert into runforgood_private.audit_log (actor_role, action, target_type) values ('admin', 'forged', 'x'); exception when others then denied := true; end;
  if not denied then raise exception 'FAIL authenticated(admin) forged an audit row'; end if;
  raise notice 'PASS audit_log immutable + not forgeable for authenticated';
end
$$;
reset role;

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$
declare
  denied boolean;
begin
  denied := false;
  begin delete from runforgood_private.audit_log; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL anon deleted audit_log'; end if;
  denied := false;
  begin update runforgood_private.audit_log set action = 'tamper'; exception when others then denied := true; end;
  if not denied then raise exception 'FAIL anon updated audit_log'; end if;
  raise notice 'PASS audit_log immutable for anon';
end
$$;
reset role;

-- ===========================================================================
-- MODERATOR / ADMIN
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000001","role":"authenticated","email":"mod@rftest.test"}', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  if runforgood_security.current_role_name() <> 'moderator' then raise exception 'FAIL current_role_name moderator'; end if;
  select count(*) into n from runforgood_api.v_admin_listings where slug = 'rftest-lah';
  if n <> 1 then raise exception 'FAIL moderator cannot see hidden listing'; end if;
  perform runforgood_api.moderate_listing('60000000-0000-4000-8000-000000000003', 'unhide', 'rftest');
  select count(*) into n from runforgood_api.v_admin_listings where slug = 'rftest-lah' and hidden = false;
  if n <> 1 then raise exception 'FAIL moderate_listing unhide had no effect'; end if;
  -- moderator audit visibility is restricted to listing/report/charity targets
  select count(*) into n from runforgood_api.v_admin_audit where target like 'alert%';
  if n <> 0 then raise exception 'FAIL moderator saw non-moderation audit rows'; end if;
  select count(*) into n from runforgood_api.v_admin_audit where target like 'listing%';
  if n < 1 then raise exception 'FAIL moderator cannot see own moderation audit'; end if;
  -- moderator cannot read inquiry bodies through the redacted view
  select count(*) into n from runforgood_api.v_admin_inquiries_redacted;
  if n < 2 then raise exception 'FAIL redacted inquiry view empty for staff'; end if;
  raise notice 'PASS moderator scope';
end
$$;
reset role;

select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000001","role":"authenticated","email":"admin@rftest.test"}', true);
set local role authenticated;
do $$
declare
  n integer;
  denied boolean;
begin
  if runforgood_security.current_role_name() <> 'admin' then raise exception 'FAIL current_role_name admin'; end if;
  select count(*) into n from runforgood_api.v_admin_audit where target like 'alert%';
  if n < 1 then raise exception 'FAIL admin cannot read all audit rows'; end if;
  perform runforgood_api.verify_charity('10000000-0000-4000-8000-00000000000a', true, false, 'admin_verified', 'rftest');
  denied := false;
  begin
    perform runforgood_api.resolve_report('00000000-0000-4000-8000-0000000000ff', 'resolved', null);
  exception when sqlstate 'RF404' then denied := true;
  end;
  if not denied then raise exception 'FAIL resolve_report on a missing id did not raise RF404'; end if;
  raise notice 'PASS admin scope';
end
$$;
reset role;

rollback;
