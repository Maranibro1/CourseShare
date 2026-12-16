import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FieldBackground } from '../components/Art';
import { PlayerCard } from '../components/PlayerCard';
import { IBack } from '../components/Icons';
import { drill } from '../data/drills';
import { ATTRS, SPORT_BY_ID, positionName } from '../data/sports';
import { countdown } from '../lib/format';
import { dayKey } from '../lib/plan';
import { XP, levelProgress, nextCardTier, cardTier, overall as ovrOf, tierName } from '../lib/progress';
import { rankOf } from '../lib/rank';
import { ME, useApp } from '../lib/store';
import { useView } from '../lib/view';

interface NextUp {
  at: number;
  title: string;
  sub: string;
  to: string;
  emoji: string;
}

export function PlayerMode() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const me = v.me!;
  const sp = SPORT_BY_ID[profile.sport];
  const lp = levelProgress(s.xp);
  const tier = cardTier(ovrOf(s.attrs, profile.sport));
  const nt = nextCardTier(ovrOf(s.attrs, profile.sport));
  const rank = rankOf(v.people, ME, { sport: profile.sport });
  const localRank = rankOf(v.people, ME, { sport: profile.sport, country: profile.country });
  const today = s.plan?.days.find((d) => d.date === dayKey(new Date()));
  const now = Date.now();

  const myTeam = v.teams.find((t) => t.sport === profile.sport && t.roster.includes(ME));
  const slotIndex = myTeam ? myTeam.lineup.indexOf(ME) : -1;

  const nextUp = useMemo(() => {
    const items: NextUp[] = [];
    for (const r of s.requests) {
      if (r.direction === 'in' && r.status === 'accepted' && r.at > now) items.push({ at: r.at, title: `Game for ${r.teamName}`, sub: r.venue, to: '/play?tab=requests', emoji: '⚡' });
    }
    for (const a of s.applications) {
      if (a.status !== 'accepted') continue;
      const o = v.opportunities.find((x) => x.id === a.opportunityId);
      if (o && o.at > now) items.push({ at: o.at, title: o.title, sub: o.org, to: `/opportunity/${o.id}`, emoji: '🎯' });
    }
    for (const t of s.tickets) if (t.at > now) items.push({ at: t.at, title: t.title, sub: `🎟️ ${t.tier} × ${t.qty}`, to: '/tickets?tab=mine', emoji: '🎟️' });
    if (myTeam) {
      const g = v.games.find((x) => (x.homeId === myTeam.id || x.awayId === myTeam.id) && x.at > now);
      if (g) items.push({ at: g.at, title: `${myTeam.name} game`, sub: g.venue, to: `/game/${g.id}`, emoji: sp.emoji });
    }
    return items.sort((a, b) => a.at - b.at).slice(0, 4);
  }, [s.requests, s.applications, s.tickets, v, myTeam, now, sp.emoji]);

  const quests = [
    ...(today && !today.rest
      ? today.drills.map((id) => ({ id, label: drill(id)?.name ?? id, done: Boolean(s.done[`${today.date}|${id}`]), to: `/drill/${id}?date=${today.date}`, xp: XP.drill(drill(id)?.minutes ?? 0, drill(id)?.intensity ?? 1) }))
      : []),
    { id: 'post', label: 'Post a highlight this week', done: s.highlights.some((h) => now - h.at < 7 * 86_400_000), to: '/highlight-new', xp: XP.highlight },
    { id: 'game', label: 'Log a game this week', done: s.gameLogs.some((g) => now - g.at < 7 * 86_400_000), to: '/log-game', xp: XP.game },
  ];

  return (
    <div className="screen no-nav" style={{ background: '#14102E', color: '#fff', minHeight: '100vh' }}>
      <div className="topbar">
        <button className="icon-btn" aria-label="Back" style={{ background: 'rgba(255,255,255,0.12)', color: '#fff' }} onClick={() => nav(-1)}>
          <IBack />
        </button>
      </div>
      <div className="center">
        <div className="tiny bold" style={{ letterSpacing: 3, color: 'var(--lime)' }}>PLAYER MODE</div>
        <h1 style={{ marginTop: 2 }}>{profile.name}</h1>
        <div className="small" style={{ opacity: 0.75 }}>
          {sp.emoji} {positionName(profile.sport, profile.position)} · {tierName(tier)} tier
        </div>
      </div>

      <div className="section" style={{ maxWidth: 340, margin: '0 auto' }}>
        <PlayerCard p={me} rank={rank} />
      </div>

      <div className="card section" style={{ background: 'rgba(255,255,255,0.08)', color: '#fff', boxShadow: 'none' }}>
        <div className="row between">
          <b>Level {lp.level}</b>
          <span className="small" style={{ opacity: 0.75 }}>{lp.into}/{lp.needed} XP</span>
        </div>
        <div className="bar light" style={{ marginTop: 8 }}><i style={{ width: `${Math.round(lp.pct * 100)}%` }} /></div>
        {nt && <div className="tiny" style={{ marginTop: 6, opacity: 0.75 }}>{nt.name} card at {nt.from} rating</div>}
        <div className="grid3" style={{ marginTop: 12 }}>
          {[
            { v: rank ? `#${rank}` : '–', l: 'World' },
            { v: localRank ? `#${localRank}` : '–', l: 'Country' },
            { v: String(s.streak.count), l: 'Day streak 🔥' },
          ].map((x) => (
            <div key={x.l} className="center">
              <div className="display" style={{ fontSize: 22, color: 'var(--lime)' }}>{x.v}</div>
              <div className="tiny" style={{ opacity: 0.7 }}>{x.l}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="section">
        <h3 style={{ marginBottom: 8 }}>⚔️ Quests</h3>
        <div className="stack-sm">
          {quests.map((q) => (
            <Link key={q.id} to={q.to} className="row" style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 12, opacity: q.done ? 0.6 : 1 }}>
              <span style={{ fontSize: 22 }}>{q.done ? '✅' : '🎯'}</span>
              <span className="grow bold small" style={{ textDecoration: q.done ? 'line-through' : 'none' }}>{q.label}</span>
              <span className="tag" style={{ background: 'var(--lime)', color: '#14102E' }}>+{q.xp} XP</span>
            </Link>
          ))}
          {today?.rest && <div className="small" style={{ opacity: 0.75 }}>Today is a rest day in your plan. Recovery is training too.</div>}
        </div>
      </div>

      <div className="section">
        <h3 style={{ marginBottom: 8 }}>📈 Attributes</h3>
        <div className="stack-sm">
          {ATTRS.map((a) => (
            <div key={a.key} className="row">
              <span className="small bold" style={{ width: 92 }}>{a.name}</span>
              <div className="bar light grow"><i style={{ width: `${Math.round(s.attrs[a.key])}%` }} /></div>
              <span className="display" style={{ width: 34, textAlign: 'right' }}>{Math.round(s.attrs[a.key])}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="section">
        <h3 style={{ marginBottom: 8 }}>🗓️ Next up</h3>
        {nextUp.length === 0 ? (
          <button className="btn lime block" onClick={() => nav('/play')}>Find a game or tryout</button>
        ) : (
          <div className="stack-sm">
            {nextUp.map((n, i) => (
              <Link key={i} to={n.to} className="row" style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 12 }}>
                <span style={{ fontSize: 24 }}>{n.emoji}</span>
                <span className="grow">
                  <b className="small">{n.title}</b>
                  <div className="tiny" style={{ opacity: 0.7 }}>{n.sub}</div>
                </span>
                <span className="tag" style={{ background: 'var(--pink)', color: '#fff' }}>in {countdown(n.at - now)}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {myTeam && (
        <div className="section">
          <h3 style={{ marginBottom: 8 }}>👥 {myTeam.name}</h3>
          <div className="field-graphic" style={{ maxWidth: 320, margin: '0 auto' }}>
            <FieldBackground sport={sp} />
            {sp.formation.map((f, i) => (
              <span
                key={i}
                className={`slot${i === slotIndex ? ' selected' : ''}`}
                style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }}
              >
                <span className="ava">{myTeam.lineup[i] === ME ? '⭐' : myTeam.lineup[i] ? '' : '·'}</span>
                <span className="nm">{myTeam.lineup[i] === ME ? 'YOU' : f.pos}</span>
              </span>
            ))}
          </div>
          <p className="tiny center" style={{ opacity: 0.7, marginTop: 6 }}>
            {slotIndex >= 0 ? `You start at ${positionName(profile.sport, sp.formation[slotIndex].pos)}.` : 'You are on the bench. Keep training to earn a start!'}
          </p>
          <button className="btn light block" style={{ marginTop: 8 }} onClick={() => nav(`/team/${myTeam.id}`)}>Team page</button>
        </div>
      )}

      <div className="btn-row section">
        <button className="btn grad" onClick={() => nav('/train')}>Train</button>
        <button className="btn lime" onClick={() => nav('/play')}>Compete</button>
      </div>
    </div>
  );
}
