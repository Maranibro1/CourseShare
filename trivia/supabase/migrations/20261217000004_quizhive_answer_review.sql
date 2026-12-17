-- The end-of-game screen also lists every question with its right answer.
-- (create or replace keeps the function's grants.)
-- What the caller's screen should show. Hides the right answer until the question closes.
create or replace function public.qh_state(p_game uuid, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_games;
  pl public.qh_players;
  v_role text;
  v_show boolean;
  v_q jsonb;
  v_counts jsonb;
  v_players jsonb;
  v_me jsonb;
  v_choice integer;
  v_na integer := 0;
  v_pc integer;
  v_review jsonb;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_games where id = p_game;
  if not found then raise exception 'That game is gone.'; end if;
  if g.host_id = me.id then v_role := 'host'; end if;
  select * into pl from public.qh_players where game_id = g.id and profile_id = me.id;
  if found then
    v_role := coalesce(v_role, 'player');
    if pl.last_seen < now() - interval '4 seconds' then
      update public.qh_players set last_seen = now() where id = pl.id;
    end if;
  end if;
  if v_role is null then raise exception 'Join this game with its PIN first.'; end if;

  v_show := g.phase in ('reveal', 'final');
  if g.phase in ('question', 'reveal') then
    v_q := jsonb_build_object('x', g.questions->g.qi->>'text', 'o', g.questions->g.qi->'options', 'tm', (g.questions->g.qi->>'time')::integer);
    select count(*) into v_na from public.qh_answers a join public.qh_players p on p.id = a.player_id
     where a.game_id = g.id and a.qi = g.qi and not p.kicked;
    if g.phase = 'reveal' then
      v_q := v_q || jsonb_build_object('k', (g.questions->g.qi->>'correct')::integer);
      select jsonb_agg((select count(*) from public.qh_answers a join public.qh_players p on p.id = a.player_id
                         where a.game_id = g.id and a.qi = g.qi and a.choice = s.i and not p.kicked) order by s.i)
        into v_counts
        from generate_series(0, jsonb_array_length(g.questions->g.qi->'options') - 1) as s(i);
    end if;
  end if;

  select count(*) into v_pc from public.qh_players where game_id = g.id and not kicked;
  select coalesce(jsonb_agg(
           jsonb_build_object('pid', x.id, 'name', x.name, 'score', x.score, 'rank', x.rk, 'streak', x.streak,
                              'correct', x.correct, 'xp', x.xp, 'on', x.last_seen > now() - interval '25 seconds')
           || case when v_show then jsonb_build_object('pts', coalesce(a.points, 0), 'bonus', coalesce(a.bonus, 0),
                     'res', case when a.player_id is null then -1 when a.correct then 1 else 0 end)
              else '{}'::jsonb end
           order by x.rk, x.joined_at), '[]')
    into v_players
    from (select p.*, rank() over (order by p.score desc) as rk from public.qh_players p where p.game_id = g.id and not p.kicked) x
    left join public.qh_answers a on a.player_id = x.id and a.qi = g.qi;

  if pl.id is not null then
    select choice into v_choice from public.qh_answers where player_id = pl.id and qi = g.qi;
    select e into v_me from jsonb_array_elements(v_players) e where e->>'pid' = pl.id::text;
    v_me := coalesce(v_me, jsonb_build_object('pid', pl.id, 'name', pl.name, 'score', pl.score))
            || jsonb_build_object('kicked', pl.kicked, 'ans', v_choice);
    if g.phase = 'final' then v_me := v_me || jsonb_build_object('pxp', me.xp, 'games', me.games); end if;
  end if;

  -- At the end: every question that was asked, its right answer, how many got it right,
  -- and (for a player) what they picked.
  if g.phase = 'final' then
    select jsonb_agg(jsonb_build_object(
             'x', t.q->>'text', 'o', t.q->'options', 'k', (t.q->>'correct')::integer,
             'c', (select a.choice from public.qh_answers a where a.player_id = pl.id and a.qi = t.n - 1),
             'r', (select count(*) from public.qh_answers a join public.qh_players p on p.id = a.player_id
                    where a.game_id = g.id and a.qi = t.n - 1 and a.correct and not p.kicked))
           order by t.n)
      into v_review
      from jsonb_array_elements(g.questions) with ordinality as t(q, n)
     where t.n - 1 <= g.qi;
  end if;

  return jsonb_build_object(
    'g', g.id, 'pin', g.pin, 'ti', g.title, 'to', g.topic, 'n', jsonb_array_length(g.questions),
    'ph', g.phase, 'qi', g.qi, 'role', v_role,
    'now', floor(extract(epoch from clock_timestamp()) * 1000),
    'ends', floor(extract(epoch from g.q_ends_at) * 1000),
    'q', v_q, 'counts', v_counts, 'na', v_na, 'pc', v_pc,
    'players', case when v_role = 'host' or v_show then v_players end,
    'me', v_me, 'review', v_review);
end $$;
