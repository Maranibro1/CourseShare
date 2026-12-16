import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HighlightGrid } from '../components/Highlights';
import { IEdit, IGrid, ISettings, IShare } from '../components/Icons';
import { PlayerCard } from '../components/PlayerCard';
import { Avatar, Bar, Empty, Modal, Segmented, Sheet } from '../components/ui';
import { ATTRS, SPORT_BY_ID } from '../data/sports';
import { changeSummary } from '../lib/assess';
import { ago, compact, dateOnly, height, weight } from '../lib/format';
import { CARD_TIERS, levelProgress, overall, START_RATING } from '../lib/progress';
import { rankOf } from '../lib/rank';
import { renderCardImage, shareImage } from '../lib/share';
import { ME, nextSelfAssessment, roleOf, useApp } from '../lib/store';
import { ROLES } from '../lib/types';
import { useView } from '../lib/view';

export function Me() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const me = v.me!;
  const profile = s.profile!;
  const role = roleOf(profile);
  const roleInfo = ROLES.find((r) => r.id === role)!;
  const isAthlete = role === 'athlete';
  const [tab, setTab] = useState<'stats' | 'highlights' | 'about'>('stats');
  const [sharing, setSharing] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const rank = isAthlete ? rankOf(v.people, ME, { sport: profile.sport }) : 0;
  const lp = levelProgress(s.xp);
  const sport = SPORT_BY_ID[profile.sport];
  const others = Object.entries(s.directory).filter(([, d]) => d.profile);

  async function share() {
    setSharing(true);
    try {
      const blob = await renderCardImage(me, rank);
      const res = await shareImage(blob, `sports-app-card-${profile.username}.png`, `Check out my ${sport.name} player card on Sports App! @${profile.username}`);
      if (res === 'downloaded') s.showToast('Card image saved');
    } catch {
      s.showToast('Could not create the image');
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="screen">
      <div className="topbar">
        <h1 className="grow">{isAthlete ? 'My card' : 'Me'}</h1>
        <button className="icon-btn" aria-label="Everything" onClick={() => nav('/hub')}>
          <IGrid />
        </button>
        <button className="icon-btn" aria-label="Settings" onClick={() => nav('/settings')}>
          <ISettings />
        </button>
      </div>

      {isAthlete ? (
        <>
          <div style={{ width: '78%', maxWidth: 300, margin: '0 auto' }}>
            <PlayerCard p={me} rank={rank} />
          </div>
          <p className="tiny muted center" style={{ marginTop: 8 }}>
            Tap the card to flip it
          </p>
        </>
      ) : (
        <div className="card row" style={{ gap: 14 }}>
          <Avatar photo={profile.photo} spec={profile.avatar} size={72} />
          <div className="grow">
            <h2>{profile.name}</h2>
            <div className="small muted bold">@{profile.username}</div>
            <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <span className="tag">{roleInfo.emoji} {roleInfo.name}</span>
              <span className="tag" style={{ background: sport.color + '22' }}>{sport.emoji} {sport.name}</span>
            </div>
          </div>
        </div>
      )}

      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn light sm" onClick={() => nav('/edit-profile')}>
          <IEdit /> Edit
        </button>
        {isAthlete && (
          <button className="btn grad sm" onClick={() => void share()} disabled={sharing}>
            <IShare /> {sharing ? 'Creating…' : 'Share card'}
          </button>
        )}
      </div>

      <div className="grid3" style={{ gridTemplateColumns: 'repeat(4,1fr)', marginTop: 16 }}>
        <div className="stat center">
          <div className="v">{compact(me.followers)}</div>
          <div className="l">followers</div>
        </div>
        <div className="stat center">
          <div className="v">{s.following.length}</div>
          <div className="l">following</div>
        </div>
        <div className="stat center">
          <div className="v">{isAthlete ? (rank ? `#${rank}` : '—') : `Lv ${lp.level}`}</div>
          <div className="l">{isAthlete ? 'rank' : 'level'}</div>
        </div>
        <div className="stat center">
          <div className="v">{isAthlete ? me.games : role === 'referee' ? s.ratingsGiven.length : role === 'fan' ? s.tickets.length : s.myTeams.length}</div>
          <div className="l">{isAthlete ? 'games' : role === 'referee' ? 'rated' : role === 'fan' ? 'tickets' : 'teams'}</div>
        </div>
      </div>

      {isAthlete && <RatingCard />}

      <div className="card section">
        <div className="row between">
          <b>Level {lp.level}</b>
          <span className="small muted bold">
            {lp.into}/{lp.needed} XP · {s.xp.toLocaleString()} total
          </span>
        </div>
        <div style={{ margin: '10px 0 14px' }}>
          <Bar pct={lp.pct} />
        </div>
        <p className="tiny muted center" style={{ marginTop: 10 }}>
          XP and levels show how active you are. {isAthlete ? 'Your rating only changes through assessments.' : ''}
        </p>
      </div>

      {isAthlete && (
        <div className="btn-row section">
          <button className="btn soft sm" onClick={() => nav('/highlight-new')}>
            🎬 Highlight
          </button>
          <button className="btn soft sm" onClick={() => nav('/log-game')}>
            📊 Log game
          </button>
          <button className="btn soft sm" onClick={() => nav('/go-live')}>
            🔴 Record
          </button>
        </div>
      )}

      <div className="section">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { id: 'stats', label: 'Stats' },
            ...(isAthlete ? [{ id: 'highlights' as const, label: 'Highlights' }] : []),
            { id: 'about', label: 'About' },
          ]}
        />
      </div>

      {tab === 'stats' && (isAthlete ? <AthleteStats /> : <RoleStats />)}

      {tab === 'highlights' && isAthlete && (
        <div className="section">
          {s.highlights.length === 0 ? (
            <Empty emoji="🎬" title="No highlights yet" body="Upload clips of your best plays. Coaches watch them when you apply." action={<button className="btn grad sm" onClick={() => nav('/highlight-new')}>Upload a highlight</button>} />
          ) : (
            <HighlightGrid items={s.highlights} onDelete={s.removeHighlight} />
          )}
        </div>
      )}

      {tab === 'about' && (
        <div className="section">
          <div className="card stack-sm">
            <p>{profile.bio || <span className="muted">No bio yet. Add one in Edit.</span>}</p>
            <div className="list-item small">
              <span className="grow muted bold">Role</span>
              <span className="bold">{roleInfo.emoji} {roleInfo.name}</span>
            </div>
            <div className="list-item small">
              <span className="grow muted bold">Sport</span>
              <span className="bold">{sport.emoji} {sport.name}</span>
            </div>
            {isAthlete && (
              <>
                <div className="list-item small">
                  <span className="grow muted bold">Position</span>
                  <span className="bold">{sport.positions.find((p) => p.id === profile.position)?.name ?? profile.position}</span>
                </div>
                <div className="list-item small">
                  <span className="grow muted bold">Height · weight</span>
                  <span className="bold">
                    {height(profile.heightCm, s.settings.units)} · {weight(profile.weightKg, s.settings.units)}
                  </span>
                </div>
                <div className="list-item small">
                  <span className="grow muted bold">Strong side</span>
                  <span className="bold">{profile.dominant}</span>
                </div>
              </>
            )}
            <div className="list-item small">
              <span className="grow muted bold">From</span>
              <span className="bold">{profile.city}</span>
            </div>
            <div className="list-item small">
              <span className="grow muted bold">Joined</span>
              <span className="bold">{dateOnly(profile.createdAt)}</span>
            </div>
          </div>
        </div>
      )}

      <div className="card section stack-sm">
        <div className="row between">
          <h3>Accounts</h3>
          <span className="tiny muted bold">{others.length + 1} on this phone</span>
        </div>
        <button className="list-item tap" onClick={() => setAccountsOpen(true)} style={{ width: '100%', textAlign: 'left' }}>
          <Avatar photo={profile.photo} spec={profile.avatar} size={40} />
          <div className="grow">
            <b>{profile.name}</b>
            <div className="tiny muted">
              {roleInfo.emoji} {roleInfo.name} · {sport.emoji} {sport.name} · signed in
            </div>
          </div>
          <span className="small bold" style={{ color: 'var(--violet)' }}>Switch</span>
        </button>
        <div className="btn-row">
          <button className="btn soft sm" onClick={() => setAccountsOpen(true)}>
            ⇄ Switch account
          </button>
          <button className="btn danger sm" onClick={() => setConfirmLogout(true)}>
            Log out
          </button>
        </div>
      </div>

      <Sheet open={accountsOpen} onClose={() => setAccountsOpen(false)} title="Switch account">
        <p className="small muted" style={{ marginBottom: 10 }}>
          Each account has one role and one sport. Add an account for another role or sport.
        </p>
        <div className="stack-sm">
          {others.map(([id, d]) => {
            const p = d.profile!;
            const r = ROLES.find((x) => x.id === roleOf(p))!;
            return (
              <button
                key={id}
                className="list-item tap card flat"
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => {
                  setAccountsOpen(false);
                  s.switchAccount(id);
                  s.showToast(`Signed in as ${p.name}`);
                  nav('/', { replace: true });
                }}
              >
                <Avatar photo={p.photo} spec={p.avatar} size={40} />
                <div className="grow">
                  <b>{p.name}</b>
                  <div className="tiny muted">
                    {r.emoji} {r.name} · {SPORT_BY_ID[p.sport].emoji} {SPORT_BY_ID[p.sport].name} · @{p.username}
                  </div>
                </div>
                {roleOf(p) === 'athlete' && <span className="tag">{overall(d.attrs, p.sport)}</span>}
              </button>
            );
          })}
          {others.length === 0 && <p className="small muted">No other accounts on this phone yet.</p>}
        </div>
        <button
          className="btn grad block"
          style={{ marginTop: 14 }}
          onClick={() => {
            setAccountsOpen(false);
            s.logout();
            nav('/onboarding', { replace: true });
          }}
        >
          + Add a new account
        </button>
      </Sheet>

      <Modal open={confirmLogout} onClose={() => setConfirmLogout(false)}>
        <h2>Log out of {profile.name}?</h2>
        <p className="muted" style={{ margin: '8px 0 16px' }}>
          Your account stays saved on this phone. Pick it on the welcome screen to sign back in.
        </p>
        <div className="btn-row">
          <button className="btn soft" onClick={() => setConfirmLogout(false)}>
            Cancel
          </button>
          <button
            className="btn danger"
            onClick={() => {
              setConfirmLogout(false);
              s.logout();
              nav('/welcome', { replace: true });
            }}
          >
            Log out
          </button>
        </div>
      </Modal>
    </div>
  );
}

function RatingCard() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const ovr = overall(s.attrs, profile.sport);
  const next = nextSelfAssessment(s);
  const last = s.assessments[0];
  return (
    <div className="card section" style={{ background: 'linear-gradient(135deg,#14102E,#3B2A9E)', color: '#fff' }}>
      <div className="row between">
        <div>
          <div className="tiny bold" style={{ opacity: 0.7 }}>OVERALL RATING</div>
          <div className="display" style={{ fontSize: 44, lineHeight: 1 }}>{ovr}</div>
          <div className="tiny" style={{ opacity: 0.75 }}>
            {s.assessments.length ? `${s.assessments.length} assessment${s.assessments.length === 1 ? '' : 's'} · last ${ago(last.at)}` : `Everyone starts at ${START_RATING}`}
          </div>
        </div>
        <div className="stack-sm" style={{ alignItems: 'flex-end' }}>
          <button className="btn lime sm" onClick={() => nav('/assess')}>
            {next > Date.now() ? 'AI assessment' : 'Get rated'}
          </button>
          <span className="tiny" style={{ opacity: 0.7, maxWidth: 150, textAlign: 'right' }}>
            Or ask a certified referee on this phone to rate you
          </span>
        </div>
      </div>
      <div className="row between" style={{ marginTop: 12 }}>
        {CARD_TIERS.map((t) => (
          <div key={t.id} className="center" style={{ opacity: ovr >= t.from ? 1 : 0.4 }}>
            <div style={{ fontSize: 20 }}>{t.id === 'bronze' ? '🥉' : t.id === 'silver' ? '🥈' : t.id === 'gold' ? '🥇' : '💎'}</div>
            <div className="tiny bold">{t.name}</div>
            <div className="tiny" style={{ opacity: 0.7 }}>{t.from ? `${t.from}+` : 'start'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AthleteStats() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const sport = SPORT_BY_ID[profile.sport];
  const logs = s.gameLogs.filter((g) => g.sport === profile.sport);
  const w = logs.filter((g) => g.result === 'W').length;
  const d = logs.filter((g) => g.result === 'D').length;
  const l = logs.length - w - d;
  const totals: Record<string, number> = {};
  for (const st of sport.stats) totals[st.key] = logs.reduce((n, g) => n + (g.stats[st.key] ?? 0), 0);
  const scored = logs.reduce((n, g) => n + g.scoreFor, 0);
  const conceded = logs.reduce((n, g) => n + g.scoreAgainst, 0);
  const minutes = s.workouts.reduce((n, x) => n + x.minutes, 0);
  return (
    <div className="section">
      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h3>Record</h3>
          <span className="small muted bold">{logs.length ? `${Math.round((w / logs.length) * 100)}% wins` : 'No games yet'}</span>
        </div>
        <div className="grid3" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
          <div className="stat center tinted"><div className="v" style={{ color: 'var(--green, #12C26B)' }}>{w}</div><div className="l">wins</div></div>
          <div className="stat center tinted"><div className="v">{d}</div><div className="l">draws</div></div>
          <div className="stat center tinted"><div className="v" style={{ color: '#FF4F5E' }}>{l}</div><div className="l">losses</div></div>
        </div>
        <div className="row between small" style={{ marginTop: 10 }}>
          <span className="muted bold">Team score for · against</span>
          <b>{scored} · {conceded}</b>
        </div>
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h3>Season stats</h3>
          <span className="tiny muted bold">total · per game</span>
        </div>
        <div className="grid3">
          {sport.stats.map((st) => (
            <div key={st.key} className="stat center tinted">
              <div className="v">{totals[st.key]}</div>
              <div className="tiny bold muted">{logs.length ? (totals[st.key] / logs.length).toFixed(1) : '0.0'} / g</div>
              <div className="l">{st.name}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Attributes</h3>
        {ATTRS.map((a) => (
          <div key={a.key} style={{ marginBottom: 10 }}>
            <div className="row between small bold">
              <span>{a.name}</span>
              <span>{Math.round(s.attrs[a.key])}</span>
            </div>
            <Bar pct={s.attrs[a.key] / 99} />
          </div>
        ))}
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 6 }}>Rating history</h3>
        {s.assessments.length === 0 && <p className="small muted">No assessments yet. Your first one sets your real rating.</p>}
        {s.assessments.map((a) => (
          <div key={a.id} className="list-item">
            <span className="tag">{a.source === 'referee' ? '🟨 Ref' : a.source === 'claude' ? '✨ Claude' : '🤖 AI'}</span>
            <div className="grow">
              <b style={{ display: 'block' }}>
                {overall(a.before, a.sport)} → {overall(a.after, a.sport)} {a.byName ? `· ${a.byName}` : ''}
              </b>
              <span className="tiny muted">{dateOnly(a.at)} · {changeSummary(a.before, a.after)}</span>
              {a.note && <div className="tiny" style={{ marginTop: 2 }}>{a.note}</div>}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Training</h3>
        <div className="grid3">
          <div className="stat center tinted"><div className="v">{s.workouts.length}</div><div className="l">drills</div></div>
          <div className="stat center tinted"><div className="v">{minutes}</div><div className="l">minutes</div></div>
          <div className="stat center tinted"><div className="v">{s.streak.count}</div><div className="l">day streak</div></div>
        </div>
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 6 }}>
          <h3>Game log</h3>
          <Link to="/log-game" className="small bold" style={{ color: 'var(--violet)' }}>
            + Add
          </Link>
        </div>
        {logs.length === 0 && (
          <p className="small muted">
            No games logged yet. <button className="link" onClick={() => nav('/log-game')}>Log your first game</button>
          </p>
        )}
        {logs.map((g) => (
          <div key={g.id} className="list-item">
            <span className={`tag ${g.result === 'W' ? 'green' : g.result === 'L' ? 'red' : ''}`}>{g.result}</span>
            <div className="grow">
              <b className="ellipsis" style={{ display: 'block' }}>
                vs {g.opponent} · {g.scoreFor}–{g.scoreAgainst}
              </b>
              <span className="tiny muted">
                {dateOnly(g.at)} ·{' '}
                {Object.entries(g.stats)
                  .filter(([, n]) => n > 0)
                  .map(([k, n]) => `${n} ${sport.stats.find((x) => x.key === k)?.short ?? k}`)
                  .join(', ') || 'no stats'}
              </span>
            </div>
            {g.verified ? <span className="tag green">✓ Verified</span> : <span className="tag">Self-reported</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function RoleStats() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const role = roleOf(s.profile);
  const myGames = s.myGames;
  const played = myGames.filter((g) => g.homeScore !== undefined).length;
  if (role === 'referee') {
    const acc = s.refCalls.total ? Math.round((s.refCalls.correct / s.refCalls.total) * 100) : 0;
    return (
      <div className="section">
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Officiating</h3>
          <div className="grid3">
            <div className="stat center tinted"><div className="v">{s.certificates.length}</div><div className="l">certificates</div></div>
            <div className="stat center tinted"><div className="v">{s.ratingsGiven.length}</div><div className="l">players rated</div></div>
            <div className="stat center tinted"><div className="v">{acc}%</div><div className="l">call accuracy</div></div>
          </div>
          <div className="row between small" style={{ marginTop: 10 }}>
            <span className="muted bold">Practice calls</span>
            <b>{s.refCalls.correct}/{s.refCalls.total}</b>
          </div>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 6 }}>Certificates</h3>
          {s.certificates.length === 0 && <p className="small muted">Pass a course exam to earn one.</p>}
          {s.certificates.map((c) => (
            <button key={c.code} className="list-item tap" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav(`/referee/${c.sport}`)}>
              <span style={{ fontSize: 24 }}>🟨</span>
              <div className="grow">
                <b>{SPORT_BY_ID[c.sport].name} referee</b>
                <div className="tiny muted">{c.score}% · {dateOnly(c.at)} · {c.code}</div>
              </div>
              <span className="small bold" style={{ color: 'var(--violet)' }}>Download</span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (role === 'fan') {
    return (
      <div className="section">
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Fan stats</h3>
          <div className="grid3">
            <div className="stat center tinted"><div className="v">{s.tickets.length}</div><div className="l">tickets</div></div>
            <div className="stat center tinted"><div className="v">{s.orders.filter((o) => !o.sale).length}</div><div className="l">orders</div></div>
            <div className="stat center tinted"><div className="v">{s.liked.length}</div><div className="l">likes</div></div>
          </div>
        </div>
      </div>
    );
  }
  const appsIn = v.applications.filter((a) => s.myOpportunities.some((o) => o.id === a.opportunityId));
  return (
    <div className="section">
      <div className="card">
        <h3 style={{ marginBottom: 10 }}>{role === 'league' ? 'League stats' : 'Team stats'}</h3>
        <div className="grid3">
          <div className="stat center tinted"><div className="v">{role === 'league' ? s.myLeagues.length : s.myTeams.length}</div><div className="l">{role === 'league' ? 'leagues' : 'teams'}</div></div>
          <div className="stat center tinted"><div className="v">{myGames.length}</div><div className="l">games</div></div>
          <div className="stat center tinted"><div className="v">{played}</div><div className="l">results in</div></div>
          <div className="stat center tinted"><div className="v">{s.myOpportunities.length}</div><div className="l">opportunities</div></div>
          <div className="stat center tinted"><div className="v">{appsIn.length}</div><div className="l">applicants</div></div>
          <div className="stat center tinted"><div className="v">{s.myTeams.reduce((n, t) => n + t.roster.length, 0)}</div><div className="l">players</div></div>
        </div>
      </div>
    </div>
  );
}
