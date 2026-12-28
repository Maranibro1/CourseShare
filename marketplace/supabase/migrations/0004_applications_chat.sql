-- 0004: application files, chat from the first application, live updates, booking references.

-------------------------------------------------------------------------------
-- Reference numbers people can quote: AP-XXXXXXXX for applications, BK-XXXXXXXX for bookings (deals).
-------------------------------------------------------------------------------
create or replace function private.new_ref(p_prefix text) returns text
language sql volatile set search_path = '' as $$
  select p_prefix || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))
$$;

alter table public.applications
  add column if not exists ref text not null default private.new_ref('AP'),
  add column if not exists proposed_start date,
  add column if not exists proposed_end date,
  add column if not exists deliverables text not null default '' check (char_length(deliverables) <= 3000),
  add column if not exists attachments text[] not null default '{}' check (cardinality(attachments) <= 6);
alter table public.applications add constraint applications_ref_key unique (ref);
alter table public.applications add constraint applications_dates_check
  check (proposed_start is null or proposed_end is null or proposed_end >= proposed_start);

alter table public.deals add column if not exists ref text not null default private.new_ref('BK');
alter table public.deals add constraint deals_ref_key unique (ref);

-------------------------------------------------------------------------------
-- One conversation per application. It starts when someone applies and carries on into the deal.
-------------------------------------------------------------------------------
alter table public.messages add column if not exists application_id uuid references public.applications (id) on delete cascade;
update public.messages m set application_id = d.application_id from public.deals d where d.id = m.deal_id and m.application_id is null;
alter table public.messages alter column deal_id drop not null;

-- Fills in the thread for messages written against a deal, and links new chat to the deal once there is one.
create or replace function private.messages_fill() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.application_id is null and new.deal_id is not null then
    select application_id into new.application_id from public.deals where id = new.deal_id;
  end if;
  if new.application_id is not null then
    select id into new.deal_id from public.deals where application_id = new.application_id;
  end if;
  return new;
end $$;
drop trigger if exists messages_fill on public.messages;
create trigger messages_fill before insert on public.messages
  for each row execute function private.messages_fill();

alter table public.messages alter column application_id set not null;
create index if not exists messages_app_idx on public.messages (application_id, created_at);

create or replace function private.is_thread_party(p_app uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.applications a join public.listings l on l.id = a.listing_id
                 where a.id = p_app and auth.uid() in (a.applicant_id, l.owner_id))
$$;

create or replace function private.can_see_thread(p_app uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_thread_party(p_app) or public.is_staff()
$$;

-- People can write while an application is pending or accepted (not after it's declined or withdrawn).
create or replace function private.can_post_in_thread(p_app uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.applications a join public.listings l on l.id = a.listing_id
                 where a.id = p_app and a.status in ('pending', 'accepted') and auth.uid() in (a.applicant_id, l.owner_id))
$$;

drop policy if exists "Deal parties see messages" on public.messages;
drop policy if exists "Deal parties send messages" on public.messages;
create policy "Thread parties see messages" on public.messages for select to authenticated
  using (private.can_see_thread(application_id));
create policy "Thread parties send messages" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and kind = 'user' and private.can_post_in_thread(application_id));

revoke insert on public.messages from authenticated;
grant insert (application_id, body) on public.messages to authenticated;

-- Who has read a conversation up to when (for unread counts).
create table if not exists public.thread_reads (
  application_id uuid not null references public.applications (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (application_id, user_id)
);
alter table public.thread_reads enable row level security;
create policy "People see their own read markers" on public.thread_reads for select to authenticated
  using (user_id = auth.uid());
grant select on public.thread_reads to authenticated;

create or replace function public.mark_thread_read(p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  if not private.is_thread_party(p_application) then return; end if;
  insert into public.thread_reads (application_id, user_id, read_at) values (p_application, v_uid, now())
  on conflict (application_id, user_id) do update set read_at = excluded.read_at;
end $$;

-- The inbox: every conversation the person is part of, newest first, with unread counts.
create or replace function public.my_threads() returns table (
  application_id uuid, application_ref text, application_status text, listing_id uuid, listing_title text,
  listing_kind text, i_am_poster boolean, other_id uuid, other_username text, other_name text, other_avatar text,
  other_verified boolean, deal_id uuid, deal_ref text, deal_stage text, last_body text, last_kind text,
  last_sender uuid, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = '' as $$
  select a.id, a.ref, a.status, l.id, l.title, l.kind, l.owner_id = auth.uid(),
         o.id, o.username, o.display_name, o.avatar_path, o.is_verified,
         d.id, d.ref, d.stage, lm.body, lm.kind, lm.sender_id, coalesce(lm.created_at, a.created_at),
         (select count(*) from public.messages m
           where m.application_id = a.id and m.created_at > coalesce(r.read_at, '-infinity'::timestamptz)
             and m.sender_id is distinct from auth.uid())
  from public.applications a
  join public.listings l on l.id = a.listing_id
  join public.profiles o on o.id = case when l.owner_id = auth.uid() then a.applicant_id else l.owner_id end
  left join public.deals d on d.application_id = a.id
  left join public.thread_reads r on r.application_id = a.id and r.user_id = auth.uid()
  left join lateral (select m.body, m.kind, m.sender_id, m.created_at from public.messages m
                     where m.application_id = a.id order by m.created_at desc limit 1) lm on true
  where auth.uid() is not null and auth.uid() in (a.applicant_id, l.owner_id) and a.status <> 'withdrawn'
  order by coalesce(lm.created_at, a.created_at) desc
  limit 200
$$;

create or replace function public.my_unread_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(unread), 0)::bigint from public.my_threads()
$$;

-------------------------------------------------------------------------------
-- Files attached to applications (portfolio, rate card, media kit...). Private: only the applicant,
-- the poster and staff can open them.
-------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create or replace function private.can_read_app_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.applications a where p_name = any (a.attachments) and private.can_see_thread(a.id))
$$;

grant execute on function private.is_thread_party(uuid), private.can_see_thread(uuid),
  private.can_post_in_thread(uuid), private.can_read_app_file(text) to authenticated;

create policy "Upload own application files" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Read own or shared application files" on storage.objects for select to authenticated
  using (bucket_id = 'files' and ((storage.foldername(name))[1] = auth.uid()::text or private.can_read_app_file(name)));

-------------------------------------------------------------------------------
-- Applying now fills in a full application file.
-------------------------------------------------------------------------------
drop function if exists public.apply_to_listing(uuid, text, bigint);
create or replace function public.apply_to_listing(p_listing uuid, p_message text, p_price_cents bigint,
  p_start date default null, p_end date default null, p_deliverables text default '', p_attachments text[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_listing public.listings;
  v_app public.applications;
  v_files text[] := coalesce(p_attachments, '{}');
begin
  perform private.require_adult(v_uid);
  select * into v_listing from public.listings where id = p_listing;
  if not found then raise exception 'Listing not found'; end if;
  if v_listing.is_sample then raise exception 'This is a sample listing and can''t be applied to.'; end if;
  if v_listing.status <> 'open' then raise exception 'This listing is closed'; end if;
  if v_listing.owner_id = v_uid then raise exception 'You can''t apply to your own listing'; end if;
  if p_price_cents is null or p_price_cents <= 0 then raise exception 'Please propose a price'; end if;
  if coalesce(trim(p_message), '') = '' then raise exception 'Please write a message'; end if;
  if p_start is not null and p_end is not null and p_end < p_start then raise exception 'The end date is before the start date'; end if;
  if cardinality(v_files) > 6 then raise exception 'Attach up to 6 files'; end if;
  if exists (select 1 from unnest(v_files) f where f not like v_uid::text || '/%') then
    raise exception 'One of the attached files can''t be used';
  end if;

  select * into v_app from public.applications where listing_id = p_listing and applicant_id = v_uid for update;
  if found then
    if v_app.status = 'withdrawn' then
      update public.applications set message = p_message, proposed_price_cents = p_price_cents,
        proposed_start = p_start, proposed_end = p_end, deliverables = coalesce(p_deliverables, ''),
        attachments = v_files, status = 'pending', created_at = now(), decided_at = null
      where id = v_app.id;
      return v_app.id;
    elsif v_app.status = 'declined' then
      raise exception 'The poster already declined your application';
    else
      raise exception 'You have already applied';
    end if;
  end if;

  insert into public.applications (listing_id, applicant_id, message, proposed_price_cents, proposed_start,
                                   proposed_end, deliverables, attachments)
  values (p_listing, v_uid, p_message, p_price_cents, p_start, p_end, coalesce(p_deliverables, ''), v_files)
  returning id into v_app.id;
  return v_app.id;
end $$;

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
      v_listing.description ||
      case when coalesce(v_app.deliverables, '') <> '' then E'\n\nWhat''s included: ' || v_app.deliverables else '' end ||
      E'\n\nFrom the application: ' || v_app.message ||
      case when coalesce(v_app.proposed_start, v_listing.starts_on) is not null or coalesce(v_app.proposed_end, v_listing.ends_on) is not null then
        E'\n\nDates: ' || coalesce(coalesce(v_app.proposed_start, v_listing.starts_on)::text, 'open') || ' to ' ||
        coalesce(coalesce(v_app.proposed_end, v_listing.ends_on)::text, 'open')
      else '' end, 5000),
    v_app.proposed_price_cents, v_listing.currency, v_cfg.fee_bps,
    coalesce(v_app.proposed_start, v_listing.starts_on), coalesce(v_app.proposed_end, v_listing.ends_on)
  )
  returning id into v_deal;

  update public.applications set status = 'accepted', decided_at = now() where id = v_app.id;
  -- The chat so far becomes part of the deal's record (the AI check reads it too).
  update public.messages set deal_id = v_deal where application_id = v_app.id and deal_id is null;

  perform private.system_message(v_deal,
    'The poster accepted this application. Nobody is committed yet: read the terms, change them if needed, and both press "Agree to these terms". The buyer then pays in full before any work starts.');
  return v_deal;
end $$;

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
      'proposed_price', private.money(v_app.proposed_price_cents, v_deal.currency),
      'proposed_start', v_app.proposed_start, 'proposed_end', v_app.proposed_end,
      'whats_included', v_app.deliverables, 'attached_files', cardinality(v_app.attachments)),
    'buyer', private.party_summary(v_deal.buyer_id),
    'seller', private.party_summary(v_deal.seller_id),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('from', case when m.sender_id = v_deal.buyer_id then 'buyer'
                                                      when m.sender_id = v_deal.seller_id then 'seller'
                                                      else m.kind end,
                                          'text', m.body, 'at', m.created_at) order by m.created_at)
      from (select * from public.messages where application_id = v_deal.application_id order by created_at desc limit 40) m
    ), '[]'::jsonb),
    'proof', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'storage_path', p.storage_path, 'url', p.url,
                                          'note', p.note, 'taken_on', p.taken_on, 'uploaded_at', p.created_at)
                       order by p.created_at)
      from public.proof p where p.deal_id = p_deal
    ), '[]'::jsonb)
  );
end $$;

revoke execute on function public.apply_to_listing(uuid, text, bigint, date, date, text, text[]),
  public.mark_thread_read(uuid), public.my_threads(), public.my_unread_count() from public, anon;
grant execute on function public.apply_to_listing(uuid, text, bigint, date, date, text, text[]),
  public.mark_thread_read(uuid), public.my_threads(), public.my_unread_count() to authenticated;
revoke execute on function private.new_ref(text), private.messages_fill() from public, anon, authenticated;

-------------------------------------------------------------------------------
-- Live updates: new messages and deal changes appear without refreshing (row level security still applies).
-------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'deals') then
      alter publication supabase_realtime add table public.deals;
    end if;
  end if;
end $$;

-------------------------------------------------------------------------------
-- No made-up data: remove the sample listings.
-------------------------------------------------------------------------------
delete from public.listings where is_sample;
