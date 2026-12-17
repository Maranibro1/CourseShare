-- QuizHive: every trivia, game, player, answer and XP total lives here.
-- Browsers never touch these tables directly (row level security is on with no policies).
-- They call the qh_* functions below, which check a secret key each device keeps,
-- do the scoring on the server, and ping the game's Realtime channel when something changes.

create table public.qh_profiles (
  id uuid primary key default gen_random_uuid(),
  key_hash bytea not null unique,
  name text not null default '',
  xp integer not null default 0,
  games integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.qh_trivias (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.qh_profiles(id) on delete cascade, -- null: ready-made
  slug text unique,
  sort integer not null default 0,
  title text not null,
  topic text not null,
  questions jsonb not null,
  plays integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index qh_trivias_owner on public.qh_trivias(owner_id);

create table public.qh_games (
  id uuid primary key default gen_random_uuid(),
  pin text not null,
  host_id uuid not null references public.qh_profiles(id) on delete cascade,
  trivia_id uuid references public.qh_trivias(id) on delete set null,
  title text not null,
  topic text not null,
  questions jsonb not null,
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'reveal', 'final')),
  qi integer not null default -1,
  q_started_at timestamptz,
  q_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index qh_games_pin on public.qh_games(pin, created_at desc);
create index qh_games_host on public.qh_games(host_id, created_at desc);

create table public.qh_players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.qh_games(id) on delete cascade,
  profile_id uuid not null references public.qh_profiles(id) on delete cascade,
  name text not null,
  score integer not null default 0,
  streak integer not null default 0,
  correct integer not null default 0,
  xp integer not null default 0,
  rank integer,
  kicked boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (game_id, profile_id)
);
create unique index qh_players_name on public.qh_players(game_id, lower(name));
create index qh_players_profile on public.qh_players(profile_id);

create table public.qh_answers (
  player_id uuid not null references public.qh_players(id) on delete cascade,
  game_id uuid not null references public.qh_games(id) on delete cascade,
  qi integer not null,
  choice integer not null,
  correct boolean not null,
  points integer not null default 0,
  bonus integer not null default 0,
  answered_at timestamptz not null default now(),
  primary key (player_id, qi)
);
create index qh_answers_game on public.qh_answers(game_id, qi);

alter table public.qh_profiles enable row level security;
alter table public.qh_trivias enable row level security;
alter table public.qh_games enable row level security;
alter table public.qh_players enable row level security;
alter table public.qh_answers enable row level security;
revoke all on public.qh_profiles, public.qh_trivias, public.qh_games, public.qh_players, public.qh_answers from anon, authenticated;

-- ---- internal helpers -------------------------------------------------------------------

create function public.qh_clean(p text, p_max integer) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), p_max)
$$;

-- The profile behind a device's secret key, made on first use. Only the key's hash is stored.
create function public.qh_profile(p_key text) returns public.qh_profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_hash bytea;
  r public.qh_profiles;
begin
  if p_key is null or length(p_key) < 24 or length(p_key) > 128 then
    raise exception 'Reload the page and try again.';
  end if;
  v_hash := extensions.digest(p_key, 'sha256');
  select * into r from public.qh_profiles where key_hash = v_hash;
  if not found then
    insert into public.qh_profiles (key_hash) values (v_hash)
    on conflict (key_hash) do update set updated_at = now()
    returning * into r;
  end if;
  return r;
end $$;

-- Checks and tidies a trivia. Returns {title, topic, questions} or raises a message for people.
create function public.qh_validate(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  v_title text; v_topic text; v_qs jsonb := '[]'; q jsonb; o jsonb;
  v_text text; v_o text; v_opts jsonb; v_correct integer; v_time integer; i integer := 0;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Send a trivia.'; end if;
  v_title := public.qh_clean(p->>'title', 60);
  v_topic := public.qh_clean(p->>'topic', 40);
  if v_title = '' then raise exception 'Give your trivia a name.'; end if;
  if v_topic = '' then raise exception 'Give your trivia a topic.'; end if;
  if jsonb_typeof(p->'questions') is distinct from 'array' or jsonb_array_length(p->'questions') = 0 then
    raise exception 'Add at least one question.';
  end if;
  if jsonb_array_length(p->'questions') > 100 then raise exception 'A trivia can have up to 100 questions.'; end if;
  for q in select value from jsonb_array_elements(p->'questions') loop
    i := i + 1;
    if jsonb_typeof(q) <> 'object' then raise exception 'Question % is broken.', i; end if;
    v_text := public.qh_clean(q->>'text', 200);
    if v_text = '' then raise exception 'Question % has no question.', i; end if;
    if jsonb_typeof(q->'options') is distinct from 'array' then raise exception 'Question % has no options.', i; end if;
    v_opts := '[]';
    for o in select value from jsonb_array_elements(q->'options') loop
      v_o := public.qh_clean(o #>> '{}', 80);
      if v_o = '' then raise exception 'Question % has an empty option.', i; end if;
      v_opts := v_opts || to_jsonb(v_o);
    end loop;
    if jsonb_array_length(v_opts) not between 2 and 4 then raise exception 'Question % needs 2 to 4 options.', i; end if;
    begin v_correct := (q->>'correct')::integer; exception when others then v_correct := null; end;
    if v_correct is null or v_correct < 0 or v_correct >= jsonb_array_length(v_opts) then
      raise exception 'Pick the right answer for question %.', i;
    end if;
    begin v_time := round(coalesce(q->>'time', '20')::numeric); exception when others then v_time := null; end;
    if v_time is null or v_time < 5 or v_time > 120 then
      raise exception 'Question % needs a time between 5 and 120 seconds.', i;
    end if;
    v_qs := v_qs || jsonb_build_array(jsonb_build_object('text', v_text, 'options', v_opts, 'correct', v_correct, 'time', v_time));
  end loop;
  return jsonb_build_object('title', v_title, 'topic', v_topic, 'questions', v_qs);
end $$;

-- Pings everyone watching a game. 'changed' is for everyone; 'answered' only the host acts on.
create function public.qh_notify(p_game uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('at', floor(extract(epoch from clock_timestamp()) * 1000)), p_event, 'qh-game-' || p_game::text, false);
exception when others then
  null; -- players also poll, so a missed ping only slows things down
end $$;

create function public.qh_show(p_game uuid, p_qi integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.qh_games g
     set phase = 'question', qi = p_qi, q_started_at = clock_timestamp(),
         q_ends_at = clock_timestamp() + make_interval(secs => (g.questions->p_qi->>'time')::integer),
         updated_at = now()
   where g.id = p_game;
  perform public.qh_notify(p_game, 'changed');
end $$;

-- Closes the current question: adds up points and streak bonuses.
create function public.qh_reveal(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.qh_games;
begin
  select * into g from public.qh_games where id = p_game for update;
  if not found or g.phase <> 'question' then return; end if;
  -- streak bonus: +100 for each right answer in a row after the first, up to +500
  update public.qh_players p
     set streak = case when a.correct then p.streak + 1 else 0 end,
         correct = p.correct + case when a.correct then 1 else 0 end,
         score = p.score + case when a.correct then a.points + least(p.streak * 100, 500) else 0 end
    from public.qh_players p2
    left join public.qh_answers a on a.player_id = p2.id and a.qi = g.qi
   where p.id = p2.id and p.game_id = g.id and not p.kicked;
  update public.qh_answers a
     set bonus = least((p.streak - 1) * 100, 500)
    from public.qh_players p
   where a.player_id = p.id and a.game_id = g.id and a.qi = g.qi and a.correct;
  update public.qh_games set phase = 'reveal', updated_at = now() where id = g.id;
  perform public.qh_notify(g.id, 'changed');
end $$;

-- Ends a game: ranks everyone (ties share a place), works out XP and adds it to profiles.
create function public.qh_finish(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.qh_games;
begin
  select * into g from public.qh_games where id = p_game for update;
  if not found or g.phase = 'final' then return; end if;
  if g.phase = 'question' then perform public.qh_reveal(g.id); end if;
  with r as (
    select id, rank() over (order by score desc) as rk from public.qh_players where game_id = g.id and not kicked
  )
  update public.qh_players p
     set rank = r.rk,
         xp = 25 + p.correct * 10 + p.score / 20 + case r.rk when 1 then 150 when 2 then 100 when 3 then 50 else 0 end
    from r
   where r.id = p.id;
  update public.qh_profiles pr
     set xp = pr.xp + p.xp, games = pr.games + 1, updated_at = now()
    from public.qh_players p
   where p.game_id = g.id and not p.kicked and p.profile_id = pr.id;
  update public.qh_games set phase = 'final', finished_at = now(), updated_at = now() where id = g.id;
  update public.qh_trivias set plays = plays + 1 where id = g.trivia_id;
  perform public.qh_notify(g.id, 'changed');
end $$;

-- ---- what pages call ----------------------------------------------------------------------

create function public.qh_me(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
begin
  me := public.qh_profile(p_key);
  return jsonb_build_object('name', me.name, 'xp', me.xp, 'games', me.games);
end $$;

-- The all-time leaderboard: the people with the most XP.
create function public.qh_top(p_limit integer default 10) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'xp', xp, 'games', games) order by xp desc, created_at), '[]')
    from (select name, xp, games, created_at from public.qh_profiles
           where games > 0 and name <> '' order by xp desc, created_at limit least(greatest(coalesce(p_limit, 10), 1), 50)) t
$$;

create function public.qh_library(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
begin
  me := public.qh_profile(p_key);
  return jsonb_build_object(
    'ready', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'topic', topic, 'questions', questions, 'plays', plays) order by sort, created_at), '[]')
                from public.qh_trivias where owner_id is null),
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'topic', topic, 'questions', questions, 'plays', plays) order by updated_at desc), '[]')
               from public.qh_trivias where owner_id = me.id));
end $$;

create function public.qh_save_trivia(p_key text, p_id uuid, p_trivia jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  v jsonb;
  r public.qh_trivias;
begin
  me := public.qh_profile(p_key);
  v := public.qh_validate(p_trivia);
  if p_id is not null then
    update public.qh_trivias
       set title = v->>'title', topic = v->>'topic', questions = v->'questions', updated_at = now()
     where id = p_id and owner_id = me.id
    returning * into r;
  end if;
  if r.id is null then
    if (select count(*) from public.qh_trivias where owner_id = me.id) >= 200 then
      raise exception 'You have 200 saved trivias. Delete some first.';
    end if;
    insert into public.qh_trivias (owner_id, title, topic, questions)
    values (me.id, v->>'title', v->>'topic', v->'questions')
    returning * into r;
  end if;
  return jsonb_build_object('id', r.id, 'title', r.title, 'topic', r.topic, 'questions', r.questions, 'plays', r.plays);
end $$;

create function public.qh_delete_trivia(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
begin
  me := public.qh_profile(p_key);
  delete from public.qh_trivias where id = p_id and owner_id = me.id;
end $$;

-- Opens a game for a saved or ready-made trivia and picks a free 6-digit PIN.
create function public.qh_create_game(p_key text, p_trivia_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  t public.qh_trivias;
  g public.qh_games;
  v_pin text;
  n integer := 0;
begin
  me := public.qh_profile(p_key);
  select * into t from public.qh_trivias where id = p_trivia_id and (owner_id is null or owner_id = me.id);
  if not found then raise exception 'That trivia is gone. Pick another one.'; end if;
  if (select count(*) from public.qh_games where host_id = me.id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'You have started a lot of games. Wait a while, then try again.';
  end if;
  loop
    v_pin := (100000 + floor(random() * 900000))::integer::text;
    exit when not exists (select 1 from public.qh_games where pin = v_pin and phase <> 'final' and created_at > now() - interval '1 day');
    n := n + 1;
    if n > 50 then raise exception 'Could not find a free PIN. Try again.'; end if;
  end loop;
  insert into public.qh_games (pin, host_id, trivia_id, title, topic, questions)
  values (v_pin, me.id, t.id, t.title, t.topic, t.questions)
  returning * into g;
  return jsonb_build_object('game', g.id, 'pin', g.pin);
end $$;

-- Joins the game with this PIN. Joining again from the same device gives back the same place.
create function public.qh_join(p_pin text, p_key text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_games;
  pl public.qh_players;
  v_name text;
  v_try text;
  i integer := 1;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_games
   where pin = p_pin and created_at > now() - interval '1 day'
   order by created_at desc limit 1;
  if not found then raise exception 'No game found with PIN %. Check the PIN, or ask the host to open their game.', coalesce(p_pin, ''); end if;
  select * into pl from public.qh_players where game_id = g.id and profile_id = me.id;
  if found then
    if pl.kicked then raise exception 'The host removed you from this game.'; end if;
    return jsonb_build_object('game', g.id, 'player', pl.id, 'name', pl.name);
  end if;
  if g.phase = 'final' then raise exception 'That game has already finished.'; end if;
  if (select count(*) from public.qh_players where game_id = g.id and not kicked) >= 200 then
    raise exception 'That game is full.';
  end if;
  v_name := public.qh_clean(p_name, 20);
  if v_name = '' then raise exception 'Type a nickname first.'; end if;
  v_try := v_name;
  while exists (select 1 from public.qh_players where game_id = g.id and lower(name) = lower(v_try)) loop
    i := i + 1;
    v_try := left(v_name, 16) || ' ' || i;
  end loop;
  insert into public.qh_players (game_id, profile_id, name) values (g.id, me.id, v_try) returning * into pl;
  update public.qh_profiles set name = v_name, updated_at = now() where id = me.id;
  perform public.qh_notify(g.id, 'changed');
  return jsonb_build_object('game', g.id, 'player', pl.id, 'name', pl.name);
end $$;

-- What the caller's screen should show. Hides the right answer until the question closes.
create function public.qh_state(p_game uuid, p_key text) returns jsonb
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

  return jsonb_build_object(
    'g', g.id, 'pin', g.pin, 'ti', g.title, 'to', g.topic, 'n', jsonb_array_length(g.questions),
    'ph', g.phase, 'qi', g.qi, 'role', v_role,
    'now', floor(extract(epoch from clock_timestamp()) * 1000),
    'ends', floor(extract(epoch from g.q_ends_at) * 1000),
    'q', v_q, 'counts', v_counts, 'na', v_na, 'pc', v_pc,
    'players', case when v_role = 'host' or v_show then v_players end,
    'me', v_me);
end $$;

-- A player's answer. Points come from the server's clock; when everyone online has answered, the question closes.
create function public.qh_answer(p_game uuid, p_key text, p_qi integer, p_choice integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_games;
  pl public.qh_players;
  v_ok boolean;
  v_pts integer;
  v_active integer;
  v_na integer;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_games where id = p_game for update;
  if not found then raise exception 'That game is gone.'; end if;
  select * into pl from public.qh_players where game_id = g.id and profile_id = me.id;
  if not found or pl.kicked then raise exception 'You are not in this game.'; end if;
  if g.phase <> 'question' or g.qi <> p_qi then raise exception 'Too late. That question has closed.'; end if;
  if clock_timestamp() > g.q_ends_at + interval '600 milliseconds' then raise exception 'Too late. Time ran out.'; end if;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(g.questions->g.qi->'options') then
    raise exception 'Pick one of the options.';
  end if;
  v_ok := p_choice = (g.questions->g.qi->>'correct')::integer;
  -- 1000 points for an instant right answer, sliding down to 500 at the buzzer
  v_pts := case when v_ok then round(1000 * (1 - least(greatest(
             extract(epoch from clock_timestamp() - g.q_started_at) / (g.questions->g.qi->>'time')::numeric, 0), 1) / 2))
           else 0 end;
  insert into public.qh_answers (player_id, game_id, qi, choice, correct, points)
  values (pl.id, g.id, g.qi, p_choice, v_ok, v_pts)
  on conflict (player_id, qi) do nothing;
  if not found then return jsonb_build_object('ok', true, 'again', true); end if;
  update public.qh_players set last_seen = now() where id = pl.id;
  select count(*) into v_active from public.qh_players
   where game_id = g.id and not kicked and last_seen > now() - interval '25 seconds';
  select count(*) into v_na from public.qh_answers a join public.qh_players p on p.id = a.player_id
   where a.game_id = g.id and a.qi = g.qi and not p.kicked;
  if v_na >= v_active then
    perform public.qh_reveal(g.id);
  else
    perform public.qh_notify(g.id, 'answered');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- The host's buttons. Returns the host's new screen.
create function public.qh_host(p_game uuid, p_key text, p_action text, p_player uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.qh_profiles;
  g public.qh_games;
begin
  me := public.qh_profile(p_key);
  select * into g from public.qh_games where id = p_game for update;
  if not found then raise exception 'That game is gone.'; end if;
  if g.host_id <> me.id then raise exception 'Only the host can do that.'; end if;
  if p_action = 'start' then
    if g.phase = 'lobby' then
      if not exists (select 1 from public.qh_players where game_id = g.id and not kicked) then
        raise exception 'Wait for at least one player to join.';
      end if;
      perform public.qh_show(g.id, 0);
    end if;
  elsif p_action = 'skip' then
    perform public.qh_reveal(g.id);
  elsif p_action = 'next' then
    if g.phase = 'reveal' then
      if g.qi >= jsonb_array_length(g.questions) - 1 then perform public.qh_finish(g.id);
      else perform public.qh_show(g.id, g.qi + 1); end if;
    end if;
  elsif p_action = 'end' then
    perform public.qh_finish(g.id);
  elsif p_action = 'kick' then
    if g.phase <> 'final' then
      update public.qh_players set kicked = true where id = p_player and game_id = g.id;
      delete from public.qh_answers where player_id = p_player;
      perform public.qh_notify(g.id, 'changed');
    end if;
  else
    raise exception 'Unknown action.';
  end if;
  return public.qh_state(g.id, p_key);
end $$;

-- Closes a question whose time is up. Anyone watching may call it, so a game moves on even if the host's page is slow.
create function public.qh_tick(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.qh_games where id = p_game and phase = 'question'
              and clock_timestamp() > q_ends_at + interval '300 milliseconds') then
    perform public.qh_reveal(p_game);
  end if;
end $$;

-- Only the page-facing functions can be called with the publishable key.
revoke all on function
  public.qh_clean(text, integer), public.qh_profile(text), public.qh_validate(jsonb), public.qh_notify(uuid, text),
  public.qh_show(uuid, integer), public.qh_reveal(uuid), public.qh_finish(uuid),
  public.qh_me(text), public.qh_top(integer), public.qh_library(text), public.qh_save_trivia(text, uuid, jsonb),
  public.qh_delete_trivia(text, uuid), public.qh_create_game(text, uuid), public.qh_join(text, text, text),
  public.qh_state(uuid, text), public.qh_answer(uuid, text, integer, integer), public.qh_host(uuid, text, text, uuid),
  public.qh_tick(uuid)
from public, anon, authenticated;
grant execute on function
  public.qh_me(text), public.qh_top(integer), public.qh_library(text), public.qh_save_trivia(text, uuid, jsonb),
  public.qh_delete_trivia(text, uuid), public.qh_create_game(text, uuid), public.qh_join(text, text, text),
  public.qh_state(uuid, text), public.qh_answer(uuid, text, integer, integer), public.qh_host(uuid, text, text, uuid),
  public.qh_tick(uuid)
to anon, authenticated;
