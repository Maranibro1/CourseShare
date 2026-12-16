import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { PostCard } from '../components/Feed';
import { IMore } from '../components/Icons';
import { PlayerCard } from '../components/PlayerCard';
import { Avatar, Field, Sheet, TopBar } from '../components/ui';
import { SPORT_BY_ID, country, positionName } from '../data/sports';
import { compact } from '../lib/format';
import { rankOf } from '../lib/rank';
import { ME, useApp } from '../lib/store';
import { ROLES } from '../lib/types';
import { personById, teamById, useView } from '../lib/view';
import { canMessage } from './Messages';

export function PlayerProfile() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [requesting, setRequesting] = useState(false);
  const [menu, setMenu] = useState(false);
  const p = personById(v, id);
  const [teamName, setTeamName] = useState(s.myTeams.find((t) => p && t.sport === p.sport)?.name ?? '');
  const [date, setDate] = useState(() => new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10));
  const [time, setTime] = useState('15:00');
  const [venue, setVenue] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  if (id === ME) return <Navigate to="/me" replace />;
  if (!p) return <div className="screen no-nav"><TopBar title="Player" /><div className="empty">This profile isn’t available.</div></div>;

  const following = s.following.includes(p.id);
  const isAthlete = p.roles.includes('athlete');
  const rank = isAthlete ? rankOf(v.people, p.id, { sport: p.sport }) : undefined;
  const team = p.teamId ? teamById(v, p.teamId) : undefined;
  const posts = v.posts.filter((x) => x.authorId === p.id);
  const isCoach = s.profile!.roles.some((r) => r === 'coach' || r === 'club');
  const shortlisted = s.shortlist.includes(p.id);
  const allowed = canMessage(s, p);

  function sendRequest() {
    if (!p) return;
    if (teamName.trim().length < 2) return setError('Add your team name.');
    const at = new Date(`${date}T${time}`).getTime();
    if (!Number.isFinite(at) || at < Date.now()) return setError('Pick a time in the future.');
    if (venue.trim().length < 2) return setError('Add a venue.');
    s.sendGameRequest({
      personId: p.id,
      teamName: teamName.trim(),
      sport: p.sport,
      at,
      venue: venue.trim(),
      city: s.profile!.city,
      message: msg.trim() || `We'd like you to play for ${teamName.trim()}.`,
    });
    setRequesting(false);
    s.showToast(`Game request sent to ${p.name.split(' ')[0]}`);
  }

  return (
    <div className="screen no-nav">
      <TopBar
        title={p.name}
        sub={`@${p.username}`}
        right={
          <button className="icon-btn" aria-label="More" onClick={() => setMenu(true)}>
            <IMore width={20} height={20} />
          </button>
        }
      />
      {isAthlete ? (
        <div style={{ width: '76%', maxWidth: 300, margin: '0 auto' }}>
          <PlayerCard p={p} rank={rank} />
        </div>
      ) : (
        <div className="card row" style={{ gap: 14 }}>
          <Avatar photo={p.photo} spec={p.avatar} size={72} />
          <div className="grow">
            <h2>{p.name}</h2>
            <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <span className="tag">{ROLES.find((r) => r.id === p.roles[0])?.emoji} {ROLES.find((r) => r.id === p.roles[0])?.name}</span>
              <span className="tag">{SPORT_BY_ID[p.sport].emoji} {SPORT_BY_ID[p.sport].name}</span>
            </div>
          </div>
        </div>
      )}
      <div className="grid3" style={{ marginTop: 16 }}>
        <div className="stat center">
          <div className="v">{compact(p.followers)}</div>
          <div className="l">followers</div>
        </div>
        <div className="stat center">
          <div className="v">{rank ? `#${rank}` : '–'}</div>
          <div className="l">{SPORT_BY_ID[p.sport].name}</div>
        </div>
        <div className="stat center">
          <div className="v">{p.games}</div>
          <div className="l">games</div>
        </div>
      </div>

      <div className="btn-row" style={{ marginTop: 14 }}>
        <button className={`btn sm ${following ? 'soft' : 'grad'}`} onClick={() => s.toggleFollow(p.id)}>
          {following ? 'Following ✓' : 'Follow'}
        </button>
        <button
          className="btn light sm"
          onClick={() => (allowed ? nav(`/chat/${p.id}`) : s.showToast('Under-18 accounts can only message coaches, clubs and leagues'))}
        >
          Message
        </button>
      </div>
      {isAthlete && s.profile!.roles[0] === 'referee' && s.profile!.sport === p.sport && (
        <button className="btn grad block" style={{ marginTop: 10 }} onClick={() => nav(`/rate/${p.id}`)}>
          🟨 Rate this player
        </button>
      )}
      {isCoach && isAthlete && (
        <div className="btn-row" style={{ marginTop: 10 }}>
          <button className="btn soft sm" onClick={() => s.toggleShortlist(p.id)}>
            {shortlisted ? '★ Shortlisted' : '☆ Shortlist'}
          </button>
          <button className="btn warm sm" onClick={() => setRequesting(true)}>
            📬 Game request
          </button>
        </div>
      )}

      <div className="card section stack-sm">
        <p>{p.bio}</p>
        <div className="list-item small">
          <span className="grow muted bold">Role</span>
          <span className="bold">{p.roles.map((r) => ROLES.find((x) => x.id === r)?.name).join(', ')}</span>
        </div>
        <div className="list-item small">
          <span className="grow muted bold">Position</span>
          <span className="bold">{positionName(p.sport, p.position)}</span>
        </div>
        <div className="list-item small">
          <span className="grow muted bold">From</span>
          <span className="bold">
            {country(p.country).flag} {p.city}, {country(p.country).name}
          </span>
        </div>
        {team && (
          <button className="list-item small" style={{ width: '100%' }} onClick={() => nav(`/team/${team.id}`)}>
            <span className="grow muted bold" style={{ textAlign: 'left' }}>
              Team
            </span>
            <span className="bold" style={{ color: 'var(--violet)' }}>
              {team.name} ›
            </span>
          </button>
        )}
      </div>

      {posts.length > 0 && (
        <div className="section">
          <h3 style={{ marginBottom: 10 }}>Posts</h3>
          {posts.map((x) => (
            <PostCard key={x.id} post={x} author={p} />
          ))}
        </div>
      )}

      <Sheet open={requesting} onClose={() => setRequesting(false)} title={`Ask ${p.name.split(' ')[0]} to play`}>
        <Field label="Your team">
          <input className="input" value={teamName} onChange={(e) => setTeamName(e.target.value)} list="my-teams" />
          <datalist id="my-teams">
            {s.myTeams.map((t) => (
              <option key={t.id} value={t.name} />
            ))}
          </datalist>
        </Field>
        <div className="grid2">
          <Field label="Date">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Time">
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Venue">
          <input className="input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. City Sports Ground" />
        </Field>
        <Field label="Message">
          <textarea className="input" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Tell them about the game" />
        </Field>
        {error && <div className="error">{error}</div>}
        <button className="btn grad block" style={{ marginTop: 8 }} onClick={sendRequest}>
          Send game request
        </button>
      </Sheet>

      <Sheet open={menu} onClose={() => setMenu(false)}>
        <div className="stack-sm">
          <button
            className="btn danger block"
            onClick={() => {
              s.block(p.id);
              setMenu(false);
              nav(-1);
            }}
          >
            ⛔ Block {p.name.split(' ')[0]}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
