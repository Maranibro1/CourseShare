import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Empty, Field, Segmented, Sheet, Stepper, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, country, type SportId } from '../data/sports';
import { dateOnly, money, when } from '../lib/format';
import { TICKET_FEE, useApp } from '../lib/store';
import type { Game, League } from '../lib/types';
import { gameStatus, standings, teamById, useView } from '../lib/view';
import { TeamBadge } from './Teams';

const LEVELS: League['level'][] = ['Youth', 'Community', 'Amateur', 'Semi-pro'];

export function Leagues() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [sport, setSport] = useState<SportId | 'all'>(s.profile!.sport);
  const mine = v.leagues.filter((l) => l.mine);
  const list = v.leagues.filter((l) => !l.mine && (sport === 'all' || l.sport === sport));

  return (
    <div className="screen no-nav">
      <TopBar title="Leagues" right={<button className="btn grad sm" onClick={() => nav('/league-new')}>+ Create</button>} />
      {mine.length > 0 && (
        <>
          <div className="section-head">
            <h3>Leagues you run</h3>
          </div>
          <div className="stack-sm">{mine.map((l) => <LeagueRow key={l.id} l={l} />)}</div>
        </>
      )}
      <div className="section">
        <div className="chips">
          <button className={`chip${sport === 'all' ? ' on' : ''}`} onClick={() => setSport('all')}>All</button>
          {SPORTS.map((x) => (
            <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => setSport(x.id)}>
              {x.emoji} {x.name}
            </button>
          ))}
        </div>
        <div className="stack-sm">{list.map((l) => <LeagueRow key={l.id} l={l} />)}</div>
      </div>
    </div>
  );
}

function LeagueRow({ l }: { l: League }) {
  const v = useView();
  const leader = standings(l, v.games)[0];
  const lt = leader ? teamById(v, leader.teamId) : undefined;
  const sp = SPORT_BY_ID[l.sport];
  return (
    <Link to={`/league/${l.id}`} className="card tap row" style={{ padding: 12 }}>
      <span className="emoji-badge" style={{ background: sp.color, color: sp.ink }}>{sp.emoji}</span>
      <div className="grow">
        <b className="ellipsis" style={{ display: 'block' }}>{l.name}</b>
        <div className="tiny muted">
          {country(l.country).flag} {l.region} · {l.level} · {l.teamIds.length} teams
        </div>
        {lt && leader.played > 0 && <div className="tiny bold" style={{ color: 'var(--violet)' }}>🥇 {lt.name} · {leader.points} pts</div>}
      </div>
      {l.mine && <span className="tag">Yours</span>}
    </Link>
  );
}

type Tab = 'table' | 'fixtures' | 'results';

export function LeagueScreen() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [tab, setTab] = useState<Tab>('table');
  const [editing, setEditing] = useState<Game | null>(null);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const league = v.leagues.find((l) => l.id === id);
  if (!league) return <div className="screen no-nav"><TopBar title="League" /><Empty emoji="🤷" title="League not found" /></div>;

  const sp = SPORT_BY_ID[league.sport];
  const games = v.games.filter((g) => g.leagueId === league.id);
  const table = standings(league, v.games);
  const now = Date.now();
  const played = games.filter((g) => g.homeScore !== undefined).sort((a, b) => b.at - a.at);
  const upcoming = games.filter((g) => g.homeScore === undefined).sort((a, b) => a.at - b.at);
  const noDraws = league.sport === 'basketball' || league.sport === 'tennis' || league.sport === 'volleyball';

  function openResult(g: Game) {
    setEditing(g);
    setScore([g.homeScore ?? 0, g.awayScore ?? 0]);
  }

  return (
    <div className="screen no-nav">
      <TopBar title={league.name} sub={`${sp.emoji} ${sp.name} · ${league.level} · ${league.season}`} />
      <div className="hero" style={{ background: `linear-gradient(135deg, ${sp.color}, #14102E)` }}>
        <div className="row between">
          <div>
            <div className="small bold" style={{ opacity: 0.85 }}>{country(league.country).flag} {league.region}</div>
            <h2 style={{ marginTop: 2 }}>{league.name}</h2>
            <div className="small" style={{ opacity: 0.85 }}>
              {league.teamIds.length} teams · {played.length}/{games.length} games played
            </div>
          </div>
          <div style={{ fontSize: 46 }}>🏆</div>
        </div>
        {upcoming[0] && (
          <button className="btn light sm" style={{ marginTop: 12 }} onClick={() => nav(`/game/${upcoming[0].id}`)}>
            🎟️ Next game: {dateOnly(upcoming[0].at)}
          </button>
        )}
      </div>

      <div className="section">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { id: 'table', label: 'Table' },
            { id: 'fixtures', label: `Fixtures (${upcoming.length})` },
            { id: 'results', label: `Results (${played.length})` },
          ]}
        />
      </div>

      {tab === 'table' && (
        <div className="card" style={{ padding: 10, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr className="tiny muted" style={{ textAlign: 'center' }}>
                <th style={{ textAlign: 'left', padding: 6 }}>#</th>
                <th style={{ textAlign: 'left' }}>Team</th>
                <th>P</th>
                <th>W</th>
                {!noDraws && <th>D</th>}
                <th>L</th>
                <th>+/-</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {table.map((r, i) => {
                const t = teamById(v, r.teamId);
                if (!t) return null;
                return (
                  <tr key={r.teamId} style={{ textAlign: 'center', borderTop: '1px solid var(--line)', fontWeight: t.mine || t.roster.includes('me') ? 900 : 600 }}>
                    <td style={{ textAlign: 'left', padding: '8px 6px' }}>{i + 1}</td>
                    <td style={{ textAlign: 'left' }}>
                      <Link to={`/team/${t.id}`} className="row" style={{ gap: 8 }}>
                        <TeamBadge team={t} size={26} />
                        <span className="ellipsis" style={{ maxWidth: 130 }}>{t.name}</span>
                      </Link>
                    </td>
                    <td>{r.played}</td>
                    <td>{r.won}</td>
                    {!noDraws && <td>{r.drawn}</td>}
                    <td>{r.lost}</td>
                    <td>{r.pf - r.pa > 0 ? '+' : ''}{r.pf - r.pa}</td>
                    <td className="bold">{r.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="tiny muted" style={{ marginTop: 8 }}>3 points for a win, 1 for a draw. Ties broken by score difference.</p>
        </div>
      )}

      {(tab === 'fixtures' || tab === 'results') && (
        <div className="stack-sm">
          {(tab === 'fixtures' ? upcoming : played).length === 0 && <Empty emoji="📅" title={tab === 'fixtures' ? 'No games left to play' : 'No results yet'} />}
          {(tab === 'fixtures' ? upcoming : played).map((g) => {
            const home = teamById(v, g.homeId);
            const away = teamById(v, g.awayId);
            const st = gameStatus(g, now);
            const canRecord = league.mine && g.at <= now;
            return (
              <div key={g.id} className="card" style={{ padding: 12 }}>
                <Link to={`/game/${g.id}`} className="row">
                  <div className="grow stack-sm">
                    <div className="row" style={{ gap: 8 }}>
                      {home && <TeamBadge team={home} size={26} />}
                      <b className="grow ellipsis">{home?.name}</b>
                      {g.homeScore !== undefined && <b className="display">{g.homeScore}</b>}
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      {away && <TeamBadge team={away} size={26} />}
                      <b className="grow ellipsis">{away?.name}</b>
                      {g.awayScore !== undefined && <b className="display">{g.awayScore}</b>}
                    </div>
                  </div>
                </Link>
                <div className="row between" style={{ marginTop: 8 }}>
                  <span className="tiny muted">{when(g.at)} · {g.venue}{g.price ? ` · from ${money(g.price)}` : ''}</span>
                  {st === 'live' && g.homeScore === undefined ? <span className="tag live">LIVE</span> : null}
                </div>
                {canRecord && (
                  <button className="btn soft sm block" style={{ marginTop: 8 }} onClick={() => openResult(g)}>
                    {g.homeScore === undefined ? 'Enter result' : 'Edit result'}
                  </button>
                )}
              </div>
            );
          })}
          {league.mine && upcoming.some((g) => g.at > now) && tab === 'fixtures' && (
            <p className="tiny muted center">You can enter results once a game's start time has passed.</p>
          )}
        </div>
      )}

      {league.mine && (
        <button
          className="btn danger block section"
          onClick={() => {
            if (!confirm(`Delete ${league.name} and all its games?`)) return;
            s.deleteLeague(league.id);
            nav('/leagues', { replace: true });
          }}
        >
          Delete league
        </button>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Final score">
        {editing && (
          <>
            {[editing.homeId, editing.awayId].map((tid, i) => (
              <div key={tid} className="list-item">
                <b className="grow">{teamById(v, tid)?.name}</b>
                <Stepper value={score[i]} onChange={(n) => setScore(i === 0 ? [n, score[1]] : [score[0], n])} max={300} />
              </div>
            ))}
            {noDraws && score[0] === score[1] && <div className="error" style={{ marginTop: 8 }}>{sp.name} games can't end in a draw.</div>}
            <button
              className="btn grad block"
              style={{ marginTop: 12 }}
              disabled={noDraws && score[0] === score[1]}
              onClick={() => {
                s.recordResult(editing.id, score[0], score[1]);
                setEditing(null);
                s.showToast('Result saved. Table updated.');
              }}
            >
              Save result
            </button>
          </>
        )}
      </Sheet>
    </div>
  );
}

export function NewLeague() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const [name, setName] = useState('');
  const [sport, setSport] = useState<SportId>(profile.sport);
  const [level, setLevel] = useState<League['level']>('Community');
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [start, setStart] = useState(() => {
    const d = new Date(Date.now() + 7 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [time, setTime] = useState('15:00');
  const [venueCity, setVenueCity] = useState(profile.city);
  const [price, setPrice] = useState(5);
  const [error, setError] = useState('');
  const pool = v.teams.filter((t) => t.sport === sport && !t.leagueId);
  const gamesCount = (teamIds.length * (teamIds.length - 1)) / 2;

  function toggle(id: string) {
    setTeamIds(teamIds.includes(id) ? teamIds.filter((x) => x !== id) : teamIds.length >= 10 ? teamIds : [...teamIds, id]);
  }

  function create() {
    if (name.trim().length < 3) return setError('Give the league a name.');
    if (teamIds.length < 3) return setError('Pick at least 3 teams.');
    const startAt = new Date(`${start}T${time}:00`).getTime();
    if (!Number.isFinite(startAt)) return setError('Pick a start date.');
    const year = new Date(startAt).getFullYear();
    const id = s.createLeague(
      { name: name.trim(), sport, region: venueCity.trim() || profile.city, country: profile.country, level, teamIds, season: String(year) },
      { start: startAt, venueCity: venueCity.trim() || profile.city, price },
    );
    if (!profile.roles.includes('league')) s.updateProfile({ roles: [...profile.roles, 'league'] });
    s.showToast(`League created with ${gamesCount} games`);
    nav(`/league/${id}`, { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Create a league" sub="Round-robin: every team plays every other team once" />
      <Field label="League name">
        <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. City Summer League" />
      </Field>
      <Field label="Sport">
        <div className="chips">
          {SPORTS.map((x) => (
            <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => { setSport(x.id); setTeamIds([]); }}>
              {x.emoji} {x.name}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Level">
        <div className="chips">
          {LEVELS.map((l) => (
            <button key={l} className={`chip${level === l ? ' on' : ''}`} onClick={() => setLevel(l)}>{l}</button>
          ))}
        </div>
      </Field>
      <Field label={`Teams (${teamIds.length} picked, 3–10)`}>
        {pool.length === 0 ? (
          <div className="card small muted">
            No free {SPORT_BY_ID[sport].name} teams. <Link to="/team-new" style={{ color: 'var(--violet)', fontWeight: 800 }}>Create a team</Link> first.
          </div>
        ) : (
          <div className="card" style={{ padding: '4px 12px' }}>
            {pool.map((t) => (
              <button key={t.id} className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => toggle(t.id)}>
                <TeamBadge team={t} size={34} />
                <span className="grow">
                  <b>{t.name}</b>
                  <div className="tiny muted">{t.city}{t.mine ? ' · your team' : ''}</div>
                </span>
                <span className={`check${teamIds.includes(t.id) ? ' on' : ''}`}>{teamIds.includes(t.id) ? '✓' : ''}</span>
              </button>
            ))}
          </div>
        )}
      </Field>
      <div className="grid2">
        <Field label="First game">
          <input className="input" type="date" value={start} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Kick-off">
          <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label="Venue city">
        <input className="input" value={venueCity} onChange={(e) => setVenueCity(e.target.value)} />
      </Field>
      <Field label="Ticket price (0 = free entry)">
        <Stepper value={price} onChange={setPrice} max={200} />
      </Field>
      {teamIds.length >= 3 && (
        <p className="small muted">
          {gamesCount} games, one every 3 days. Tickets go on sale automatically and the app keeps a {TICKET_FEE * 100}% booking fee.
        </p>
      )}
      {error && <div className="error" style={{ margin: '10px 0' }}>{error}</div>}
      <button className="btn grad block section" onClick={create}>
        Create league
      </button>
    </div>
  );
}
