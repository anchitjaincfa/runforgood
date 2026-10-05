-- =============================================================================
-- 0003_private_tables.sql  (PROPOSAL)
-- Sensitive / operational tables in runforgood_private.
-- Tokens are stored ONLY as sha256 bytea (32 bytes). Raw tokens never touch the DB.
-- Grants + RLS + policies live in 0004.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- staff_role: authority for moderator/admin (read by runforgood_security.is_staff/is_admin).
-- Written only by service_role / migrations (no authenticated write grant, see 0004).
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.staff_role (
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('moderator','admin')),
  created_at  timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------------------------------------------------------------------------
-- alert_subscription (double opt-in; one token covers confirm + manage until expires_at)
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.alert_subscription (
  id               uuid primary key default gen_random_uuid(),
  email            text not null check (email = lower(email) and char_length(email) between 3 and 200),
  query            jsonb not null default '{}'::jsonb check (jsonb_typeof(query) = 'object' and octet_length(query::text) <= 4096),
  query_hash       text not null check (char_length(query_hash) = 32),
  frequency        runforgood_private.alert_frequency not null,
  timezone         text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  quiet_start_hour smallint check (quiet_start_hour is null or quiet_start_hour between 0 and 23),
  quiet_end_hour   smallint check (quiet_end_hour is null or quiet_end_hour between 0 and 23),
  confirmed_at     timestamptz,
  token_hash       bytea not null check (octet_length(token_hash) = 32),
  expires_at       timestamptz not null,
  suppressed_at    timestamptz,
  unsubscribed_at  timestamptz,
  last_sent_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint alert_subscription_quiet_pair_chk check ((quiet_start_hour is null) = (quiet_end_hour is null)),
  constraint alert_subscription_token_key unique (token_hash),
  constraint alert_subscription_dedupe_key unique (email, query_hash, frequency)
);
create index if not exists alert_subscription_due_idx
  on runforgood_private.alert_subscription (frequency, last_sent_at)
  where confirmed_at is not null and suppressed_at is null and unsubscribed_at is null;

-- consent_log: proof of consent WITHOUT storing the raw email (sha256 of lower(email)).
create table if not exists runforgood_private.consent_log (
  id              uuid primary key default gen_random_uuid(),
  purpose         text not null check (purpose in ('alert_subscribe','alert_withdraw','inquiry_share','report_contact')),
  subject_id      uuid,
  email_hash      bytea check (email_hash is null or octet_length(email_hash) = 32),
  policy_version  text not null check (char_length(policy_version) between 1 and 40),
  accepted_at     timestamptz not null,
  created_at      timestamptz not null default now()
);
create index if not exists consent_log_subject_idx on runforgood_private.consent_log (subject_id);

-- owner_key: caller-supplied opaque key = hex sha256 of the anonymous session id or "u:<uid>".
create table if not exists runforgood_private.saved_listing (
  id          uuid primary key default gen_random_uuid(),
  owner_key   text not null check (char_length(owner_key) between 8 and 128),
  listing_id  uuid not null references runforgood_private.listing(id) on delete cascade,
  created_at  timestamptz not null default now(),
  constraint saved_listing_owner_listing_key unique (owner_key, listing_id)
);

create table if not exists runforgood_private.saved_preset (
  id          uuid primary key default gen_random_uuid(),
  owner_key   text not null check (char_length(owner_key) between 8 and 128),
  name        text not null check (char_length(name) between 1 and 60),
  query       jsonb not null default '{}'::jsonb check (jsonb_typeof(query) = 'object' and octet_length(query::text) <= 4096),
  created_at  timestamptz not null default now()
);
create index if not exists saved_preset_owner_idx on runforgood_private.saved_preset (owner_key);

-- ---------------------------------------------------------------------------
-- inquiry: message <= 1000 chars, consent_share MUST be true, retained until retain_until
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.inquiry (
  id             uuid primary key default gen_random_uuid(),
  listing_id     uuid not null references runforgood_private.listing(id) on delete restrict,
  charity_id     uuid not null references runforgood_private.charity(id) on delete restrict,  -- stamped by trigger
  runner_name    text not null check (char_length(runner_name) between 1 and 80),
  runner_email   text not null check (char_length(runner_email) between 3 and 200),
  message        text not null check (char_length(message) between 1 and 1000),
  consent_share  boolean not null check (consent_share is true),
  status         runforgood_private.inquiry_status not null default 'new',
  retain_until   timestamptz not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists inquiry_charity_status_idx on runforgood_private.inquiry (charity_id, status, created_at desc);
create index if not exists inquiry_listing_idx on runforgood_private.inquiry (listing_id);
create index if not exists inquiry_retain_idx on runforgood_private.inquiry (retain_until);

-- charity_id is always derived from the listing (never client supplied).
create or replace function runforgood_security.stamp_inquiry_charity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select p.charity_id into new.charity_id
    from runforgood_private.listing l
    join runforgood_private.charity_program p on p.id = l.program_id
   where l.id = new.listing_id;
  if new.charity_id is null then
    raise exception 'listing not found' using errcode = 'RF404';
  end if;
  return new;
end
$$;
revoke all on function runforgood_security.stamp_inquiry_charity() from public, anon, authenticated;
grant execute on function runforgood_security.stamp_inquiry_charity() to service_role;

drop trigger if exists inquiry_stamp_charity on runforgood_private.inquiry;
create trigger inquiry_stamp_charity before insert on runforgood_private.inquiry
  for each row execute function runforgood_security.stamp_inquiry_charity();

drop trigger if exists inquiry_immutable on runforgood_private.inquiry;
create trigger inquiry_immutable before update on runforgood_private.inquiry
  for each row execute function runforgood_security.guard_immutable_columns(
    'id','listing_id','charity_id','runner_name','runner_email','message','consent_share','retain_until','created_at');

drop trigger if exists inquiry_set_updated_at on runforgood_private.inquiry;
create trigger inquiry_set_updated_at before update on runforgood_private.inquiry
  for each row execute function runforgood_security.set_updated_at();

-- access_log: who read inquiry PII (written by SECURITY DEFINER list RPCs)
create table if not exists runforgood_private.access_log (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  actor_id     uuid,
  action       text not null check (char_length(action) between 1 and 60),
  target_type  text not null check (char_length(target_type) between 1 and 60),
  target_count integer not null default 1,
  charity_id   uuid
);
create index if not exists access_log_at_idx on runforgood_private.access_log (at desc);

-- ---------------------------------------------------------------------------
-- report / outcome / listing_signal
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.report (
  id               uuid primary key default gen_random_uuid(),
  listing_id       uuid not null references runforgood_private.listing(id) on delete cascade,
  reason           runforgood_private.report_reason not null,
  details          text check (details is null or char_length(details) <= 1000),
  reporter_email   text check (reporter_email is null or char_length(reporter_email) <= 200),
  status           runforgood_private.report_status not null default 'open',
  resolution_note  text check (resolution_note is null or char_length(resolution_note) <= 500),
  resolved_by      uuid references auth.users(id) on delete set null,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists report_listing_idx on runforgood_private.report (listing_id);
create index if not exists report_status_idx on runforgood_private.report (status, created_at desc);

create table if not exists runforgood_private.outcome (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references runforgood_private.listing(id) on delete cascade,
  owner_key   text not null check (char_length(owner_key) between 8 and 128),
  outcome     runforgood_private.outcome_kind not null,
  note        text check (note is null or char_length(note) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists outcome_listing_idx on runforgood_private.outcome (listing_id, outcome);
create index if not exists outcome_owner_idx on runforgood_private.outcome (owner_key);

create table if not exists runforgood_private.listing_signal (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references runforgood_private.listing(id) on delete cascade,
  owner_key   text not null check (char_length(owner_key) between 8 and 128),
  signal      runforgood_private.listing_signal_kind not null,
  created_at  timestamptz not null default now(),
  constraint listing_signal_owner_key unique (listing_id, owner_key, signal)
);

-- ---------------------------------------------------------------------------
-- event (analytics): allowlisted names, no PII; session id is stored hashed
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.event (
  id            bigint generated always as identity primary key,
  name          text not null check (name in (
    'page_viewed','board_viewed','filter_applied','listing_viewed','race_viewed','charity_viewed','compare_used',
    'finder_completed','planner_used','cost_calculated','listing_saved','preset_saved','alert_requested',
    'alert_confirmed','alert_unsubscribed','outbound_clicked','outcome_reported','signal_posted','report_submitted',
    'inquiry_submitted','charity_claimed','listing_created','listing_confirmed','email_previewed','preview_mutation_simulated')),
  props         jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 1024),
  session_hash  text not null check (session_hash ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now()
);
create index if not exists event_name_created_idx on runforgood_private.event (name, created_at desc);

-- ---------------------------------------------------------------------------
-- outbox (email queue; categories mirror EMAIL_CATEGORY)
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.outbox (
  id               uuid primary key default gen_random_uuid(),
  category         runforgood_private.email_category not null,
  template         text not null check (char_length(template) between 1 and 60),
  to_email         text not null check (char_length(to_email) between 3 and 200),
  subject_id       uuid,
  payload          jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  idempotency_key  text not null check (char_length(idempotency_key) between 8 and 200),
  status           text not null default 'queued' check (status in ('queued','sending','sent','failed','skipped','suppressed')),
  scheduled_at     timestamptz not null default now(),
  attempts         integer not null default 0 check (attempts >= 0),
  last_error       text check (last_error is null or char_length(last_error) <= 500),
  sent_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint outbox_idempotency_key_key unique (idempotency_key)
);
create index if not exists outbox_dispatch_idx on runforgood_private.outbox (scheduled_at) where status = 'queued';
create index if not exists outbox_subject_idx on runforgood_private.outbox (subject_id);

drop trigger if exists outbox_set_updated_at on runforgood_private.outbox;
create trigger outbox_set_updated_at before update on runforgood_private.outbox
  for each row execute function runforgood_security.set_updated_at();

-- ---------------------------------------------------------------------------
-- rate_limit_bucket: token bucket, one row per (key hash, action); updated atomically
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.rate_limit_bucket (
  bucket_key_hash  text not null check (char_length(bucket_key_hash) between 16 and 128),
  action           text not null check (char_length(action) between 1 and 60),
  tokens           double precision not null,
  last_allowed     boolean not null default true,
  updated_at       timestamptz not null default now(),
  primary key (bucket_key_hash, action)
);
create index if not exists rate_limit_bucket_updated_idx on runforgood_private.rate_limit_bucket (updated_at);

-- ---------------------------------------------------------------------------
-- audit_log: APPEND ONLY. No UPDATE/DELETE/TRUNCATE grant for any role (0004) + trigger here.
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.audit_log (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  actor_id     uuid,
  actor_role   text not null check (char_length(actor_role) between 1 and 40),
  action       text not null check (char_length(action) between 1 and 80),
  target_type  text not null check (char_length(target_type) between 1 and 60),
  target_id    text check (target_id is null or char_length(target_id) <= 120),
  detail       jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_at_idx on runforgood_private.audit_log (at desc);
create index if not exists audit_log_target_idx on runforgood_private.audit_log (target_type, target_id);

create or replace function runforgood_security.audit_log_block_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only (% blocked)', tg_op using errcode = 'RF403';
end
$$;
revoke all on function runforgood_security.audit_log_block_mutation() from public;
grant execute on function runforgood_security.audit_log_block_mutation() to anon, authenticated, service_role;

drop trigger if exists audit_log_no_update_delete on runforgood_private.audit_log;
create trigger audit_log_no_update_delete before update or delete on runforgood_private.audit_log
  for each row execute function runforgood_security.audit_log_block_mutation();

drop trigger if exists audit_log_no_truncate on runforgood_private.audit_log;
create trigger audit_log_no_truncate before truncate on runforgood_private.audit_log
  for each statement execute function runforgood_security.audit_log_block_mutation();

-- ---------------------------------------------------------------------------
-- imports / extraction / sources
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.import_batch (
  id          uuid primary key default gen_random_uuid(),
  charity_id  uuid not null references runforgood_private.charity(id) on delete cascade,
  created_by  uuid references auth.users(id) on delete set null,
  status      runforgood_private.import_status not null default 'staged',
  csv_hash    text not null check (char_length(csv_hash) between 8 and 128),
  created_at  timestamptz not null default now()
);
create index if not exists import_batch_charity_idx on runforgood_private.import_batch (charity_id, created_at desc);

create table if not exists runforgood_private.import_row (
  id          uuid primary key default gen_random_uuid(),
  batch_id    uuid not null references runforgood_private.import_batch(id) on delete cascade,
  row_number  integer not null check (row_number >= 1),
  listing     jsonb not null default '{}'::jsonb,
  errors      jsonb not null default '[]'::jsonb,
  warnings    jsonb not null default '[]'::jsonb,
  constraint import_row_batch_row_key unique (batch_id, row_number)
);

create table if not exists runforgood_private.extraction_run (
  id            uuid primary key default gen_random_uuid(),
  charity_id    uuid references runforgood_private.charity(id) on delete cascade,  -- null when staff-initiated
  requested_by  uuid references auth.users(id) on delete set null,
  source_url    text not null check (source_url ~ '^https://' and char_length(source_url) <= 2000),
  source_hash   text not null check (char_length(source_hash) between 8 and 128),
  method        text not null check (method in ('deterministic','llm')),
  fields        jsonb not null default '[]'::jsonb,
  status        runforgood_private.extraction_status not null default 'pending_review',
  listing_id    uuid references runforgood_private.listing(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists extraction_run_charity_idx on runforgood_private.extraction_run (charity_id, created_at desc);

create table if not exists runforgood_private.source_domain (
  id               uuid primary key default gen_random_uuid(),
  domain           text not null check (domain = lower(domain) and char_length(domain) between 3 and 120),
  allowed          boolean not null default false,
  robots_ok        boolean,
  last_checked_at  timestamptz,
  last_hash        text,
  created_at       timestamptz not null default now(),
  constraint source_domain_domain_key unique (domain)
);

create table if not exists runforgood_private.source_snapshot (
  id            uuid primary key default gen_random_uuid(),
  domain_id     uuid not null references runforgood_private.source_domain(id) on delete cascade,
  url           text not null check (char_length(url) <= 2000),
  content_hash  text not null check (char_length(content_hash) between 8 and 128),
  http_status   integer,
  changed       boolean not null default false,
  fetched_at    timestamptz not null default now()
);
create index if not exists source_snapshot_domain_idx on runforgood_private.source_snapshot (domain_id, fetched_at desc);

-- ---------------------------------------------------------------------------
-- admin / trust operations
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.outreach_contact (
  id             uuid primary key default gen_random_uuid(),
  charity_name   text not null check (char_length(charity_name) between 1 and 200),
  contact_email  text check (contact_email is null or char_length(contact_email) <= 200),
  status         runforgood_private.outreach_status not null default 'not_contacted',
  draft          text check (draft is null or char_length(draft) <= 2000),
  notes          text check (notes is null or char_length(notes) <= 1000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
drop trigger if exists outreach_contact_set_updated_at on runforgood_private.outreach_contact;
create trigger outreach_contact_set_updated_at before update on runforgood_private.outreach_contact
  for each row execute function runforgood_security.set_updated_at();

create table if not exists runforgood_private.duplicate_candidate (
  id          uuid primary key default gen_random_uuid(),
  listing_a   uuid not null references runforgood_private.listing(id) on delete cascade,
  listing_b   uuid not null references runforgood_private.listing(id) on delete cascade,
  similarity  numeric(4,3) not null check (similarity between 0 and 1),
  reasons     text[] not null default '{}',
  decision    runforgood_private.dedupe_decision,
  decided_by  uuid references auth.users(id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  constraint duplicate_candidate_distinct_chk check (listing_a <> listing_b),
  constraint duplicate_candidate_pair_key unique (listing_a, listing_b)
);

create table if not exists runforgood_private.evidence_conflict (
  id            uuid primary key default gen_random_uuid(),
  listing_id    uuid not null references runforgood_private.listing(id) on delete cascade,
  field         text not null check (char_length(field) between 1 and 60),
  conflict_values jsonb not null default '[]'::jsonb,
  chosen_value  text check (chosen_value is null or char_length(chosen_value) <= 300),
  note          text check (note is null or char_length(note) <= 500),
  resolved_by   uuid references auth.users(id) on delete set null,
  resolved_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists evidence_conflict_listing_idx on runforgood_private.evidence_conflict (listing_id);

create table if not exists runforgood_private.organizer_claim (
  id             uuid primary key default gen_random_uuid(),
  series_id      uuid not null references runforgood_private.race_series(id) on delete cascade,
  contact_email  text not null check (char_length(contact_email) between 3 and 200),
  role           text not null check (char_length(role) between 1 and 80),
  note           text check (note is null or char_length(note) <= 500),
  status         runforgood_private.organizer_claim_status not null default 'pending',
  decided_by     uuid references auth.users(id) on delete set null,
  decided_at     timestamptz,
  created_at     timestamptz not null default now()
);

create table if not exists runforgood_private.message_template (
  id          uuid primary key default gen_random_uuid(),
  charity_id  uuid not null references runforgood_private.charity(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  body        text not null check (char_length(body) between 1 and 1500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists message_template_charity_idx on runforgood_private.message_template (charity_id);
drop trigger if exists message_template_set_updated_at on runforgood_private.message_template;
create trigger message_template_set_updated_at before update on runforgood_private.message_template
  for each row execute function runforgood_security.set_updated_at();

create table if not exists runforgood_private.embed_config (
  charity_id  uuid primary key references runforgood_private.charity(id) on delete cascade,
  theme       text not null default 'light' check (theme in ('light','dark')),
  max_items   integer not null default 6 check (max_items between 1 and 12),
  updated_at  timestamptz not null default now()
);
drop trigger if exists embed_config_set_updated_at on runforgood_private.embed_config;
create trigger embed_config_set_updated_at before update on runforgood_private.embed_config
  for each row execute function runforgood_security.set_updated_at();

-- charity_claim: contact email lives here (staff-only), NOT on the public charity row.
create table if not exists runforgood_private.charity_claim (
  id             uuid primary key default gen_random_uuid(),
  charity_id     uuid references runforgood_private.charity(id) on delete cascade,
  charity_name   text not null check (char_length(charity_name) between 2 and 120),
  website        text not null check (website ~ '^https?://'),
  contact_email  text not null check (char_length(contact_email) between 3 and 200),
  ein_like       text check (ein_like is null or ein_like ~ '^[0-9]{2}-?[0-9]{7}$'),
  mission        text check (mission is null or char_length(mission) <= 600),
  claimed_by     uuid references auth.users(id) on delete set null,
  status         runforgood_private.organizer_claim_status not null default 'pending',
  created_at     timestamptz not null default now()
);
create index if not exists charity_claim_charity_idx on runforgood_private.charity_claim (charity_id);

-- internal_note: staff-only free text about a listing/charity (never in any public view)
create table if not exists runforgood_private.internal_note (
  id           uuid primary key default gen_random_uuid(),
  target_type  text not null check (target_type in ('listing','charity','report')),
  target_id    uuid not null,
  body         text not null check (char_length(body) between 1 and 2000),
  author_id    uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists internal_note_target_idx on runforgood_private.internal_note (target_type, target_id);

-- confirmation_token: single-use capability for "confirm my listing" emails
create table if not exists runforgood_private.confirmation_token (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references runforgood_private.listing(id) on delete cascade,
  token_hash  bytea not null check (octet_length(token_hash) = 32),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  constraint confirmation_token_hash_key unique (token_hash)
);
create index if not exists confirmation_token_listing_idx on runforgood_private.confirmation_token (listing_id);
