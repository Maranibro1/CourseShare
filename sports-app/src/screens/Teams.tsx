import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FieldBackground } from '../components/Art';
import { ISearch } from '../components/Icons';
import { Avatar, Empty, Field, Segmented, Sheet, Toggle, TopBar, Verified } from '../components/ui';
import { SPORTS, SPORT_BY_ID, country, positionName, type SportId } from '../data/sports';
import { ago, when } from '../lib/format';
import { ME, useApp } from '../lib/store';
import type { Person, Team } from '../lib/types';
import { gameStatus, personById, rating, useView } from '../lib/view';

export const TEAM_COLORS: [string, string][] = [
  ['#6C4BFF', '#C6FF3D'],
  ['#FF4FA3', '#FFD23F'],
  ['#12C26B', '#14102E'],
  ['#FF7A1A', '#2F80FF'],
  ['#E63946', '#F1FAEE'],
  ['#14102E', '#FFD23F'],
  ['#2F80FF', '#FFFFFF'],
  ['#8E44AD', '#F39C12'],
];

export function TeamBadge({ team, size = 44 }: { team: Pick<Team, 'short' | 'colors'>; size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        background: `linear-gradient(135deg, ${team.colors[0]}, ${team.colors[0]} 55%, ${team.colors[1]} 55%)`,
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        fontFamily: "'Fredoka One', sans-serif",
        fontSize: size * 0.32,
        flexShrink: 0,
        textShadow: '0 1px 3px rgba(0,0,0,.4)',
      }}
    >
      {team.short}
    </span>
  );
}

export function Teams() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const [sport, setSport] = useState<SportId | 'all'>(profile.sport);
  const mine = v.teams.filter((t) => t.mine || t.roster.includes(ME));
  const others = v.teams.filter((t) => !t.mine && !t.roster.includes(ME) && (sport === 'all' || t.sport === sport));

  return (
    <div className="screen no-nav">
      <TopBar title="Teams" right={<button className="btn grad sm" onClick={() => nav('/team-new')}>+ New team</button>} />
      <div className="section-head">
        <h3>My teams</h3>
      </div>
      {mine.length === 0 ? (
        <div className="card center">
          <p className="small muted">You're not on a team yet. Create one, or apply to clubs and tryouts.</p>
          <div className="btn-row" style={{ marginTop: 10 }}>
            <button className="btn soft sm" onClick={() => nav('/play')}>Find clubs</button>
            <button className="btn grad sm" onClick={() => nav('/team-new')}>Create team</button>
          </div>
        </div>
      ) : (
        <div className="stack-sm">{mine.map((t) => <TeamRow key={t.id} t={t} />)}</div>
      )}
      <div className="section">
        <div className="section-head">
          <h3>Browse teams</h3>
        </div>
        <div className="chips">
          <button className={`chip${sport === 'all' ? ' on' : ''}`} onClick={() => setSport('all')}>All</button>
          {SPORTS.map((x) => (
            <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => setSport(x.id)}>
              {x.emoji} {x.name}
            </button>
          ))}
        </div>
        <div className="stack-sm">{others.map((t) => <TeamRow key={t.id} t={t} />)}</div>
      </div>
    </div>
  );
}

function TeamRow({ t }: { t: Team }) {
  const v = useView();
  const league = v.leagues.find((l) => l.id === t.leagueId);
  return (
    <Link to={`/team/${t.id}`} className="card tap row" style={{ padding: 12 }}>
      <TeamBadge team={t} />
      <div className="grow">
        <b className="ellipsis" style={{ display: 'block' }}>{t.name}</b>
        <div className="tiny muted">
          {SPORT_BY_ID[t.sport].emoji} {country(t.country).flag} {t.city} · {t.roster.length} players{league ? ` · ${league.name}` : ''}
        </div>
      </div>
      {t.mine && <span className="tag">Yours</span>}
    </Link>
  );
}

type Tab = 'lineup' | 'roster' | 'games' | 'updates';

export function TeamScreen() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [tab, setTab] = useState<Tab>('lineup');
  const [slot, setSlot] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [update, setUpdate] = useState('');
  const team = v.teams.find((t) => t.id === id);
  if (!team) return <div className="screen no-nav"><TopBar title="Team" /><Empty emoji="🤷" title="Team not found" /></div>;

  const sp = SPORT_BY_ID[team.sport];
  const editable = Boolean(team.mine);
  const coach = team.coachId ? personById(v, team.coachId) : undefined;
  const roster = team.roster.map((pid) => personById(v, pid)).filter((p): p is Person => Boolean(p));
  const lineup = sp.formation.map((_, i) => team.lineup[i] ?? null);
  const games = v.games.filter((g) => g.homeId === team.id || g.awayId === team.id);
  const joined = s.joinedTeams.includes(team.id);
  const tryouts = v.opportunities.filter((o) => o.teamId === team.id && o.at > Date.now());
  const avg = roster.length ? Math.round(roster.reduce((n, p) => n + rating(p), 0) / roster.length) : 0;

  function setLineup(i: number, pid: string | null) {
    const next = lineup.map((x) => (x === pid ? null : x));
    next[i] = pid;
    s.updateTeam(team!.id, { lineup: next });
    setSlot(null);
  }

  function autoFill() {
    // Best-rated player for each slot, preferring the slot's position.
    const used = new Set<string>();
    const next = sp.formation.map((f) => {
      const pool = roster.filter((p) => !used.has(p.id)).sort((a, b) => Number(b.position === f.pos) - Number(a.position === f.pos) || rating(b) - rating(a));
      const pickP = pool[0];
      if (pickP) used.add(pickP.id);
      return pickP?.id ?? null;
    });
    s.updateTeam(team!.id, { lineup: next });
    s.showToast('Lineup set from your best players');
  }

  return (
    <div className="screen no-nav">
      <TopBar title={team.name} sub={`${sp.emoji} ${sp.name} · ${country(team.country).flag} ${team.city}`} />
      <div className="hero" style={{ background: `linear-gradient(135deg, ${team.colors[0]}, #14102E)` }}>
        <div className="row">
          <TeamBadge team={team} size={64} />
          <div className="grow">
            <h2>{team.name}</h2>
            <div className="small bold" style={{ opacity: 0.85 }}>
              {roster.length} players · avg rating {avg}
            </div>
            {coach && <div className="small" style={{ opacity: 0.85 }}>Coach: {coach.id === ME ? 'You' : coach.name}</div>}
          </div>
        </div>
        <div className="btn-row" style={{ marginTop: 14 }}>
          {editable ? (
            <button className="btn light sm" onClick={() => setAdding(true)}>+ Add players</button>
          ) : (
            <>
              {coach && coach.id !== ME && <button className="btn light sm" onClick={() => nav(`/chat/${coach.id}`)}>Message coach</button>}
              {joined ? (
                <button
                  className="btn ghost sm"
                  style={{ color: '#fff' }}
                  onClick={() => {
                    if (!confirm(`Leave ${team.name}?`)) return;
                    useApp.setState({ joinedTeams: s.joinedTeams.filter((x) => x !== team.id) });
                    s.showToast(`You left ${team.name}`);
                  }}
                >
                  Leave team
                </button>
              ) : tryouts.length ? (
                <button className="btn lime sm" onClick={() => nav(`/opportunity/${tryouts[0].id}`)}>Apply to join</button>
              ) : null}
            </>
          )}
        </div>
      </div>

      <div className="section">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { id: 'lineup', label: 'Lineup' },
            { id: 'roster', label: 'Roster' },
            { id: 'games', label: 'Games' },
            { id: 'updates', label: 'Updates' },
          ]}
        />
      </div>

      {tab === 'lineup' && (
        <>
          <div className="field-graphic" style={{ maxWidth: 420, margin: '0 auto' }}>
            <FieldBackground sport={sp} />
            {sp.formation.map((f, i) => {
              const p = lineup[i] ? personById(v, lineup[i]!) : undefined;
              return (
                <button
                  key={i}
                  className={`slot${slot === i ? ' selected' : ''}`}
                  style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }}
                  onClick={() => (editable ? setSlot(i) : p && nav(`/player/${p.id}`))}
                  aria-label={p ? p.name : `Empty ${positionName(team.sport, f.pos)} slot`}
                >
                  <span className="ava">{p ? <Avatar photo={p.photo} spec={p.avatar} size={36} /> : editable ? '+' : '–'}</span>
                  <span className="nm">{p ? (p.id === ME ? 'You' : p.name.split(' ').slice(-1)[0]) : f.pos}</span>
                </button>
              );
            })}
          </div>
          {editable && (
            <div className="btn-row section">
              <button className="btn soft" onClick={autoFill} disabled={!roster.length}>⚡ Auto-pick best</button>
              <button className="btn ghost" onClick={() => s.updateTeam(team.id, { lineup: sp.formation.map(() => null) })}>Clear</button>
            </div>
          )}
          <p className="tiny muted center" style={{ marginTop: 8 }}>
            {editable ? 'Tap a spot to choose who starts there.' : 'Tap a player to see their card.'}
          </p>
        </>
      )}

      {tab === 'roster' && (
        <div className="card" style={{ padding: '4px 14px' }}>
          {roster.length === 0 && <Empty emoji="👥" title="No players yet" body="Add players from your shortlist, the people you follow, or search." />}
          {roster
            .slice()
            .sort((a, b) => rating(b) - rating(a))
            .map((p) => (
              <div key={p.id} className="list-item">
                <Link to={`/player/${p.id}`} className="row grow" style={{ gap: 10 }}>
                  <Avatar photo={p.photo} spec={p.avatar} size={40} />
                  <span className="grow">
                    <b>
                      {p.id === ME ? 'You' : p.name}
                      {p.verified && <Verified />}
                    </b>
                    <div className="tiny muted">
                      {positionName(team.sport, p.position)} · {p.age} yrs
                    </div>
                  </span>
                  <span className="display" style={{ fontSize: 20 }}>{rating(p)}</span>
                </Link>
                {editable && (
                  <button
                    className="btn ghost xs"
                    onClick={() => s.updateTeam(team.id, { roster: team.roster.filter((x) => x !== p.id), lineup: lineup.map((x) => (x === p.id ? null : x)) })}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
        </div>
      )}

      {tab === 'games' && (
        <div className="stack-sm">
          {games.length === 0 && <Empty emoji="📅" title="No games yet" body={editable ? 'Schedule a game or add the team to a league.' : undefined} action={editable ? <button className="btn grad sm" onClick={() => nav(`/game-new?team=${team.id}`)}>Schedule a game</button> : undefined} />}
          {games.map((g) => {
            const home = v.teams.find((t) => t.id === g.homeId);
            const away = v.teams.find((t) => t.id === g.awayId);
            const st = gameStatus(g);
            return (
              <Link key={g.id} to={`/game/${g.id}`} className="card tap row" style={{ padding: 12 }}>
                <div className="grow">
                  <div className="bold ellipsis">
                    {home?.name ?? 'TBD'} vs {away?.name ?? 'TBD'}
                  </div>
                  <div className="tiny muted">{when(g.at)} · {g.venue}</div>
                </div>
                {st === 'final' && g.homeScore !== undefined ? (
                  <span className="display" style={{ fontSize: 18 }}>{g.homeScore}–{g.awayScore}</span>
                ) : st === 'live' ? (
                  <span className="tag live">LIVE</span>
                ) : (
                  <span className="tag">Upcoming</span>
                )}
              </Link>
            );
          })}
          {editable && games.length > 0 && <button className="btn soft block" onClick={() => nav(`/game-new?team=${team.id}`)}>+ Schedule a game</button>}
        </div>
      )}

      {tab === 'updates' && (
        <div className="stack-sm">
          {editable && (
            <div className="card">
              <textarea className="input" value={update} onChange={(e) => setUpdate(e.target.value)} placeholder="Training times, game day info, shout-outs…" maxLength={300} />
              <button
                className="btn grad block"
                style={{ marginTop: 8 }}
                disabled={!update.trim()}
                onClick={() => {
                  s.postTeamUpdate(team.id, update.trim());
                  setUpdate('');
                  s.showToast('Update posted to the team and your feed');
                }}
              >
                Post update
              </button>
            </div>
          )}
          {team.updates.length === 0 && !editable && <Empty emoji="📋" title="No team news yet" />}
          {team.updates.map((u) => (
            <div key={u.id} className="card">
              <div>{u.text}</div>
              <div className="tiny muted" style={{ marginTop: 4 }}>{ago(u.at)}</div>
            </div>
          ))}
        </div>
      )}

      {editable && (
        <button
          className="btn danger block section"
          onClick={() => {
            if (!confirm(`Delete ${team.name}? This can't be undone.`)) return;
            s.deleteTeam(team.id);
            nav('/teams', { replace: true });
          }}
        >
          Delete team
        </button>
      )}

      <Sheet open={slot !== null} onClose={() => setSlot(null)} title={slot !== null ? `Pick a ${positionName(team.sport, sp.formation[slot].pos)}` : ''}>
        {roster.length === 0 && <p className="small muted">Add players to the roster first.</p>}
        {slot !== null &&
          roster
            .slice()
            .sort((a, b) => Number(b.position === sp.formation[slot].pos) - Number(a.position === sp.formation[slot].pos) || rating(b) - rating(a))
            .map((p) => (
              <button key={p.id} className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => setLineup(slot, p.id)}>
                <Avatar photo={p.photo} spec={p.avatar} size={38} />
                <span className="grow">
                  <b>{p.id === ME ? 'You' : p.name}</b>
                  <div className="tiny muted">
                    {positionName(team.sport, p.position)}
                    {lineup.includes(p.id) ? ' · in lineup' : ''}
                  </div>
                </span>
                <span className="display" style={{ fontSize: 18 }}>{rating(p)}</span>
              </button>
            ))}
        {slot !== null && lineup[slot] && (
          <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => setLineup(slot, null)}>
            Leave this spot empty
          </button>
        )}
      </Sheet>

      {editable && <AddPlayers open={adding} onClose={() => setAdding(false)} team={team} />}
    </div>
  );
}

function AddPlayers({ open, onClose, team }: { open: boolean; onClose: () => void; team: Team }) {
  const v = useView();
  const s = useApp();
  const [q, setQ] = useState('');
  const candidates = useMemo(() => {
    const term = q.trim().toLowerCase();
    const prefer = new Set([...s.shortlist, ...s.following, ME]);
    return v.people
      .filter((p) => p.sport === team.sport && p.roles.includes('athlete') && !team.roster.includes(p.id))
      .filter((p) => !term || p.name.toLowerCase().includes(term) || p.username.includes(term))
      .sort((a, b) => Number(prefer.has(b.id)) - Number(prefer.has(a.id)) || rating(b) - rating(a))
      .slice(0, 30);
  }, [q, v.people, team, s.shortlist, s.following]);

  return (
    <Sheet open={open} onClose={onClose} title="Add players">
      <div style={{ position: 'relative', marginBottom: 8 }}>
        <ISearch width={20} height={20} style={{ position: 'absolute', left: 14, top: 15, color: 'var(--ink-3)' }} />
        <input className="input" style={{ paddingLeft: 42 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${SPORT_BY_ID[team.sport].name} players`} />
      </div>
      <p className="tiny muted">Your shortlist and people you follow come first.</p>
      {candidates.map((p) => (
        <div key={p.id} className="list-item">
          <Avatar photo={p.photo} spec={p.avatar} size={38} />
          <span className="grow">
            <b>{p.id === ME ? 'You' : p.name}</b>
            <div className="tiny muted">
              {positionName(team.sport, p.position)} · {country(p.country).flag} {p.city}
              {s.shortlist.includes(p.id) ? ' · ⭐ shortlisted' : ''}
            </div>
          </span>
          <span className="display" style={{ fontSize: 18, marginRight: 8 }}>{rating(p)}</span>
          <button
            className="btn grad xs"
            onClick={() => {
              s.updateTeam(team.id, { roster: [...team.roster, p.id] });
              s.showToast(`${p.id === ME ? 'You were' : p.name + ' was'} added`);
            }}
          >
            Add
          </button>
        </div>
      ))}
    </Sheet>
  );
}

export function NewTeam() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const [name, setName] = useState('');
  const [short, setShort] = useState('');
  const [sport, setSport] = useState<SportId>(profile.sport);
  const [city, setCity] = useState(profile.city);
  const [colors, setColors] = useState<[string, string]>(TEAM_COLORS[0]);
  const [play, setPlay] = useState(profile.roles.includes('athlete'));
  const [error, setError] = useState('');
  const abbr = (short || name.replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3) || 'NEW').toUpperCase();

  function create() {
    if (name.trim().length < 3) return setError('Team names need at least 3 characters.');
    if (!city.trim()) return setError('Where is the team based?');
    const sp = SPORT_BY_ID[sport];
    const roster = play && profile.sports.includes(sport) ? [ME] : [];
    const id = s.createTeam({
      name: name.trim(),
      short: abbr,
      sport,
      city: city.trim(),
      country: profile.country,
      colors,
      roster,
      lineup: sp.formation.map(() => null),
      coachId: ME,
    });
    if (!profile.roles.includes('coach')) s.updateProfile({ roles: [...profile.roles, 'coach'] });
    s.showToast('Team created! Now add players.');
    nav(`/team/${id}`, { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="New team" />
      <div className="card row" style={{ marginBottom: 14 }}>
        <TeamBadge team={{ short: abbr, colors }} size={60} />
        <div>
          <h3>{name || 'Your team'}</h3>
          <div className="small muted">{SPORT_BY_ID[sport].emoji} {city || 'City'}</div>
        </div>
      </div>
      <Field label="Team name">
        <input className="input" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} placeholder="e.g. Eastside Eagles" />
      </Field>
      <Field label="Short name (3 letters)">
        <input className="input" value={short} maxLength={3} onChange={(e) => setShort(e.target.value.replace(/[^A-Za-z]/g, ''))} placeholder={abbr} />
      </Field>
      <Field label="Sport">
        <div className="chips">
          {SPORTS.map((x) => (
            <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => setSport(x.id)}>
              {x.emoji} {x.name}
            </button>
          ))}
        </div>
      </Field>
      <Field label="City">
        <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
      </Field>
      <Field label="Colours">
        <div className="chips">
          {TEAM_COLORS.map((c) => (
            <button
              key={c.join()}
              onClick={() => setColors(c)}
              aria-label={`Colours ${c.join(' and ')}`}
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                flexShrink: 0,
                background: `linear-gradient(135deg, ${c[0]} 55%, ${c[1]} 55%)`,
                outline: colors === c ? '3px solid var(--ink)' : 'none',
                outlineOffset: 2,
              }}
            />
          ))}
        </div>
      </Field>
      {profile.sports.includes(sport) && <Toggle on={play} onChange={setPlay} label="I'll play on this team too" />}
      {error && <div className="error" style={{ margin: '10px 0' }}>{error}</div>}
      <button className="btn grad block section" onClick={create}>
        Create team
      </button>
    </div>
  );
}
