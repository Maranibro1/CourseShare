-- Background retries (stuck AI checks) claim a deal first, so many page views can't start many AI calls.
alter table public.deals add column if not exists retry_claimed_at timestamptz;

create or replace function public.system_claim_retry(p_secret text, p_deal uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_secret(p_secret);
  update public.deals set retry_claimed_at = now()
  where id = p_deal and stage in ('checking', 'proof_checking')
    and stage_changed_at < now() - interval '2 minutes'
    and (retry_claimed_at is null or retry_claimed_at < now() - interval '5 minutes')
  returning id into v_id;
  return v_id is not null;
end $$;

revoke execute on function public.system_claim_retry(text, uuid) from public, anon, authenticated;
grant execute on function public.system_claim_retry(text, uuid) to anon, authenticated;
