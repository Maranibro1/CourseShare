-- Media & Sponsorship marketplace: tables, security rules and the deal state machine.
--
-- The rules from the build plan are enforced here, in the database, not only in the app:
--   * the poster chooses (only the listing owner can accept an applicant);
--   * the buyer pays first (a deal cannot move past "awaiting payment" without a held payment);
--   * work starts only after a deal check passed or a person approved it;
--   * the payment provider confirms money (only the server, holding a secret, can mark a payment held);
--   * a payout happens once (payments move held -> releasing -> paid_out, never back);
--   * a person handles doubt (failed or unsure checks and disputes open a case for staff).

create extension if not exists pgcrypto with schema extensions;

-------------------------------------------------------------------------------
-- Private settings (not reachable through the public API)
-------------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

create table private.app_config (
  id boolean primary key default true check (id),
  -- sha256 of the server's APP_SYSTEM_SECRET. Only the server knows the secret itself.
  system_secret_hash text not null,
  fee_bps integer not null default 1000 check (fee_bps between 0 and 5000),      -- 1000 = 10%
  objection_hours integer not null default 72 check (objection_hours between 1 and 720),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  launch_city text not null default 'Nairobi',
  min_age integer not null default 18
);
-- Until the real secret is set (see README), the hash matches nothing anyone knows.
insert into private.app_config (system_secret_hash)
values (encode(extensions.digest(extensions.gen_random_bytes(32), 'sha256'), 'hex'));

create or replace function private.config() returns private.app_config
language sql stable security definer set search_path = '' as $$
  select * from private.app_config where id
$$;

create or replace function private.require_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or length(p_secret) < 32 or
     encode(extensions.digest(p_secret, 'sha256'), 'hex') <> (select system_secret_hash from private.app_config where id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
end $$;

-------------------------------------------------------------------------------
-- Tables
-------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  account_type text not null default 'talent'
    check (account_type in ('company', 'ad_space_owner', 'talent', 'media_team', 'sports_organisation')),
  city text not null default '' check (char_length(city) <= 80),
  bio text not null default '' check (char_length(bio) <= 2000),
  audience text not null default '' check (char_length(audience) <= 300),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300),
  work_photos text[] not null default '{}' check (cardinality(work_photos) <= 12),
  work_links text[] not null default '{}' check (cardinality(work_links) <= 10),
  is_verified boolean not null default false,
  is_staff boolean not null default false,
  adult_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('need', 'offer')),
  category text not null check (category in ('ad_space', 'people', 'media_teams', 'sponsorships')),
  subcategory text not null,
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 5000),
  city text not null check (char_length(city) between 1 and 80),
  price_cents bigint not null check (price_cents > 0 and price_cents <= 100000000000),
  currency text not null default 'KES',
  starts_on date,
  ends_on date,
  photos text[] not null default '{}' check (cardinality(photos) <= 8),
  status text not null default 'open' check (status in ('open', 'closed')),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on),
  check (is_sample or owner_id is not null),
  check (
    (category = 'ad_space' and subcategory in ('bus', 'shop_wall', 'livestream')) or
    (category = 'people' and subcategory in ('athlete', 'actor', 'musician', 'creator')) or
    (category = 'media_teams' and subcategory in ('film_crew', 'storyteller')) or
    (category = 'sponsorships' and subcategory in ('talent_seeking', 'brand_offer'))
  )
);
create index listings_feed_idx on public.listings (status, created_at desc);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  proposed_price_cents bigint not null check (proposed_price_cents > 0 and proposed_price_cents <= 100000000000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (listing_id, applicant_id)
);
create index applications_applicant_idx on public.applications (applicant_id);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id),
  application_id uuid not null unique references public.applications (id),
  buyer_id uuid not null references public.profiles (id),
  seller_id uuid not null references public.profiles (id),
  title text not null,
  terms text not null check (char_length(terms) between 1 and 5000),
  terms_version integer not null default 1,
  price_cents bigint not null check (price_cents > 0 and price_cents <= 100000000000),
  currency text not null,
  fee_bps integer not null,
  fee_cents bigint not null default 0,
  starts_on date,
  ends_on date,
  stage text not null default 'agreeing' check (stage in (
    'agreeing', 'awaiting_payment', 'checking', 'in_review', 'in_progress', 'proof_checking',
    'proof_submitted', 'releasing', 'completed', 'refunding', 'refunded', 'cancelled')),
  buyer_agreed_at timestamptz,
  seller_agreed_at timestamptz,
  objection_deadline timestamptz,
  stage_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (buyer_id <> seller_id)
);
create index deals_buyer_idx on public.deals (buyer_id);
create index deals_seller_idx on public.deals (seller_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  provider text not null check (provider in ('sandbox', 'stripe')),
  provider_ref text not null unique,          -- the provider's checkout/session id
  provider_payment_ref text,                  -- the provider's payment id, once paid
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null,
  status text not null default 'pending' check (status in (
    'pending', 'held', 'releasing', 'paid_out', 'refunding', 'refunded',
    'failed', 'cancelled', 'duplicate', 'duplicate_refunded')),
  fee_cents bigint,
  payout_cents bigint,
  payout_ref text,
  refund_ref text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- At most one payment per deal can be the "real" one. Extra successful payments become 'duplicate' and are refunded.
create unique index payments_one_live_per_deal on public.payments (deal_id)
  where status in ('held', 'releasing', 'paid_out', 'refunding', 'refunded');
create index payments_deal_idx on public.payments (deal_id);

create table public.checks (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  kind text not null check (kind in ('deal', 'proof', 'dispute')),
  result text not null check (result in ('pass', 'needs_review')),
  reason text not null check (char_length(reason) between 1 and 4000),
  source text not null check (source in ('ai', 'user', 'system')),
  raised_by uuid references public.profiles (id),
  from_stage text,  -- for disputes: the deal stage when the problem was raised
  model text,
  status text not null default 'closed' check (status in ('open', 'closed')),
  human_decision text check (human_decision in ('approved', 'more_info', 'refunded')),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  check (status = 'closed' or result = 'needs_review')
);
-- One open case per deal at a time.
create unique index checks_one_open_case_per_deal on public.checks (deal_id) where status = 'open';
create index checks_deal_idx on public.checks (deal_id);

create table public.review_actions (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null references public.checks (id),
  staff_id uuid not null references public.profiles (id),
  action text not null check (action in ('approve', 'more_info', 'refund')),
  note text not null check (char_length(note) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table public.proof (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  uploader_id uuid not null references public.profiles (id),
  kind text not null check (kind in ('photo', 'video', 'link')),
  storage_path text,
  url text,
  note text not null default '' check (char_length(note) <= 1000),
  taken_on date,
  created_at timestamptz not null default now(),
  check (
    (kind in ('photo', 'video') and storage_path is not null and url is null) or
    (kind = 'link' and url ~ '^https?://' and char_length(url) <= 1000 and storage_path is null)
  )
);
create index proof_deal_idx on public.proof (deal_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  sender_id uuid default auth.uid() references public.profiles (id),
  kind text not null default 'user' check (kind in ('user', 'system', 'staff')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_deal_idx on public.messages (deal_id, created_at);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  reviewer_id uuid not null references public.profiles (id),
  reviewee_id uuid not null references public.profiles (id),
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  created_at timestamptz not null default now(),
  unique (deal_id, reviewer_id)
);
create index reviews_reviewee_idx on public.reviews (reviewee_id);

create table public.payout_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('stripe')),
  account_ref text not null,
  payouts_ready boolean not null default false,
  updated_at timestamptz not null default now()
);

-------------------------------------------------------------------------------
-- Helpers used by security rules
-------------------------------------------------------------------------------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_staff from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function private.is_deal_party(p_deal uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.deals d where d.id = p_deal and auth.uid() in (d.buyer_id, d.seller_id))
$$;

create or replace function private.can_see_deal(p_deal uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_deal_party(p_deal) or public.is_staff()
$$;

-- Folder names in storage are text; turn them into a uuid only if they look like one.
create or replace function private.try_uuid(p text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end
$$;

-------------------------------------------------------------------------------
-- Integrity triggers
-------------------------------------------------------------------------------

-- New sign-ups get a profile. Bad or taken usernames get a safe fallback instead of failing the sign-up.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text := lower(coalesce(v_meta ->> 'username', ''));
  v_type text := coalesce(v_meta ->> 'account_type', 'talent');
  v_name text := left(trim(coalesce(v_meta ->> 'display_name', '')), 80);
begin
  if v_username !~ '^[a-z0-9_]{3,24}$' or exists (select 1 from public.profiles where username = v_username) then
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;
  if v_type not in ('company', 'ad_space_owner', 'talent', 'media_team', 'sports_organisation') then
    v_type := 'talent';
  end if;
  if v_name = '' then v_name := v_username; end if;
  insert into public.profiles (id, username, display_name, account_type, city, adult_confirmed_at)
  values (
    new.id, v_username, v_name, v_type,
    left(trim(coalesce(v_meta ->> 'city', '')), 80),
    case when (v_meta ->> 'adult_confirmed') = 'true' then now() end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Profiles: people can only point at their own uploaded photos, and can't make themselves verified or staff.
create or replace function private.profiles_guard() returns trigger
language plpgsql set search_path = '' as $$
declare v_path text;
begin
  if current_user in ('authenticated', 'anon') then
    if new.is_verified is distinct from old.is_verified or new.is_staff is distinct from old.is_staff
       or new.id <> old.id or new.adult_confirmed_at is distinct from old.adult_confirmed_at then
      raise exception 'You can''t change that field';
    end if;
  end if;
  if new.avatar_path is not null and new.avatar_path not like new.id::text || '/%' then
    raise exception 'Photo must be one you uploaded';
  end if;
  foreach v_path in array new.work_photos loop
    if v_path not like new.id::text || '/%' then raise exception 'Photo must be one you uploaded'; end if;
  end loop;
  foreach v_path in array new.work_links loop
    if v_path !~ '^https?://' or char_length(v_path) > 500 then raise exception 'Links must start with http:// or https://'; end if;
  end loop;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function private.profiles_guard();

-- Listings: owners are adults, currency comes from settings, photos are the owner's own uploads.
create or replace function private.listings_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  if tg_op = 'INSERT' then
    new.currency := (private.config()).currency;
    if not new.is_sample then
      if new.owner_id is null or new.owner_id <> auth.uid() then
        raise exception 'Please sign in to post';
      end if;
      if (select adult_confirmed_at from public.profiles where id = new.owner_id) is null then
        raise exception 'You must confirm you are % or older to post', (private.config()).min_age;
      end if;
    end if;
  else
    if new.owner_id is distinct from old.owner_id or new.is_sample <> old.is_sample
       or new.currency <> old.currency or new.kind <> old.kind or new.id <> old.id then
      raise exception 'You can''t change that field';
    end if;
  end if;
  if not new.is_sample then
    foreach v_path in array new.photos loop
      if v_path not like new.owner_id::text || '/%' then raise exception 'Photo must be one you uploaded'; end if;
    end loop;
  end if;
  return new;
end $$;

create trigger listings_guard before insert or update on public.listings
  for each row execute function private.listings_guard();

-- Deals: only allowed stage moves, and money must really be in the state each stage needs.
create or replace function private.deals_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_needed text;
  v_ok boolean;
begin
  if new.buyer_id <> old.buyer_id or new.seller_id <> old.seller_id or new.listing_id <> old.listing_id
     or new.application_id <> old.application_id or new.currency <> old.currency then
    raise exception 'Deal parties can''t change';
  end if;

  if new.stage = old.stage then
    -- Price and terms are fixed once both sides have agreed.
    if old.stage <> 'agreeing' and (new.price_cents <> old.price_cents or new.terms <> old.terms) then
      raise exception 'Terms are locked once both sides agree';
    end if;
    return new;
  end if;

  v_ok := case old.stage
    when 'agreeing'         then new.stage in ('awaiting_payment', 'cancelled')
    when 'awaiting_payment' then new.stage in ('checking', 'cancelled')
    when 'checking'         then new.stage in ('in_progress', 'in_review')
    when 'in_review'        then new.stage in ('in_progress', 'proof_submitted', 'releasing', 'refunding')
    when 'in_progress'      then new.stage in ('proof_checking', 'in_review')
    when 'proof_checking'   then new.stage in ('proof_submitted', 'in_review')
    when 'proof_submitted'  then new.stage in ('releasing', 'in_review')
    when 'releasing'        then new.stage in ('completed')
    when 'refunding'        then new.stage in ('refunded')
    else false
  end;
  if not v_ok then
    raise exception 'A deal can''t go from % to %', old.stage, new.stage;
  end if;

  v_needed := case
    when new.stage in ('checking', 'in_review', 'in_progress', 'proof_checking', 'proof_submitted') then 'held'
    when new.stage = 'releasing' then 'releasing'
    when new.stage = 'completed' then 'paid_out'
    when new.stage = 'refunding' then 'refunding'
    when new.stage = 'refunded' then 'refunded'
  end;
  if v_needed is not null and not exists (
    select 1 from public.payments p where p.deal_id = new.id and p.status = v_needed
  ) then
    raise exception 'Payment must be % before a deal can be %', v_needed, new.stage;
  end if;

  if new.stage = 'cancelled' and exists (
    select 1 from public.payments p where p.deal_id = new.id and p.status in ('held', 'releasing', 'paid_out', 'refunding')
  ) then
    raise exception 'A paid deal can''t be cancelled; it needs a refund';
  end if;

  -- Work starts only after the deal check passed or a person approved the deal.
  if new.stage = 'in_progress' and not exists (
    select 1 from public.checks c where c.deal_id = new.id
      and c.kind = 'deal' and (c.result = 'pass' or c.human_decision = 'approved')
  ) then
    raise exception 'Work can''t start until the deal check passes';
  end if;

  new.stage_changed_at := now();
  return new;
end $$;

create trigger deals_guard before update on public.deals
  for each row execute function private.deals_guard();

-- Payments only move forward.
create or replace function private.payments_guard() returns trigger
language plpgsql set search_path = '' as $$
declare v_ok boolean;
begin
  if new.amount_cents <> old.amount_cents or new.deal_id <> old.deal_id or new.provider_ref <> old.provider_ref then
    raise exception 'Payment details can''t change';
  end if;
  if new.status <> old.status then
    v_ok := case old.status
      when 'pending'   then new.status in ('held', 'failed', 'cancelled', 'duplicate')
      when 'held'      then new.status in ('releasing', 'refunding')
      when 'releasing' then new.status in ('paid_out')
      when 'refunding' then new.status in ('refunded')
      when 'duplicate' then new.status in ('duplicate_refunded')
      when 'failed'    then new.status in ('held', 'duplicate')
      when 'cancelled' then new.status in ('held', 'duplicate')
      else false
    end;
    if not v_ok then
      raise exception 'A payment can''t go from % to %', old.status, new.status;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger payments_guard before update on public.payments
  for each row execute function private.payments_guard();

-- Messages can't be edited; this also keeps a clean record for the review desk.
create or replace function private.messages_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.kind <> 'user' or new.sender_id is distinct from auth.uid() then
      raise exception 'Not allowed';
    end if;
  end if;
  return new;
end $$;

create trigger messages_guard before insert on public.messages
  for each row execute function private.messages_guard();

-------------------------------------------------------------------------------
-- Small internal helpers
-------------------------------------------------------------------------------
create or replace function private.system_message(p_deal uuid, p_body text, p_kind text default 'system', p_sender uuid default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.messages (deal_id, sender_id, kind, body) values (p_deal, p_sender, p_kind, left(p_body, 4000));
$$;

create or replace function private.money(p_cents bigint, p_currency text) returns text
language sql immutable set search_path = '' as $$
  select p_currency || ' ' || to_char(p_cents / 100.0, 'FM999,999,999,990.00')
$$;

create or replace function private.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please sign in first' using errcode = '42501'; end if;
  return v_uid;
end $$;

create or replace function private.require_adult(p_uid uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select adult_confirmed_at from public.profiles where id = p_uid) is null then
    raise exception 'You must confirm you are % or older first (Profile → Edit)', (private.config()).min_age;
  end if;
end $$;

-------------------------------------------------------------------------------
-- Public functions called by signed-in people (identity comes from their sign-in)
-------------------------------------------------------------------------------
create or replace function public.get_public_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'fee_bps', c.fee_bps, 'objection_hours', c.objection_hours, 'currency', c.currency,
    'launch_city', c.launch_city, 'min_age', c.min_age)
  from private.app_config c where c.id
$$;

create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(p_username) ~ '^[a-z0-9_]{3,24}$'
     and not exists (select 1 from public.profiles where username = lower(p_username))
$$;

create or replace function public.confirm_adult() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  update public.profiles set adult_confirmed_at = coalesce(adult_confirmed_at, now()) where id = v_uid;
end $$;

create or replace function public.apply_to_listing(p_listing uuid, p_message text, p_price_cents bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_listing public.listings;
  v_app public.applications;
begin
  perform private.require_adult(v_uid);
  select * into v_listing from public.listings where id = p_listing;
  if not found then raise exception 'Listing not found'; end if;
  if v_listing.is_sample then raise exception 'This is a sample listing. Samples show how the app works and can''t be applied to.'; end if;
  if v_listing.status <> 'open' then raise exception 'This listing is closed'; end if;
  if v_listing.owner_id = v_uid then raise exception 'You can''t apply to your own listing'; end if;
  if p_price_cents is null or p_price_cents <= 0 then raise exception 'Please propose a price'; end if;

  select * into v_app from public.applications where listing_id = p_listing and applicant_id = v_uid for update;
  if found then
    if v_app.status = 'withdrawn' then
      update public.applications set message = p_message, proposed_price_cents = p_price_cents,
        status = 'pending', created_at = now(), decided_at = null
      where id = v_app.id;
      return v_app.id;
    elsif v_app.status = 'declined' then
      raise exception 'The poster already declined your application';
    else
      raise exception 'You have already applied';
    end if;
  end if;

  insert into public.applications (listing_id, applicant_id, message, proposed_price_cents)
  values (p_listing, v_uid, p_message, p_price_cents)
  returning id into v_app.id;
  return v_app.id;
end $$;

create or replace function public.withdraw_application(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  update public.applications set status = 'withdrawn', decided_at = now()
  where id = p_application and applicant_id = v_uid and status = 'pending';
  if not found then raise exception 'Only a pending application of yours can be withdrawn'; end if;
end $$;

create or replace function public.decline_application(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  update public.applications a set status = 'declined', decided_at = now()
  from public.listings l
  where a.id = p_application and a.listing_id = l.id and l.owner_id = v_uid and a.status = 'pending';
  if not found then raise exception 'Only the poster can decline a pending application'; end if;
end $$;

-- The poster accepts one applicant. The buyer is whoever pays: the poster of a need, or the applicant to an offer.
create or replace function public.accept_application(p_application uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_app public.applications;
  v_listing public.listings;
  v_buyer uuid;
  v_seller uuid;
  v_deal uuid;
  v_cfg private.app_config := private.config();
begin
  select * into v_app from public.applications where id = p_application for update;
  if not found then raise exception 'Application not found'; end if;
  select * into v_listing from public.listings where id = v_app.listing_id;
  if v_listing.owner_id is distinct from v_uid then raise exception 'Only the poster can accept an applicant'; end if;
  if v_app.status <> 'pending' then raise exception 'This application is no longer pending'; end if;
  if v_listing.status <> 'open' then raise exception 'This listing is closed'; end if;

  if v_listing.kind = 'need' then
    v_buyer := v_listing.owner_id; v_seller := v_app.applicant_id;
  else
    v_seller := v_listing.owner_id; v_buyer := v_app.applicant_id;
  end if;

  insert into public.deals (listing_id, application_id, buyer_id, seller_id, title, terms, price_cents,
                            currency, fee_bps, starts_on, ends_on)
  values (
    v_listing.id, v_app.id, v_buyer, v_seller, v_listing.title,
    left(
      v_listing.description || E'\n\nFrom the application: ' || v_app.message ||
      case when v_listing.starts_on is not null or v_listing.ends_on is not null then
        E'\n\nDates: ' || coalesce(v_listing.starts_on::text, 'open') || ' to ' || coalesce(v_listing.ends_on::text, 'open')
      else '' end, 5000),
    v_app.proposed_price_cents, v_listing.currency, v_cfg.fee_bps, v_listing.starts_on, v_listing.ends_on
  )
  returning id into v_deal;

  update public.applications set status = 'accepted', decided_at = now() where id = v_app.id;

  perform private.system_message(v_deal,
    'The poster accepted this application. Nobody is committed yet: read the terms, change them if needed, and both press "Agree to these terms". The buyer then pays in full before any work starts.');
  return v_deal;
end $$;

create or replace function public.update_deal_terms(p_deal uuid, p_terms text, p_price_cents bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if v_deal.stage <> 'agreeing' then raise exception 'Terms can only change before both sides agree'; end if;
  if p_price_cents is null or p_price_cents <= 0 then raise exception 'Please enter a price'; end if;
  if coalesce(trim(p_terms), '') = '' then raise exception 'Please write the terms'; end if;
  if p_terms = v_deal.terms and p_price_cents = v_deal.price_cents then return; end if;

  update public.deals set terms = p_terms, price_cents = p_price_cents, terms_version = terms_version + 1,
    buyer_agreed_at = null, seller_agreed_at = null
  where id = p_deal;
  perform private.system_message(p_deal,
    'The terms changed (price ' || private.money(p_price_cents, v_deal.currency) || '). Both sides need to agree again.');
end $$;

create or replace function public.agree_deal_terms(p_deal uuid, p_terms_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if v_deal.stage <> 'agreeing' then raise exception 'These terms are no longer open for agreement'; end if;
  if v_deal.terms_version <> p_terms_version then
    raise exception 'The terms changed while you were reading. Please read them again.';
  end if;

  if v_uid = v_deal.buyer_id then
    update public.deals set buyer_agreed_at = now() where id = p_deal returning * into v_deal;
  else
    update public.deals set seller_agreed_at = now() where id = p_deal returning * into v_deal;
  end if;

  if v_deal.buyer_agreed_at is not null and v_deal.seller_agreed_at is not null then
    update public.deals set stage = 'awaiting_payment',
      fee_cents = round(v_deal.price_cents * v_deal.fee_bps / 10000.0)::bigint
    where id = p_deal;
    perform private.system_message(p_deal,
      'Both sides agreed. The buyer now pays ' || private.money(v_deal.price_cents, v_deal.currency) ||
      ' in full. The money is held until the work is proven. No work starts before the payment is confirmed.');
    return 'awaiting_payment';
  end if;
  return 'agreeing';
end $$;

create or replace function public.cancel_deal(p_deal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if v_deal.stage not in ('agreeing', 'awaiting_payment') then
    raise exception 'After payment, a deal can''t be cancelled here. Raise a problem and a person will decide.';
  end if;
  update public.payments set status = 'cancelled', note = 'Deal cancelled' where deal_id = p_deal and status = 'pending';
  update public.deals set stage = 'cancelled' where id = p_deal;
  perform private.system_message(p_deal, 'The deal was cancelled before payment. Nobody was charged.');
end $$;

create or replace function private.insert_proof_items(p_deal uuid, p_uid uuid, p_items jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb;
  v_kind text;
  v_count integer := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'No proof given'; end if;
  if jsonb_array_length(p_items) > 12 then raise exception 'Send at most 12 items at a time'; end if;
  if (select count(*) from public.proof where deal_id = p_deal) + jsonb_array_length(p_items) > 40 then
    raise exception 'A deal can hold at most 40 proof items';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_kind := v_item ->> 'kind';
    if v_kind in ('photo', 'video') then
      if (v_item ->> 'path') is null or (v_item ->> 'path') not like p_deal::text || '/%' then
        raise exception 'Upload the file to this deal first';
      end if;
      insert into public.proof (deal_id, uploader_id, kind, storage_path, note, taken_on)
      values (p_deal, p_uid, v_kind, v_item ->> 'path', left(coalesce(v_item ->> 'note', ''), 1000),
              nullif(v_item ->> 'taken_on', '')::date);
    elsif v_kind = 'link' then
      insert into public.proof (deal_id, uploader_id, kind, url, note, taken_on)
      values (p_deal, p_uid, 'link', v_item ->> 'url', left(coalesce(v_item ->> 'note', ''), 1000),
              nullif(v_item ->> 'taken_on', '')::date);
    else
      raise exception 'Unknown proof type';
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- While a case is open, the seller can add more proof for the reviewer without changing the stage.
create or replace function public.add_proof(p_deal uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
  v_count integer;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if v_uid <> v_deal.seller_id then raise exception 'Only the seller uploads proof'; end if;
  if v_deal.stage <> 'in_review' then raise exception 'Use "Send proof" while the work is in progress'; end if;
  v_count := private.insert_proof_items(p_deal, v_uid, p_items);
  if v_count > 0 then
    perform private.system_message(p_deal, 'The seller added ' || v_count || ' proof item(s) for the reviewer.', 'user', v_uid);
  end if;
end $$;

create or replace function public.submit_proof(p_deal uuid, p_items jsonb, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if v_uid <> v_deal.seller_id then raise exception 'Only the seller uploads proof'; end if;
  if v_deal.stage <> 'in_progress' then raise exception 'Proof can be sent while the work is in progress'; end if;
  perform private.insert_proof_items(p_deal, v_uid, coalesce(p_items, '[]'::jsonb));
  if not exists (select 1 from public.proof where deal_id = p_deal) then
    raise exception 'Add at least one photo, video or link';
  end if;
  update public.deals set stage = 'proof_checking' where id = p_deal;
  perform private.system_message(p_deal,
    'The seller sent proof' || case when coalesce(trim(p_note), '') <> '' then ': ' || left(p_note, 1000) else '.' end ||
    ' The AI is comparing it with the agreed terms.', 'user', v_uid);
end $$;

create or replace function public.raise_problem(p_deal uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Please say what the problem is'; end if;
  if v_deal.stage = 'in_review' then
    perform private.system_message(p_deal, 'Problem raised (added to the open case): ' || left(p_reason, 2000), 'user', v_uid);
    return;
  end if;
  if v_deal.stage not in ('in_progress', 'proof_checking', 'proof_submitted') then
    raise exception 'A problem can be raised after payment and before the seller is paid';
  end if;
  if v_deal.stage = 'proof_submitted' and now() > v_deal.objection_deadline then
    raise exception 'The time to raise a problem has ended';
  end if;

  insert into public.checks (deal_id, kind, result, reason, source, raised_by, status, from_stage)
  values (p_deal, 'dispute', 'needs_review', left(p_reason, 4000), 'user', v_uid, 'open', v_deal.stage);
  update public.deals set stage = 'in_review' where id = p_deal;
  perform private.system_message(p_deal,
    'A problem was raised: ' || left(p_reason, 2000) || E'\nThe money stays held and a person will decide.', 'user', v_uid);
end $$;

create or replace function public.leave_review(p_deal uuid, p_rating integer, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_deal public.deals;
begin
  select * into v_deal from public.deals where id = p_deal;
  if not found or v_uid not in (v_deal.buyer_id, v_deal.seller_id) then raise exception 'Deal not found'; end if;
  if v_deal.stage <> 'completed' then raise exception 'Reviews open once the deal is completed'; end if;
  if exists (select 1 from public.reviews where deal_id = p_deal and reviewer_id = v_uid) then
    raise exception 'You already reviewed this deal';
  end if;
  insert into public.reviews (deal_id, reviewer_id, reviewee_id, rating, comment)
  values (p_deal, v_uid, case when v_uid = v_deal.buyer_id then v_deal.seller_id else v_deal.buyer_id end,
          p_rating, left(coalesce(p_comment, ''), 2000));
end $$;

-------------------------------------------------------------------------------
-- System functions: only the server can call these (it must send APP_SYSTEM_SECRET).
-- Everything that touches money or AI results goes through here.
-------------------------------------------------------------------------------
create or replace function public.system_create_payment(p_secret text, p_deal uuid, p_buyer uuid, p_provider text, p_provider_ref text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_deal public.deals;
  v_id uuid;
begin
  perform private.require_secret(p_secret);
  select * into v_deal from public.deals where id = p_deal for update;
  if not found or v_deal.buyer_id <> p_buyer then raise exception 'Only the buyer pays'; end if;
  if v_deal.stage <> 'awaiting_payment' then raise exception 'This deal isn''t waiting for payment'; end if;
  insert into public.payments (deal_id, provider, provider_ref, amount_cents, currency)
  values (p_deal, p_provider, p_provider_ref, v_deal.price_cents, v_deal.currency)
  returning id into v_id;
  return jsonb_build_object('payment_id', v_id, 'amount_cents', v_deal.price_cents, 'currency', v_deal.currency);
end $$;

-- Called only after the payment provider itself confirmed the money (webhook or provider API, checked on the server).
create or replace function public.system_confirm_payment(p_secret text, p_provider_ref text, p_provider_payment_ref text,
                                                         p_amount_cents bigint, p_currency text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_deal public.deals;
begin
  perform private.require_secret(p_secret);
  select * into v_pay from public.payments where provider_ref = p_provider_ref for update;
  if not found then raise exception 'Unknown payment'; end if;
  if v_pay.status not in ('pending', 'failed', 'cancelled') then
    return jsonb_build_object('outcome', 'already', 'deal_id', v_pay.deal_id, 'payment_id', v_pay.id);
  end if;

  select * into v_deal from public.deals where id = v_pay.deal_id for update;

  if p_amount_cents <> v_pay.amount_cents or upper(p_currency) <> upper(v_pay.currency) then
    update public.payments set status = 'duplicate', provider_payment_ref = p_provider_payment_ref,
      note = 'Paid amount did not match the deal; refunding' where id = v_pay.id;
    return jsonb_build_object('outcome', 'refund_needed', 'deal_id', v_pay.deal_id, 'payment_id', v_pay.id);
  end if;

  if v_deal.stage = 'awaiting_payment' and not exists (
    select 1 from public.payments p where p.deal_id = v_deal.id
      and p.status in ('held', 'releasing', 'paid_out', 'refunding', 'refunded')
  ) then
    update public.payments set status = 'held', provider_payment_ref = p_provider_payment_ref,
      fee_cents = v_deal.fee_cents, payout_cents = v_deal.price_cents - v_deal.fee_cents
    where id = v_pay.id;
    update public.deals set stage = 'checking' where id = v_deal.id;
    perform private.system_message(v_deal.id,
      'Payment secured: ' || private.money(v_pay.amount_cents, v_pay.currency) ||
      ' is held by the payment provider. The AI is now checking the accounts and the deal before work starts.');
    return jsonb_build_object('outcome', 'held', 'deal_id', v_deal.id, 'payment_id', v_pay.id);
  end if;

  -- Paid twice, paid after cancelling, or paid an old checkout: give the money back.
  update public.payments set status = 'duplicate', provider_payment_ref = p_provider_payment_ref,
    note = 'Extra payment; refunding' where id = v_pay.id;
  perform private.system_message(v_deal.id, 'An extra payment came in for this deal. It will be refunded in full.');
  return jsonb_build_object('outcome', 'refund_needed', 'deal_id', v_deal.id, 'payment_id', v_pay.id);
end $$;

create or replace function public.system_fail_payment(p_secret text, p_provider_ref text, p_status text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_pay public.payments;
begin
  perform private.require_secret(p_secret);
  if p_status not in ('failed', 'cancelled') then raise exception 'Bad status'; end if;
  update public.payments set status = p_status, note = left(p_note, 500)
  where provider_ref = p_provider_ref and status = 'pending'
  returning * into v_pay;
  if not found then
    return jsonb_build_object('outcome', 'ignored');
  end if;
  perform private.system_message(v_pay.deal_id,
    case when p_status = 'failed' then 'The payment did not go through' else 'The payment was cancelled' end ||
    '. Nothing was charged. The buyer can try again.');
  return jsonb_build_object('outcome', p_status, 'deal_id', v_pay.deal_id);
end $$;

-- What the AI sees. Everything users wrote is returned as data for the server to quote, never as instructions.
create or replace function public.system_deal_context(p_secret text, p_deal uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_deal public.deals;
  v_listing public.listings;
  v_app public.applications;
begin
  perform private.require_secret(p_secret);
  select * into v_deal from public.deals where id = p_deal;
  if not found then raise exception 'Deal not found'; end if;
  select * into v_listing from public.listings where id = v_deal.listing_id;
  select * into v_app from public.applications where id = v_deal.application_id;
  return jsonb_build_object(
    'deal', jsonb_build_object('id', v_deal.id, 'stage', v_deal.stage, 'title', v_deal.title, 'terms', v_deal.terms,
      'price', private.money(v_deal.price_cents, v_deal.currency), 'price_cents', v_deal.price_cents,
      'starts_on', v_deal.starts_on, 'ends_on', v_deal.ends_on),
    'listing', jsonb_build_object('kind', v_listing.kind, 'category', v_listing.category,
      'subcategory', v_listing.subcategory, 'title', v_listing.title, 'description', v_listing.description,
      'city', v_listing.city, 'listed_price', private.money(v_listing.price_cents, v_listing.currency),
      'listed_price_cents', v_listing.price_cents, 'posted_by', case when v_listing.owner_id = v_deal.buyer_id then 'buyer' else 'seller' end),
    'application', jsonb_build_object('message', v_app.message,
      'proposed_price', private.money(v_app.proposed_price_cents, v_deal.currency)),
    'buyer', private.party_summary(v_deal.buyer_id),
    'seller', private.party_summary(v_deal.seller_id),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('from', case when m.sender_id = v_deal.buyer_id then 'buyer'
                                                      when m.sender_id = v_deal.seller_id then 'seller'
                                                      else m.kind end,
                                          'text', m.body, 'at', m.created_at) order by m.created_at)
      from (select * from public.messages where deal_id = p_deal order by created_at desc limit 40) m
    ), '[]'::jsonb),
    'proof', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'storage_path', p.storage_path, 'url', p.url,
                                          'note', p.note, 'taken_on', p.taken_on, 'uploaded_at', p.created_at)
                       order by p.created_at)
      from public.proof p where p.deal_id = p_deal
    ), '[]'::jsonb)
  );
end $$;

create or replace function private.party_summary(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'display_name', p.display_name, 'username', p.username, 'account_type', p.account_type, 'city', p.city,
    'bio', p.bio, 'audience', p.audience, 'has_photo', p.avatar_path is not null,
    'work_photos', cardinality(p.work_photos), 'work_links', p.work_links, 'verified', p.is_verified,
    'account_age_days', extract(day from now() - p.created_at)::int,
    'completed_deals', (select count(*) from public.deals d where d.stage = 'completed' and p.id in (d.buyer_id, d.seller_id)),
    'refunded_deals', (select count(*) from public.deals d where d.stage = 'refunded' and p.id in (d.buyer_id, d.seller_id)),
    'reviews', (select count(*) from public.reviews r where r.reviewee_id = p.id),
    'average_rating', (select round(avg(r.rating), 1) from public.reviews r where r.reviewee_id = p.id),
    'listings_posted', (select count(*) from public.listings l where l.owner_id = p.id))
  from public.profiles p where p.id = p_user
$$;

-- Saves an AI (or system) check. A pass moves the deal on; anything else opens a case for a person.
create or replace function public.system_record_check(p_secret text, p_deal uuid, p_kind text, p_result text,
                                                      p_reason text, p_model text, p_source text default 'ai')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_deal public.deals;
  v_cfg private.app_config := private.config();
  v_reason text := left(coalesce(nullif(trim(p_reason), ''), 'No reason given'), 4000);
begin
  perform private.require_secret(p_secret);
  if p_kind not in ('deal', 'proof') or p_result not in ('pass', 'needs_review') or p_source not in ('ai', 'system') then
    raise exception 'Bad check';
  end if;
  select * into v_deal from public.deals where id = p_deal for update;
  if not found then raise exception 'Deal not found'; end if;
  if (p_kind = 'deal' and v_deal.stage <> 'checking') or (p_kind = 'proof' and v_deal.stage <> 'proof_checking') then
    return jsonb_build_object('applied', false, 'stage', v_deal.stage);
  end if;

  if p_result = 'pass' then
    insert into public.checks (deal_id, kind, result, reason, source, model, status)
    values (p_deal, p_kind, 'pass', v_reason, p_source, p_model, 'closed');
    if p_kind = 'deal' then
      update public.deals set stage = 'in_progress' where id = p_deal;
      perform private.system_message(p_deal, 'The AI check passed: ' || v_reason || E'\nWork can start now. The seller uploads proof when it is done.');
    else
      update public.deals set stage = 'proof_submitted',
        objection_deadline = now() + make_interval(hours => v_cfg.objection_hours)
      where id = p_deal;
      perform private.system_message(p_deal, 'The AI says the proof matches the terms: ' || v_reason ||
        E'\nThe buyer has ' || v_cfg.objection_hours || ' hours to raise a problem. If nobody objects, the seller is paid.');
    end if;
  else
    insert into public.checks (deal_id, kind, result, reason, source, model, status)
    values (p_deal, p_kind, 'needs_review', v_reason, p_source, p_model, 'open');
    update public.deals set stage = 'in_review' where id = p_deal;
    perform private.system_message(p_deal, 'The ' || case when p_kind = 'deal' then 'deal' else 'proof' end ||
      ' check needs a person to look: ' || v_reason || E'\nThe money stays held until a person decides.');
  end if;
  return jsonb_build_object('applied', true);
end $$;

-- Starts a payout: the buyer approved the work, or the time to object ran out.
create or replace function public.system_begin_release(p_secret text, p_deal uuid, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_deal public.deals;
  v_pay public.payments;
begin
  perform private.require_secret(p_secret);
  select * into v_deal from public.deals where id = p_deal for update;
  if not found then raise exception 'Deal not found'; end if;
  if v_deal.stage <> 'proof_submitted' then raise exception 'The deal isn''t ready for payout'; end if;
  if p_actor is null then
    if now() < v_deal.objection_deadline then raise exception 'The time to raise a problem hasn''t ended'; end if;
  elsif p_actor <> v_deal.buyer_id then
    raise exception 'Only the buyer can approve the work early';
  end if;

  update public.payments set status = 'releasing' where deal_id = p_deal and status = 'held' returning * into v_pay;
  if not found then raise exception 'No held payment for this deal'; end if;
  update public.deals set stage = 'releasing' where id = p_deal;
  perform private.system_message(p_deal,
    case when p_actor is null then 'Nobody raised a problem in time.' else 'The buyer approved the work.' end ||
    ' Paying the seller ' || private.money(v_pay.payout_cents, v_pay.currency) || ' (price minus the ' ||
    private.money(v_pay.fee_cents, v_pay.currency) || ' fee).');
  return jsonb_build_object('payment_id', v_pay.id);
end $$;

create or replace function public.system_finish_release(p_secret text, p_payment uuid, p_payout_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_pay public.payments;
begin
  perform private.require_secret(p_secret);
  update public.payments set status = 'paid_out', payout_ref = p_payout_ref, note = null
  where id = p_payment and status = 'releasing' returning * into v_pay;
  if not found then return; end if;
  update public.deals set stage = 'completed', completed_at = now() where id = v_pay.deal_id;
  perform private.system_message(v_pay.deal_id, 'The seller has been paid. The deal is complete. You can now leave each other a review.');
end $$;

create or replace function public.system_finish_refund(p_secret text, p_payment uuid, p_refund_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_pay public.payments;
begin
  perform private.require_secret(p_secret);
  select * into v_pay from public.payments where id = p_payment for update;
  if not found then return; end if;
  if v_pay.status = 'refunding' then
    update public.payments set status = 'refunded', refund_ref = p_refund_ref, note = null where id = p_payment;
    update public.deals set stage = 'refunded' where id = v_pay.deal_id;
    perform private.system_message(v_pay.deal_id, 'The buyer has been refunded in full.');
  elsif v_pay.status = 'duplicate' then
    update public.payments set status = 'duplicate_refunded', refund_ref = p_refund_ref where id = p_payment;
  end if;
end $$;

create or replace function public.system_note_payment(p_secret text, p_payment uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_secret(p_secret);
  update public.payments set note = left(p_note, 500) where id = p_payment;
end $$;

-- A staff member decides an open case. Records who decided and why.
create or replace function public.system_staff_decide(p_secret text, p_staff uuid, p_check uuid, p_action text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_check public.checks;
  v_deal public.deals;
  v_pay public.payments;
begin
  perform private.require_secret(p_secret);
  if not coalesce((select is_staff from public.profiles where id = p_staff), false) then
    raise exception 'Only staff can decide cases' using errcode = '42501';
  end if;
  if p_action not in ('approve', 'more_info', 'refund') then raise exception 'Unknown action'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Please write why'; end if;

  select * into v_check from public.checks where id = p_check for update;
  if not found or v_check.status <> 'open' then raise exception 'This case is already closed'; end if;
  select * into v_deal from public.deals where id = v_check.deal_id for update;
  if v_deal.stage <> 'in_review' then raise exception 'This deal is not waiting for review'; end if;

  insert into public.review_actions (check_id, staff_id, action, note) values (p_check, p_staff, p_action, left(p_note, 2000));

  if p_action = 'more_info' then
    perform private.system_message(v_deal.id, 'A reviewer asked for more information: ' || left(p_note, 2000), 'staff', p_staff);
    if v_check.kind = 'proof' then
      update public.checks set status = 'closed', human_decision = 'more_info', decided_by = p_staff,
        decided_at = now(), decision_note = left(p_note, 2000) where id = p_check;
      update public.deals set stage = 'in_progress' where id = v_deal.id;
      perform private.system_message(v_deal.id, 'The deal is back in progress. The seller can add proof and send it again.');
    else
      perform private.system_message(v_deal.id, 'The case stays open. Reply in the messages; the seller can also add proof.');
    end if;
    return jsonb_build_object('next', 'none');
  end if;

  if p_action = 'approve' then
    update public.checks set status = 'closed', human_decision = 'approved', decided_by = p_staff,
      decided_at = now(), decision_note = left(p_note, 2000) where id = p_check;
    if v_check.kind = 'deal' then
      update public.deals set stage = 'in_progress' where id = v_deal.id;
      perform private.system_message(v_deal.id, 'A reviewer approved the deal: ' || left(p_note, 2000) || E'\nWork can start now.', 'staff', p_staff);
      return jsonb_build_object('next', 'none');
    end if;
    if v_check.kind = 'proof' then
      update public.deals set stage = 'proof_submitted',
        objection_deadline = now() + make_interval(hours => (private.config()).objection_hours)
      where id = v_deal.id;
      perform private.system_message(v_deal.id, 'A reviewer accepted the proof: ' || left(p_note, 2000) ||
        E'\nThe buyer has ' || (private.config()).objection_hours || ' hours to raise a problem. If nobody objects, the seller is paid.', 'staff', p_staff);
      return jsonb_build_object('next', 'none');
    end if;
    if v_check.from_stage is distinct from 'proof_submitted' then
      update public.deals set stage = 'in_progress' where id = v_deal.id;
      perform private.system_message(v_deal.id, 'A reviewer looked at the problem and the deal continues: ' || left(p_note, 2000), 'staff', p_staff);
      return jsonb_build_object('next', 'none');
    end if;
    update public.payments set status = 'releasing' where deal_id = v_deal.id and status = 'held' returning * into v_pay;
    if not found then raise exception 'No held payment for this deal'; end if;
    update public.deals set stage = 'releasing' where id = v_deal.id;
    perform private.system_message(v_deal.id, 'A reviewer approved the work: ' || left(p_note, 2000) ||
      E'\nPaying the seller ' || private.money(v_pay.payout_cents, v_pay.currency) || '.', 'staff', p_staff);
    return jsonb_build_object('next', 'release', 'payment_id', v_pay.id);
  end if;

  -- refund
  update public.checks set status = 'closed', human_decision = 'refunded', decided_by = p_staff,
    decided_at = now(), decision_note = left(p_note, 2000) where id = p_check;
  update public.payments set status = 'refunding' where deal_id = v_deal.id and status = 'held' returning * into v_pay;
  if not found then raise exception 'No held payment for this deal'; end if;
  update public.deals set stage = 'refunding' where id = v_deal.id;
  perform private.system_message(v_deal.id, 'A reviewer decided to refund the buyer: ' || left(p_note, 2000), 'staff', p_staff);
  return jsonb_build_object('next', 'refund', 'payment_id', v_pay.id);
end $$;

create or replace function public.system_set_verified(p_secret text, p_staff uuid, p_user uuid, p_verified boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_secret(p_secret);
  if not coalesce((select is_staff from public.profiles where id = p_staff), false) then
    raise exception 'Only staff can verify accounts' using errcode = '42501';
  end if;
  update public.profiles set is_verified = p_verified where id = p_user;
end $$;

create or replace function public.system_set_payout_account(p_secret text, p_user uuid, p_provider text, p_account_ref text, p_ready boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_secret(p_secret);
  insert into public.payout_accounts (user_id, provider, account_ref, payouts_ready, updated_at)
  values (p_user, p_provider, p_account_ref, p_ready, now())
  on conflict (user_id) do update set provider = excluded.provider, account_ref = excluded.account_ref,
    payouts_ready = excluded.payouts_ready, updated_at = now();
end $$;

create or replace function public.system_payment(p_secret text, p_payment uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.require_secret(p_secret);
  select to_jsonb(p) || jsonb_build_object(
      'seller_id', d.seller_id, 'buyer_id', d.buyer_id,
      'seller_account_ref', pa.account_ref, 'seller_payouts_ready', coalesce(pa.payouts_ready, false))
    into v
  from public.payments p
  join public.deals d on d.id = p.deal_id
  left join public.payout_accounts pa on pa.user_id = d.seller_id
  where p.id = p_payment;
  return v;
end $$;

-- Work the server's sweep picks up: expired objection windows, unfinished payouts/refunds, stuck checks.
create or replace function public.system_due_work(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_secret(p_secret);
  return jsonb_build_object(
    'release_due', coalesce((select jsonb_agg(id) from public.deals where stage = 'proof_submitted' and objection_deadline <= now()), '[]'),
    'releasing', coalesce((select jsonb_agg(id) from public.payments where status = 'releasing'), '[]'),
    'refunding', coalesce((select jsonb_agg(id) from public.payments where status in ('refunding', 'duplicate')), '[]'),
    'deal_checks', coalesce((select jsonb_agg(id) from public.deals where stage = 'checking' and stage_changed_at < now() - interval '3 minutes'), '[]'),
    'proof_checks', coalesce((select jsonb_agg(id) from public.deals where stage = 'proof_checking' and stage_changed_at < now() - interval '3 minutes'), '[]')
  );
end $$;

-------------------------------------------------------------------------------
-- Row level security: on for every table. Reads are limited to the people involved; writes go through
-- the functions above except for the few simple things people may change themselves.
-------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.applications enable row level security;
alter table public.deals enable row level security;
alter table public.payments enable row level security;
alter table public.checks enable row level security;
alter table public.review_actions enable row level security;
alter table public.proof enable row level security;
alter table public.messages enable row level security;
alter table public.reviews enable row level security;
alter table public.payout_accounts enable row level security;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant select on public.profiles, public.listings, public.reviews to anon, authenticated;
grant select on public.applications, public.deals, public.payments, public.checks, public.proof,
  public.messages, public.review_actions, public.payout_accounts to authenticated;

grant update (username, display_name, account_type, city, bio, audience, avatar_path, work_photos, work_links)
  on public.profiles to authenticated;
grant insert (kind, category, subcategory, title, description, city, price_cents, starts_on, ends_on, photos)
  on public.listings to authenticated;
grant update (subcategory, title, description, city, price_cents, starts_on, ends_on, photos, status)
  on public.listings to authenticated;
grant insert (deal_id, body) on public.messages to authenticated;

create policy "Profiles are public" on public.profiles for select using (true);
create policy "People edit their own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Listings are public" on public.listings for select using (true);
create policy "People post their own listings" on public.listings for insert to authenticated
  with check (owner_id = auth.uid() and is_sample = false);
create policy "Owners edit their listings" on public.listings for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "Applicants and posters see applications" on public.applications for select to authenticated
  using (applicant_id = auth.uid()
         or exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = auth.uid())
         or public.is_staff());

create policy "Deal parties see deals" on public.deals for select to authenticated
  using (auth.uid() in (buyer_id, seller_id) or public.is_staff());
create policy "Deal parties see payments" on public.payments for select to authenticated
  using (private.can_see_deal(deal_id));
create policy "Deal parties see checks" on public.checks for select to authenticated
  using (private.can_see_deal(deal_id));
create policy "Deal parties see proof" on public.proof for select to authenticated
  using (private.can_see_deal(deal_id));
create policy "Deal parties see messages" on public.messages for select to authenticated
  using (private.can_see_deal(deal_id));
create policy "Deal parties send messages" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and kind = 'user' and private.is_deal_party(deal_id));
create policy "Staff see review actions" on public.review_actions for select to authenticated
  using (public.is_staff());
create policy "Reviews are public" on public.reviews for select using (true);
create policy "People see their payout account" on public.payout_accounts for select to authenticated
  using (user_id = auth.uid());

-- Functions: private helpers can't be called from outside; public ones are callable, and check identity or the secret.
revoke all on all functions in schema private from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;
grant execute on function public.get_public_config(), public.username_available(text) to anon, authenticated;
grant execute on function
  public.is_staff(), public.confirm_adult(), public.apply_to_listing(uuid, text, bigint),
  public.withdraw_application(uuid), public.decline_application(uuid), public.accept_application(uuid),
  public.update_deal_terms(uuid, text, bigint), public.agree_deal_terms(uuid, integer), public.cancel_deal(uuid),
  public.submit_proof(uuid, jsonb, text), public.add_proof(uuid, jsonb), public.raise_problem(uuid, text),
  public.leave_review(uuid, integer, text)
  to authenticated;
-- System functions are reached with the anon key plus the secret, so the server needs no service-role key.
grant execute on function
  public.system_create_payment(text, uuid, uuid, text, text),
  public.system_confirm_payment(text, text, text, bigint, text),
  public.system_fail_payment(text, text, text, text),
  public.system_deal_context(text, uuid),
  public.system_record_check(text, uuid, text, text, text, text, text),
  public.system_begin_release(text, uuid, uuid),
  public.system_finish_release(text, uuid, text),
  public.system_finish_refund(text, uuid, text),
  public.system_note_payment(text, uuid, text),
  public.system_staff_decide(text, uuid, uuid, text, text),
  public.system_set_verified(text, uuid, uuid, boolean),
  public.system_set_payout_account(text, uuid, text, text, boolean),
  public.system_payment(text, uuid),
  public.system_due_work(text)
  to anon, authenticated;

-------------------------------------------------------------------------------
-- Storage: public photos (listings, profiles) and private proof files.
-------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('media', 'media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('proof', 'proof', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif',
                                           'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

create or replace function private.can_upload_proof(p_folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.deals d
                 where d.id = private.try_uuid(p_folder) and d.seller_id = auth.uid() and d.stage in ('in_progress', 'in_review'))
$$;

create or replace function private.can_read_proof(p_folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_see_deal(private.try_uuid(p_folder))
$$;

grant usage on schema private to authenticated;
grant execute on function private.can_upload_proof(text), private.can_read_proof(text),
  private.can_see_deal(uuid), private.is_deal_party(uuid), private.try_uuid(text) to authenticated;

create policy "Upload own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Replace own media" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Sellers upload proof" on storage.objects for insert to authenticated
  with check (bucket_id = 'proof' and private.can_upload_proof((storage.foldername(name))[1]));
create policy "Deal parties read proof" on storage.objects for select to authenticated
  using (bucket_id = 'proof' and private.can_read_proof((storage.foldername(name))[1]));
