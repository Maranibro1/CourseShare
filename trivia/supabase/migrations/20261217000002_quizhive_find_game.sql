-- Looks up a PIN before asking for a nickname, so a wrong PIN is caught straight away.
create function public.qh_find_game(p_pin text, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_games;
  pl public.qh_players;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_games
   where pin = p_pin and created_at > now() - interval '1 day'
   order by created_at desc limit 1;
  if not found then raise exception 'No game found with PIN %. Check the PIN, or ask the host to open their game.', coalesce(p_pin, ''); end if;
  select * into pl from public.qh_players where game_id = g.id and profile_id = me.id;
  if pl.id is not null and pl.kicked then raise exception 'The host removed you from this game.'; end if;
  if pl.id is null and g.phase = 'final' then raise exception 'That game has already finished.'; end if;
  return jsonb_build_object('game', g.id, 'title', g.title, 'topic', g.topic, 'joined', pl.id is not null, 'name', pl.name);
end $$;

revoke all on function public.qh_find_game(text, text) from public, anon, authenticated;
grant execute on function public.qh_find_game(text, text) to anon, authenticated;
