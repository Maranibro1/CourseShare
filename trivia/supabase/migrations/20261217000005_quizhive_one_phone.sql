-- QuizHive: one-phone games, drafts and resume info live in Supabase too.
-- The only thing a browser keeps for itself now is its secret device key.

alter table public.qh_profiles
  add column draft jsonb,                                  -- a half-written trivia
  add column local_names jsonb not null default '[]';      -- the names last used on a one-phone game

-- A game played by passing one phone around. Players take turns in the order they were entered.
create table public.qh_local_games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.qh_profiles(id) on delete cascade,
  trivia_id uuid references public.qh_trivias(id) on delete set null,
  title text not null,
  topic text not null,
  questions jsonb not null,
  -- [{name, score, correct, streak, picks: [{c, pts, bonus}, ...one per question]}], in turn order
  players jsonb not null,
  phase text not null default 'turn' check (phase in ('turn', 'question', 'reveal', 'final')),
  qi integer not null default 0,
  turn integer not null default 0,
  q_started_at timestamptz,
  q_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index qh_local_games_owner on public.qh_local_games(owner_id, updated_at desc);
alter table public.qh_local_games enable row level security;
revoke all on public.qh_local_games from anon, authenticated;

-- What the phone shows: the game, every player's score and picks, and places (ties share a place).
create function public.qh_local_view(g public.qh_local_games) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', g.id, 'tid', g.trivia_id, 'ti', g.title, 'to', g.topic, 'qs', g.questions,
    'ph', g.phase, 'qi', g.qi, 'turn', g.turn,
    'now', floor(extract(epoch from clock_timestamp()) * 1000),
    'ends', floor(extract(epoch from g.q_ends_at) * 1000),
    'players', (
      select jsonb_agg(p.e || jsonb_build_object(
               'i', p.n - 1,
               'rank', 1 + (select count(*) from jsonb_array_elements(g.players) o where (o->>'score')::integer > (p.e->>'score')::integer))
             order by p.n)
        from jsonb_array_elements(g.players) with ordinality as p(e, n)))
$$;

-- The XP each player earned in a finished game (this game only).
create function public.qh_local_xp(p jsonb, p_rank integer) returns integer
language sql immutable set search_path = '' as $$
  select 25 + (p->>'correct')::integer * 10 + (p->>'score')::integer / 20
         + case p_rank when 1 then 150 when 2 then 100 when 3 then 50 else 0 end
$$;

-- Starts a one-phone game from a saved or ready-made trivia (p_trivia_id), or from a trivia
-- that isn't saved yet (p_trivia), with 2 to 8 player names.
create function public.qh_local_start(p_key text, p_trivia_id uuid, p_trivia jsonb, p_names jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  t public.qh_trivias;
  v jsonb;
  v_names jsonb := '[]';
  v_players jsonb := '[]';
  v_n text;
  g public.qh_local_games;
begin
  me := public.qh_profile(p_key);
  if (select count(*) from public.qh_local_games where owner_id = me.id and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'You have started a lot of games. Wait a while, then try again.';
  end if;
  if p_trivia_id is not null then
    select * into t from public.qh_trivias where id = p_trivia_id and (owner_id is null or owner_id = me.id);
    if not found then raise exception 'That trivia is gone. Pick another one.'; end if;
    v := jsonb_build_object('title', t.title, 'topic', t.topic, 'questions', t.questions);
  else
    v := public.qh_validate(p_trivia);
  end if;
  if p_names is null or jsonb_typeof(p_names) <> 'array' or jsonb_array_length(p_names) < 2 then
    raise exception 'Add at least 2 players.';
  end if;
  if jsonb_array_length(p_names) > 8 then raise exception 'One phone can take up to 8 players.'; end if;
  for v_n in select public.qh_clean(e #>> '{}', 20) from jsonb_array_elements(p_names) e loop
    if v_n = '' then raise exception 'Give every player a name, or remove the empty ones.'; end if;
    if exists (select 1 from jsonb_array_elements_text(v_names) x where lower(x) = lower(v_n)) then
      raise exception 'Two players are called "%". Give each player a different name.', v_n;
    end if;
    v_names := v_names || to_jsonb(v_n);
    v_players := v_players || jsonb_build_object('name', v_n, 'score', 0, 'correct', 0, 'streak', 0, 'picks', '[]'::jsonb);
  end loop;
  update public.qh_profiles set local_names = v_names, updated_at = now() where id = me.id;
  insert into public.qh_local_games (owner_id, trivia_id, title, topic, questions, players)
  values (me.id, t.id, v->>'title', v->>'topic', v->'questions', v_players)
  returning * into g;
  return public.qh_local_view(g);
end $$;

create function public.qh_local_get(p_key text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_local_games;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_local_games where id = p_id and owner_id = me.id;
  if not found then raise exception 'That game is gone.'; end if;
  return public.qh_local_view(g);
end $$;

-- ready: the player holding the phone starts their turn (the clock starts now, on the server).
-- next:  after everyone has seen the answer, go on to the next question or the final results.
-- quit:  throw the game away.
create function public.qh_local_step(p_key text, p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_local_games;
  v_time integer;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_local_games where id = p_id and owner_id = me.id for update;
  if not found then raise exception 'That game is gone.'; end if;
  if p_action = 'ready' then
    if g.phase = 'turn' then
      v_time := (g.questions->g.qi->>'time')::integer;
      update public.qh_local_games
         set phase = 'question', q_started_at = clock_timestamp(),
             q_ends_at = clock_timestamp() + make_interval(secs => v_time), updated_at = now()
       where id = g.id returning * into g;
    end if;
  elsif p_action = 'next' then
    if g.phase = 'reveal' then
      if g.qi >= jsonb_array_length(g.questions) - 1 then
        update public.qh_local_games
           set phase = 'final', finished_at = now(), updated_at = now(),
               players = (select jsonb_agg(p.e || jsonb_build_object('xp', public.qh_local_xp(p.e,
                            (1 + (select count(*) from jsonb_array_elements(g.players) o where (o->>'score')::integer > (p.e->>'score')::integer))::integer))
                          order by p.n)
                            from jsonb_array_elements(g.players) with ordinality as p(e, n))
         where id = g.id returning * into g;
        update public.qh_trivias set plays = plays + 1 where id = g.trivia_id;
      else
        update public.qh_local_games
           set phase = 'turn', qi = g.qi + 1, turn = 0, q_started_at = null, q_ends_at = null, updated_at = now()
         where id = g.id returning * into g;
      end if;
    end if;
  elsif p_action = 'quit' then
    delete from public.qh_local_games where id = g.id;
    return null;
  else
    raise exception 'Unknown action.';
  end if;
  return public.qh_local_view(g);
end $$;

-- The player whose turn it is picks an option (or p_choice null: time ran out). Scored like online games:
-- 1000 points for an instant right answer down to 500 at the buzzer, plus a streak bonus.
-- Sending the same turn twice changes nothing.
create function public.qh_local_answer(p_key text, p_id uuid, p_qi integer, p_turn integer, p_choice integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_local_games;
  q jsonb;
  p jsonb;
  v_c integer := p_choice;
  v_ok boolean;
  v_pts integer := 0;
  v_streak integer;
  v_bonus integer := 0;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_local_games where id = p_id and owner_id = me.id for update;
  if not found then raise exception 'That game is gone.'; end if;
  if g.phase <> 'question' or g.qi <> p_qi or g.turn <> p_turn then return public.qh_local_view(g); end if;
  q := g.questions->g.qi;
  if v_c is not null and clock_timestamp() > g.q_ends_at + interval '1 second' then v_c := null; end if;
  if v_c is not null and (v_c < 0 or v_c >= jsonb_array_length(q->'options')) then raise exception 'Pick one of the options.'; end if;
  v_ok := v_c is not null and v_c = (q->>'correct')::integer;
  p := g.players->g.turn;
  if v_ok then
    v_pts := round(1000 * (1 - least(greatest(extract(epoch from clock_timestamp() - g.q_started_at) / (q->>'time')::numeric, 0), 1) / 2));
    v_streak := (p->>'streak')::integer + 1;
    v_bonus := case when v_streak >= 2 then least((v_streak - 1) * 100, 500) else 0 end;
  else
    v_streak := 0;
  end if;
  p := p || jsonb_build_object(
    'score', (p->>'score')::integer + v_pts + v_bonus,
    'correct', (p->>'correct')::integer + case when v_ok then 1 else 0 end,
    'streak', v_streak,
    'picks', (p->'picks') || jsonb_build_array(jsonb_build_object('c', v_c, 'pts', v_pts, 'bonus', v_bonus)));
  update public.qh_local_games
     set players = jsonb_set(g.players, array[g.turn::text], p),
         turn = g.turn + 1,
         phase = case when g.turn + 1 >= jsonb_array_length(g.players) then 'reveal' else 'turn' end,
         q_started_at = null, q_ends_at = null, updated_at = now()
   where id = g.id returning * into g;
  return public.qh_local_view(g);
end $$;

-- Keeps a half-written trivia (null clears it).
create function public.qh_save_draft(p_key text, p_draft jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
begin
  me := public.qh_profile(p_key);
  if p_draft is not null and (jsonb_typeof(p_draft) <> 'object' or length(p_draft::text) > 200000) then
    raise exception 'That draft is too big to save.';
  end if;
  update public.qh_profiles set draft = p_draft, updated_at = now() where id = me.id;
end $$;

-- Everything the home page needs to pick up where this device left off.
create or replace function public.qh_me(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
begin
  me := public.qh_profile(p_key);
  return jsonb_build_object(
    'name', me.name, 'draft', me.draft, 'names', me.local_names,
    'hosting', (select jsonb_build_object('game', g.id, 'pin', g.pin, 'title', g.title)
                  from public.qh_games g
                 where g.host_id = me.id and g.phase <> 'final' and g.created_at > now() - interval '12 hours'
                 order by g.created_at desc limit 1),
    'local', (select jsonb_build_object('id', l.id, 'title', l.title, 'qi', l.qi, 'n', jsonb_array_length(l.questions),
                       'names', (select jsonb_agg(e->'name') from jsonb_array_elements(l.players) e))
                from public.qh_local_games l
               where l.owner_id = me.id and l.finished_at is null and l.updated_at > now() - interval '3 days'
               order by l.updated_at desc limit 1));
end $$;

revoke all on function
  public.qh_local_view(public.qh_local_games), public.qh_local_xp(jsonb, integer),
  public.qh_local_start(text, uuid, jsonb, jsonb), public.qh_local_get(text, uuid), public.qh_local_step(text, uuid, text),
  public.qh_local_answer(text, uuid, integer, integer, integer), public.qh_save_draft(text, jsonb)
from public, anon, authenticated;
grant execute on function
  public.qh_local_start(text, uuid, jsonb, jsonb), public.qh_local_get(text, uuid), public.qh_local_step(text, uuid, text),
  public.qh_local_answer(text, uuid, integer, integer, integer), public.qh_save_draft(text, jsonb)
to anon, authenticated;

-- The game's state also says which trivia it came from, so the host can play it again.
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
    'g', g.id, 'tid', g.trivia_id, 'pin', g.pin, 'ti', g.title, 'to', g.topic, 'n', jsonb_array_length(g.questions),
    'ph', g.phase, 'qi', g.qi, 'role', v_role,
    'now', floor(extract(epoch from clock_timestamp()) * 1000),
    'ends', floor(extract(epoch from g.q_ends_at) * 1000),
    'q', v_q, 'counts', v_counts, 'na', v_na, 'pc', v_pc,
    'players', case when v_role = 'host' or v_show then v_players end,
    'me', v_me, 'review', v_review);
end $$;
