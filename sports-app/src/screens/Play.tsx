import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IChevron } from '../components/Icons';
import { Avatar, Empty, Segmented } from '../components/ui';
import { SPORT_BY_ID, country } from '../data/sports';
import { dateOnly, when } from '../lib/format';
import { ageFrom } from '../lib/progress';
import { myRating, useApp } from '../lib/store';
import type { Application, Opportunity, OpportunityKind } from '../lib/types';
import { personById, teamById, useView } from '../lib/view';

type Tab = 'discover' | 'applied' | 'requests' | 'mine';

export const KIND_INFO: Record<OpportunityKind, { label: string; emoji: string; color: string }> = {
  tryout: { label: 'Tryout', emoji: '🎯', color: '#6C4BFF' },
  club: { label: 'Club', emoji: '🏟️', color: '#12C26B' },
  game: { label: 'Game', emoji: '⚡', color: '#FF7A1A' },
  draft: { label: 'Draft', emoji: '📜', color: '#FF4FA3' },
  camp: { label: 'Camp', emoji: '⛺', color: '#2F80FF' },
};

export function statusTag(a: Application) {
  switch (a.status) {
    case 'sent':
      return <span className="tag">Sent</span>;
    case 'viewed':
      return <span className="tag orange">Viewed 👀</span>;
    case 'accepted':
      return <span className="tag green">Accepted ✓</span>;
    case 'declined':
      return <span className="tag red">Not this time</span>;
  }
}

export function eligibility(o: Opportunity, rating: number, age: number, position: string) {
  const issues: string[] = [];
  if (rating < o.minRating) issues.push(`Rating ${o.minRating}+`);
  if (age < o.ageMin || age > o.ageMax) issues.push(`Ages ${o.ageMin}–${o.ageMax}`);
  if (o.positions.length && !o.positions.includes(position)) issues.push(`Wants ${o.positions.join('/')}`);
  return issues;
}

export function Play() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'discover';
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const rating = myRating(s);
  const age = ageFrom(profile.birthDate);
  const [kind, setKind] = useState<OpportunityKind | 'all'>('all');
  const [allSports, setAllSports] = useState(false);
  const isOrganiser = profile.roles.some((r) => r === 'coach' || r === 'club' || r === 'league');

  const opps = useMemo(
    () =>
      v.opportunities
        .filter((o) => !o.mine)
        .filter((o) => allSports || profile.sports.includes(o.sport))
        .filter((o) => kind === 'all' || o.kind === kind)
        .sort((a, b) => a.at - b.at),
    [v.opportunities, allSports, kind, profile.sports],
  );

  const incoming = s.requests.filter((r) => r.direction === 'in');
  const outgoing = s.requests.filter((r) => r.direction === 'out');
  const pendingIn = incoming.filter((r) => r.status === 'pending').length;

  return (
    <div className="screen">
      <div className="topbar">
        <h1 className="grow">Play</h1>
        {isOrganiser && (
          <button className="btn soft sm" onClick={() => nav('/opportunity-new')}>
            + Post
          </button>
        )}
      </div>

      <Link to="/player-mode" className="hero warm" style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
        <div style={{ fontSize: 38 }}>🎮</div>
        <div className="grow">
          <h3>Player mode</h3>
          <div className="small" style={{ opacity: 0.92 }}>
            Your lineups, next games and tryouts in one game-style view
          </div>
        </div>
        <IChevron width={22} height={22} />
      </Link>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { id: 'discover', label: 'Discover' },
          { id: 'applied', label: `Applied${s.applications.length ? ` (${s.applications.length})` : ''}` },
          { id: 'requests', label: `Requests${pendingIn ? ` (${pendingIn})` : ''}` },
          ...(isOrganiser ? [{ id: 'mine' as Tab, label: 'Posted' }] : []),
        ]}
      />

      {tab === 'discover' && (
        <div className="section">
          <div className="chips">
            <button className={`chip${kind === 'all' ? ' on' : ''}`} onClick={() => setKind('all')}>
              All
            </button>
            {(Object.keys(KIND_INFO) as OpportunityKind[]).map((k) => (
              <button key={k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
                {KIND_INFO[k].emoji} {KIND_INFO[k].label}s
              </button>
            ))}
          </div>
          <div className="row between small" style={{ margin: '4px 2px 10px' }}>
            <span className="muted bold">{opps.length} open · your rating {rating}</span>
            <button className="bold" style={{ color: 'var(--violet)' }} onClick={() => setAllSports(!allSports)}>
              {allSports ? 'My sports only' : 'All sports'}
            </button>
          </div>
          {opps.length === 0 && <Empty emoji="🔍" title="Nothing here yet" body="Try another filter or all sports." />}
          <div className="stack-sm">
            {opps.map((o) => {
              const issues = eligibility(o, rating, age, profile.position);
              const app = s.applications.find((a) => a.opportunityId === o.id);
              const k = KIND_INFO[o.kind];
              return (
                <Link key={o.id} to={`/opportunity/${o.id}`} className="card tap" style={{ padding: 14 }}>
                  <div className="row top">
                    <div className="emoji-badge" style={{ background: k.color + '1f' }}>
                      {k.emoji}
                    </div>
                    <div className="grow">
                      <div className="row between">
                        <span className="tag" style={{ background: k.color + '1f', color: k.color }}>
                          {k.label}
                        </span>
                        {app ? statusTag(app) : issues.length === 0 ? <span className="tag green">You qualify</span> : <span className="tag orange">{issues[0]}</span>}
                      </div>
                      <b style={{ display: 'block', marginTop: 6 }}>{o.title}</b>
                      <div className="small muted">
                        {SPORT_BY_ID[o.sport].emoji} {o.org} · {country(o.country).flag} {o.city}
                      </div>
                      <div className="small muted">
                        📅 {dateOnly(o.at)} · {o.spots} spot{o.spots === 1 ? '' : 's'}
                        {o.minRating ? ` · ${o.minRating}+ OVR` : ' · all levels'}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'applied' && (
        <div className="section">
          {s.applications.length === 0 ? (
            <Empty emoji="🃏" title="No applications yet" body="Apply with your card in one tap from Discover." action={<button className="btn grad sm" onClick={() => setTab('discover')}>Find opportunities</button>} />
          ) : (
            <div className="stack-sm">
              {s.applications.map((a) => {
                const o = v.opportunities.find((x) => x.id === a.opportunityId);
                if (!o) return null;
                return (
                  <Link key={a.id} to={`/opportunity/${o.id}`} className="card tap row">
                    <div className="emoji-badge">{KIND_INFO[o.kind].emoji}</div>
                    <div className="grow">
                      <b className="ellipsis" style={{ display: 'block' }}>
                        {o.title}
                      </b>
                      <div className="small muted">Applied {dateOnly(a.at)} with a {a.ratingAtApply} card</div>
                    </div>
                    {statusTag(a)}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'requests' && (
        <div className="section">
          <h3 style={{ marginBottom: 10 }}>Coaches asking you to play</h3>
          {incoming.length === 0 && <div className="card small muted center">No game requests yet. Coaches find you through your card: keep training and posting highlights.</div>}
          <div className="stack-sm">
            {incoming.map((r) => {
              const coach = personById(v, r.personId);
              const past = r.at < Date.now();
              return (
                <div key={r.id} className="card">
                  <div className="row">
                    {coach && <Avatar photo={coach.photo} spec={coach.avatar} size={44} />}
                    <div className="grow">
                      <b>{r.teamName}</b>
                      <div className="small muted">
                        {coach?.name} · Coach
                      </div>
                    </div>
                    {r.status === 'accepted' ? <span className="tag green">Going</span> : r.status === 'declined' ? <span className="tag red">Declined</span> : <span className="tag orange">New</span>}
                  </div>
                  <p className="small" style={{ margin: '10px 0' }}>
                    {r.message}
                  </p>
                  <div className="small muted">
                    📅 {when(r.at)} · 📍 {r.venue}
                  </div>
                  {r.status === 'pending' && (
                    <div className="btn-row" style={{ marginTop: 12 }}>
                      <button className="btn danger sm" onClick={() => s.respondRequest(r.id, false)}>
                        Decline
                      </button>
                      <button className="btn grad sm" onClick={() => { s.respondRequest(r.id, true); s.showToast('Game added to your schedule ✅'); }}>
                        Accept
                      </button>
                    </div>
                  )}
                  {r.status === 'accepted' && past && !r.logged && (
                    <button className="btn lime sm block" style={{ marginTop: 12 }} onClick={() => nav(`/log-game?request=${r.id}`)}>
                      📊 Log your stats from this game
                    </button>
                  )}
                  {r.status === 'accepted' && !past && (
                    <button className="btn soft sm block" style={{ marginTop: 12 }} onClick={() => nav(`/chat/${r.personId}`)}>
                      Message coach
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {outgoing.length > 0 && (
            <>
              <h3 style={{ margin: '20px 0 10px' }}>Requests you sent</h3>
              <div className="stack-sm">
                {outgoing.map((r) => {
                  const p = personById(v, r.personId);
                  return (
                    <Link key={r.id} to={`/player/${r.personId}`} className="card tap row">
                      {p && <Avatar photo={p.photo} spec={p.avatar} size={40} />}
                      <div className="grow">
                        <b className="ellipsis" style={{ display: 'block' }}>
                          {p?.name}
                        </b>
                        <div className="small muted">
                          {r.teamName} · {when(r.at)}
                        </div>
                      </div>
                      {r.status === 'accepted' ? <span className="tag green">Accepted</span> : r.status === 'declined' ? <span className="tag red">Declined</span> : <span className="tag">Waiting</span>}
                    </Link>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'mine' && (
        <div className="section">
          {s.myOpportunities.length === 0 ? (
            <Empty emoji="📣" title="Recruit players" body="Post a tryout, club spot, game or camp. Athletes apply with their cards." action={<button className="btn grad sm" onClick={() => nav('/opportunity-new')}>Post an opportunity</button>} />
          ) : (
            <div className="stack-sm">
              {s.myOpportunities.map((o) => (
                <Link key={o.id} to={`/opportunity/${o.id}`} className="card tap row">
                  <div className="emoji-badge">{KIND_INFO[o.kind].emoji}</div>
                  <div className="grow">
                    <b className="ellipsis" style={{ display: 'block' }}>
                      {o.title}
                    </b>
                    <div className="small muted">
                      {dateOnly(o.at)} · {v.applications.filter((a) => a.opportunityId === o.id).length} applicants
                    </div>
                  </div>
                  <IChevron className="chev" />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {s.joinedTeams.length > 0 && tab === 'discover' && (
        <div className="section">
          <h3 style={{ marginBottom: 10 }}>Your teams</h3>
          {s.joinedTeams.map((id) => {
            const t = teamById(v, id);
            if (!t) return null;
            return (
              <Link key={id} to={`/team/${id}`} className="card tap row">
                <div className="emoji-badge" style={{ background: t.colors[0], color: t.colors[1] }}>
                  {SPORT_BY_ID[t.sport].emoji}
                </div>
                <div className="grow">
                  <b>{t.name}</b>
                  <div className="small muted">Lineup, updates and games</div>
                </div>
                <IChevron className="chev" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
