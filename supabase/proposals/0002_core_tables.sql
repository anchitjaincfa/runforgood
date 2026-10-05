-- =============================================================================
-- 0002_core_tables.sql  (PROPOSAL)
-- Core catalog + charity + listing tables in runforgood_private.
-- Conventions: uuid PKs, timestamptz, money = integer minor units (bigint),
-- soft delete via soft_deleted_at, FKs RESTRICT for catalog data (no silent cascades),
-- CASCADE only for rows that cannot exist without the parent (evidence, memberships...).
-- RLS ENABLE/FORCE, grants and policies are in 0004 (every table here is covered by
-- the tripwire at the end of 0004).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- race_series (+ normalized location)
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.race_series (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null,
  name          text not null check (char_length(name) between 1 and 200),
  official_url  text check (official_url is null or official_url ~ '^https?://'),
  city          text not null check (char_length(city) between 1 and 120),
  region        text check (region is null or char_length(region) <= 120),
  country_code  text not null check (country_code ~ '^[A-Z]{2}$'),
  lat           numeric(9,6) check (lat is null or lat between -90 and 90),
  lng           numeric(9,6) check (lng is null or lng between -180 and 180),
  blurb         text not null default '' check (char_length(blurb) <= 1000),
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint race_series_slug_chk check (slug ~ '^[a-z0-9-]+$' and char_length(slug) between 1 and 120),
  constraint race_series_slug_key unique (slug),
  constraint race_series_latlng_pair_chk check ((lat is null) = (lng is null))
);

create table if not exists runforgood_private.race_edition (
  id                 uuid primary key default gen_random_uuid(),
  series_id          uuid not null references runforgood_private.race_series(id) on delete restrict,
  year               integer not null check (year between 2000 and 2100),
  start_at           timestamptz not null,
  timezone           text not null check (char_length(timezone) between 1 and 64),
  status             runforgood_private.edition_status not null default 'upcoming',
  lottery_opens_at   timestamptz,
  lottery_closes_at  timestamptz,
  lottery_results_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint race_edition_series_year_key unique (series_id, year)
);

create table if not exists runforgood_private.race_event (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid not null references runforgood_private.race_edition(id) on delete restrict,
  slug        text not null,
  kind        runforgood_private.race_event_kind not null,
  distance_m  integer not null check (distance_m > 0),
  start_at    timestamptz not null,
  currency    runforgood_private.currency not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint race_event_slug_chk check (slug ~ '^[a-z0-9-]+$' and char_length(slug) between 1 and 120),
  constraint race_event_edition_slug_key unique (edition_id, slug)
);

-- ---------------------------------------------------------------------------
-- charity (+ normalized location). No contact email / internal notes here:
-- those live in charity_claim / internal_note (private, staff-only).
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.charity (
  id                         uuid primary key default gen_random_uuid(),
  slug                       text not null,
  name                       text not null check (char_length(name) between 2 and 200),
  mission                    text not null default '' check (char_length(mission) <= 600),
  causes                     runforgood_private.cause[] not null default '{}',
  size                       runforgood_private.charity_size not null default 'small',
  website                    text check (website is null or website ~ '^https?://'),
  identity_verified          boolean not null default false,
  official_partner_verified  boolean not null default false,
  verification               runforgood_private.charity_verification not null default 'pending',
  is_demo                    boolean not null default false,
  city                       text check (city is null or char_length(city) <= 120),
  region                     text check (region is null or char_length(region) <= 120),
  country_code               text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  lat                        numeric(9,6) check (lat is null or lat between -90 and 90),
  lng                        numeric(9,6) check (lng is null or lng between -180 and 180),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint charity_slug_chk check (slug ~ '^[a-z0-9-]+$' and char_length(slug) between 1 and 120),
  constraint charity_slug_key unique (slug),
  constraint charity_latlng_pair_chk check ((lat is null) = (lng is null))
);

-- Membership: one row per (charity, user). Rows are created by accept_invitation / admin / service,
-- never by owner INSERT (an owner cannot enrol arbitrary user ids).
create table if not exists runforgood_private.charity_membership (
  id          uuid primary key default gen_random_uuid(),
  charity_id  uuid not null references runforgood_private.charity(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('charity_member','charity_owner')),
  email       text check (email is null or char_length(email) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint charity_membership_charity_user_key unique (charity_id, user_id)
);

-- Invitation: role is limited to the two charity roles by CHECK, so "owner invites admin" is
-- impossible at the data layer too (policy additionally enforces invited role <= inviter role).
create table if not exists runforgood_private.charity_invitation (
  id           uuid primary key default gen_random_uuid(),
  charity_id   uuid not null references runforgood_private.charity(id) on delete cascade,
  email        text not null check (email = lower(email) and char_length(email) between 3 and 200),
  role         text not null check (role in ('charity_member','charity_owner')),
  invited_by   uuid references auth.users(id) on delete set null,
  token_hash   bytea not null check (octet_length(token_hash) = 32),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now(),
  constraint charity_invitation_token_key unique (token_hash)
);

create table if not exists runforgood_private.charity_program (
  id                    uuid primary key default gen_random_uuid(),
  charity_id            uuid not null references runforgood_private.charity(id) on delete restrict,
  edition_id            uuid not null references runforgood_private.race_edition(id) on delete restrict,
  official_program_url  text check (official_program_url is null or official_program_url ~ '^https?://'),
  partnership_status    runforgood_private.partnership_status not null default 'unknown',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint charity_program_charity_edition_key unique (charity_id, edition_id)
);

-- ---------------------------------------------------------------------------
-- listing  (all ListingRow columns; money integer minor units)
-- ---------------------------------------------------------------------------
create table if not exists runforgood_private.listing (
  id                       uuid primary key default gen_random_uuid(),
  slug                     text not null,
  program_id               uuid not null references runforgood_private.charity_program(id) on delete restrict,
  event_id                 uuid not null references runforgood_private.race_event(id) on delete restrict,
  listing_kind             runforgood_private.listing_kind not null,
  minimum_minor            bigint check (minimum_minor is null or minimum_minor between 0 and 100000000000),
  currency                 runforgood_private.currency not null,
  registration_fee_minor   bigint check (registration_fee_minor is null or registration_fee_minor between 0 and 100000000000),
  fundraising_is_liability boolean,
  shortfall_policy         runforgood_private.shortfall_policy not null default 'unknown',
  deadline_at              timestamptz,
  apply_url                text check (apply_url is null or apply_url ~ '^https?://'),
  application_status       runforgood_private.application_status not null,
  inventory_level          runforgood_private.inventory_level not null default 'unknown',
  verification_status      runforgood_private.verification_status not null default 'unverified',
  last_confirmed_at        timestamptz,
  perks                    text[] not null default '{}' check (cardinality(perks) <= 12),
  commitments              text[] not null default '{}' check (cardinality(commitments) <= 12),
  coaching                 boolean not null default false,
  experience_required      boolean not null default false,
  refund                   text check (refund is null or char_length(refund) <= 300),
  transfer                 text check (transfer is null or char_length(transfer) <= 300),
  deferral                 text check (deferral is null or char_length(deferral) <= 300),
  minimum_age              smallint check (minimum_age is null or minimum_age between 0 and 100),
  residency                text[] not null default '{}',
  training_geography       text[] not null default '{}',
  hidden                   boolean not null default false,
  disputed                 boolean not null default false,
  soft_deleted_at          timestamptz,
  is_demo                  boolean not null default false,
  created_by               uuid references auth.users(id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint listing_slug_chk check (slug ~ '^[a-z0-9-]+$' and char_length(slug) between 1 and 120),
  constraint listing_slug_key unique (slug)
);

-- One live listing per (program, event); soft-deleted rows do not block re-creation.
create unique index if not exists listing_program_event_live_key
  on runforgood_private.listing (program_id, event_id) where soft_deleted_at is null;

-- Board-query indexes (event_id, status, deadline, freshness, charity via program).
create index if not exists listing_event_id_idx on runforgood_private.listing (event_id);
create index if not exists listing_program_id_idx on runforgood_private.listing (program_id);
create index if not exists listing_application_status_idx on runforgood_private.listing (application_status);
create index if not exists listing_deadline_at_idx on runforgood_private.listing (deadline_at);
create index if not exists listing_last_confirmed_at_idx on runforgood_private.listing (last_confirmed_at);
create index if not exists listing_public_board_idx
  on runforgood_private.listing (event_id, application_status, deadline_at)
  where hidden = false and soft_deleted_at is null;
create index if not exists charity_program_charity_id_idx on runforgood_private.charity_program (charity_id);
create index if not exists charity_program_edition_id_idx on runforgood_private.charity_program (edition_id);
create index if not exists race_edition_series_id_idx on runforgood_private.race_edition (series_id);
create index if not exists race_event_edition_id_idx on runforgood_private.race_event (edition_id);
create index if not exists race_series_country_city_idx on runforgood_private.race_series (country_code, city);
create index if not exists charity_country_city_idx on runforgood_private.charity (country_code, city);
create index if not exists charity_membership_user_id_idx on runforgood_private.charity_membership (user_id);
create index if not exists charity_invitation_charity_id_idx on runforgood_private.charity_invitation (charity_id);

create table if not exists runforgood_private.listing_evidence (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references runforgood_private.listing(id) on delete cascade,
  field        text not null check (char_length(field) between 1 and 60),
  value_hash   text not null check (char_length(value_hash) between 8 and 128),
  source_type  runforgood_private.source_type not null,
  source_url   text check (source_url is null or source_url ~ '^https?://'),
  asserted_by  text check (asserted_by is null or char_length(asserted_by) <= 200),  -- may be an email: never in public views
  observed_at  timestamptz not null default now(),
  expires_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists listing_evidence_listing_id_idx on runforgood_private.listing_evidence (listing_id, field);

-- ---------------------------------------------------------------------------
-- updated_at triggers + immutability guards
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['race_series','race_edition','race_event','charity','charity_membership','charity_program','listing']
  loop
    execute pg_catalog.format('drop trigger if exists %I on runforgood_private.%I', t || '_set_updated_at', t);
    execute pg_catalog.format(
      'create trigger %I before update on runforgood_private.%I for each row execute function runforgood_security.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end
$$;

drop trigger if exists listing_immutable on runforgood_private.listing;
create trigger listing_immutable before update on runforgood_private.listing
  for each row execute function runforgood_security.guard_immutable_columns('id','program_id','event_id','slug','created_by','created_at');

drop trigger if exists charity_program_immutable on runforgood_private.charity_program;
create trigger charity_program_immutable before update on runforgood_private.charity_program
  for each row execute function runforgood_security.guard_immutable_columns('id','charity_id','edition_id','created_at');

drop trigger if exists charity_membership_immutable on runforgood_private.charity_membership;
create trigger charity_membership_immutable before update on runforgood_private.charity_membership
  for each row execute function runforgood_security.guard_immutable_columns('id','charity_id','user_id','created_at');

drop trigger if exists charity_slug_immutable on runforgood_private.charity;
create trigger charity_slug_immutable before update on runforgood_private.charity
  for each row execute function runforgood_security.guard_immutable_columns('id','slug','created_at');

drop trigger if exists listing_evidence_immutable on runforgood_private.listing_evidence;
create trigger listing_evidence_immutable before update on runforgood_private.listing_evidence
  for each row execute function runforgood_security.guard_immutable_columns('id','listing_id','field','value_hash','source_type','created_at');

-- created_by / evidence asserted_by are stamped from the JWT on insert (never client supplied).
create or replace function runforgood_security.stamp_listing_created_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- service/postgres inserts (auth.uid() is null) keep whatever the caller set.
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end
$$;
revoke all on function runforgood_security.stamp_listing_created_by() from public;
grant execute on function runforgood_security.stamp_listing_created_by() to anon, authenticated, service_role;

drop trigger if exists listing_stamp_created_by on runforgood_private.listing;
create trigger listing_stamp_created_by before insert on runforgood_private.listing
  for each row execute function runforgood_security.stamp_listing_created_by();

create or replace function runforgood_security.stamp_evidence_asserted_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.asserted_by := auth.uid()::text;
  end if;
  return new;
end
$$;
revoke all on function runforgood_security.stamp_evidence_asserted_by() from public;
grant execute on function runforgood_security.stamp_evidence_asserted_by() to anon, authenticated, service_role;

drop trigger if exists listing_evidence_stamp on runforgood_private.listing_evidence;
create trigger listing_evidence_stamp before insert on runforgood_private.listing_evidence
  for each row execute function runforgood_security.stamp_evidence_asserted_by();
