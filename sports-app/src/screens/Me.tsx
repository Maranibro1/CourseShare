import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HighlightGrid } from '../components/Highlights';
import { IEdit, IGrid, ISettings, IShare } from '../components/Icons';
import { PlayerCard } from '../components/PlayerCard';
import { Bar, Empty, Segmented } from '../components/ui';
import { ATTRS, SPORT_BY_ID } from '../data/sports';
import { compact, dateOnly, height, weight } from '../lib/format';
import { TIERS, levelProgress, tierForLevel } from '../lib/progress';
import { rankOf } from '../lib/rank';
import { renderCardImage, shareImage } from '../lib/share';
import { ME, useApp } from '../lib/store';
import { ROLES } from '../lib/types';
import { useView } from '../lib/view';

export function Me() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const me = v.me!;
  const profile = s.profile!;
  const [tab, setTab] = useState<'highlights' | 'stats' | 'about'>('highlights');
  const [sharing, setSharing] = useState(false);
  const rank = rankOf(v.people, ME, { sport: profile.sport });
  const lp = levelProgress(s.xp);
  const tier = tierForLevel(lp.level);
  const sport = SPORT_BY_ID[profile.sport];
  const logs = s.gameLogs.filter((g) => g.sport === profile.sport);
  const wins = logs.filter((g) => g.result === 'W').length;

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
        <h1 className="grow">My card</h1>
        <button className="icon-btn" aria-label="Everything" onClick={() => nav('/hub')}>
          <IGrid />
        </button>
        <button className="icon-btn" aria-label="Settings" onClick={() => nav('/settings')}>
          <ISettings />
        </button>
      </div>

      <div style={{ width: '76%', margin: '0 auto' }}>
        <PlayerCard p={me} rank={rank} />
      </div>
      <p className="tiny muted center" style={{ marginTop: 8 }}>
        Tap the card to flip it
      </p>

      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn light sm" onClick={() => nav('/edit-profile')}>
          <IEdit /> Edit
        </button>
        <button className="btn grad sm" onClick={() => void share()} disabled={sharing}>
          <IShare /> {sharing ? 'Creating…' : 'Share card'}
        </button>
      </div>

      <div className="grid3" style={{ gridTemplateColumns: 'repeat(4,1fr)', marginTop: 16 }}>
        <div className="stat center">
          <div className="v">{compact(s.followers)}</div>
          <div className="l">followers</div>
        </div>
        <div className="stat center">
          <div className="v">{s.following.length}</div>
          <div className="l">following</div>
        </div>
        <div className="stat center">
          <div className="v">{rank ? `#${rank}` : '—'}</div>
          <div className="l">rank</div>
        </div>
        <div className="stat center">
          <div className="v">{logs.length}</div>
          <div className="l">games</div>
        </div>
      </div>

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
        <div className="row between">
          {TIERS.map((t) => (
            <div key={t.id} className="center" style={{ opacity: lp.level >= t.from ? 1 : 0.4 }}>
              <div style={{ fontSize: 22 }}>{t.id === 'bronze' ? '🥉' : t.id === 'silver' ? '🥈' : t.id === 'gold' ? '🥇' : '💎'}</div>
              <div className="tiny bold">{t.name}</div>
              <div className="tiny muted">Lv {t.from}</div>
            </div>
          ))}
        </div>
        {tier !== 'elite' && <p className="tiny muted center" style={{ marginTop: 10 }}>Finish workouts and log games to earn XP.</p>}
      </div>

      <div className="btn-row section">
        <button className="btn soft sm" onClick={() => nav('/highlight-new')}>
          🎬 Highlight
        </button>
        <button className="btn soft sm" onClick={() => nav('/log-game')}>
          📊 Log game
        </button>
        <button className="btn soft sm" onClick={() => nav('/go-live')}>
          🔴 Go live
        </button>
      </div>

      <div className="section">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { id: 'highlights', label: 'Highlights' },
            { id: 'stats', label: 'Stats' },
            { id: 'about', label: 'About' },
          ]}
        />
      </div>

      {tab === 'highlights' && (
        <div className="section">
          {s.highlights.length === 0 ? (
            <Empty emoji="🎬" title="No highlights yet" body="Upload clips of your best plays. Coaches watch them when you apply." action={<button className="btn grad sm" onClick={() => nav('/highlight-new')}>Upload a highlight</button>} />
          ) : (
            <HighlightGrid items={s.highlights} onDelete={s.removeHighlight} />
          )}
        </div>
      )}

      {tab === 'stats' && (
        <div className="section">
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Attributes</h3>
            {ATTRS.map((a) => (
              <div key={a.key} style={{ marginBottom: 10 }}>
                <div className="row between small bold">
                  <span>{a.name}</span>
                  <span>{s.attrs[a.key].toFixed(1)}</span>
                </div>
                <Bar pct={s.attrs[a.key] / 99} />
              </div>
            ))}
          </div>
          <div className="card">
            <div className="row between" style={{ marginBottom: 10 }}>
              <h3>Season stats</h3>
              <span className="small muted bold">
                {wins}W · {logs.length - wins}L/D
              </span>
            </div>
            <div className="grid3">
              {sport.stats.map((st) => (
                <div key={st.key} className="stat center" style={{ boxShadow: 'none', background: '#f5f3ff' }}>
                  <div className="v">{me.totals[st.key] ?? 0}</div>
                  <div className="l">{st.name}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="row between" style={{ marginBottom: 6 }}>
              <h3>Game log</h3>
              <Link to="/log-game" className="small bold" style={{ color: 'var(--violet)' }}>
                + Add
              </Link>
            </div>
            {s.gameLogs.length === 0 && <p className="small muted">No games logged yet.</p>}
            {s.gameLogs.map((g) => (
              <div key={g.id} className="list-item">
                <span className={`tag ${g.result === 'W' ? 'green' : g.result === 'L' ? 'red' : ''}`}>{g.result}</span>
                <div className="grow">
                  <b className="ellipsis" style={{ display: 'block' }}>
                    {SPORT_BY_ID[g.sport].emoji} vs {g.opponent} · {g.scoreFor}–{g.scoreAgainst}
                  </b>
                  <span className="tiny muted">
                    {dateOnly(g.at)} ·{' '}
                    {Object.entries(g.stats)
                      .filter(([, n]) => n > 0)
                      .map(([k, n]) => `${n} ${SPORT_BY_ID[g.sport].stats.find((x) => x.key === k)?.short ?? k}`)
                      .join(', ') || 'no stats'}
                  </span>
                </div>
                {g.verified ? <span className="tag green">✓ Verified</span> : <span className="tag">Self-reported</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'about' && (
        <div className="section">
          <div className="card stack-sm">
            <p>{profile.bio || <span className="muted">No bio yet. Add one in Edit.</span>}</p>
            <div className="list-item small">
              <span className="grow muted bold">Roles</span>
              <span className="bold">{profile.roles.map((r) => ROLES.find((x) => x.id === r)?.emoji + ' ' + ROLES.find((x) => x.id === r)?.name).join(', ')}</span>
            </div>
            <div className="list-item small">
              <span className="grow muted bold">Sports</span>
              <span className="bold">{profile.sports.map((x) => SPORT_BY_ID[x].emoji).join(' ')}</span>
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
            <div className="list-item small">
              <span className="grow muted bold">From</span>
              <span className="bold">{profile.city}</span>
            </div>
            {s.certificates.length > 0 && (
              <div className="list-item small">
                <span className="grow muted bold">Referee</span>
                <span className="bold">{s.certificates.map((c) => `${SPORT_BY_ID[c.sport].emoji} Level ${c.level}`).join(', ')}</span>
              </div>
            )}
            {s.deals.filter((d) => d.status === 'active').length > 0 && (
              <div className="list-item small">
                <span className="grow muted bold">Sponsors</span>
                <span className="bold">{s.deals.filter((d) => d.status === 'active').length} active</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
