import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PostCard } from '../components/Feed';
import { IBell, IChat, IChevron, IFlame, IPlus } from '../components/Icons';
import { Avatar, Bar, Segmented } from '../components/ui';
import { drill } from '../data/drills';
import { SPORT_BY_ID } from '../data/sports';
import { when } from '../lib/format';
import { dayKey, planMinutes } from '../lib/plan';
import { levelProgress, nextCardTier, cardTier, overall as ovrOf, overall, tierName } from '../lib/progress';
import { rankOf } from '../lib/rank';
import { ME, roleOf, selectUnread, unreadChats, useApp } from '../lib/store';
import { ROLES } from '../lib/types';
import { personById, useView } from '../lib/view';

export const EXPLORE = [
  { to: '/coach', emoji: '🤖', label: 'AI coach' },
  { to: '/live', emoji: '📺', label: 'Live' },
  { to: '/tickets', emoji: '🎟️', label: 'Tickets' },
  { to: '/store', emoji: '🛍️', label: 'Merch' },
  { to: '/leagues', emoji: '🏆', label: 'Leagues' },
  { to: '/teams', emoji: '👥', label: 'Teams' },
  { to: '/referee', emoji: '🟨', label: 'Referee' },
  { to: '/game-create', emoji: '✨', label: 'New game' },
];

const QUICK: Record<string, { to: string; emoji: string; label: string }[]> = {
  coach: [
    { to: '/game-create', emoji: '✨', label: 'Create a game' },
    { to: '/scout', emoji: '🔎', label: 'Scout players' },
    { to: '/opportunity-new', emoji: '📣', label: 'Post a tryout' },
  ],
  club: [
    { to: '/team-new', emoji: '👥', label: 'New team' },
    { to: '/opportunity-new', emoji: '📣', label: 'Recruit' },
    { to: '/my-store', emoji: '🏪', label: 'Club store' },
  ],
  league: [
    { to: '/league-new', emoji: '🏆', label: 'New league' },
    { to: '/game-create', emoji: '✨', label: 'Create a game' },
    { to: '/tickets', emoji: '🎟️', label: 'Ticket sales' },
  ],
  referee: [
    { to: '/referee', emoji: '📚', label: 'Courses' },
    { to: '/rate', emoji: '📋', label: 'Rate players' },
    { to: '/officiate/', emoji: '🟨', label: 'Practice calls' },
  ],
  fan: [
    { to: '/live', emoji: '📺', label: 'Live' },
    { to: '/tickets', emoji: '🎟️', label: 'Tickets' },
    { to: '/store', emoji: '🛍️', label: 'Merch' },
  ],
};

export function Home() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [feed, setFeed] = useState<'all' | 'following'>('all');
  const profile = s.profile!;
  const me = v.me!;
  const sport = SPORT_BY_ID[profile.sport];
  const lp = levelProgress(s.xp);
  const tier = cardTier(ovrOf(s.attrs, profile.sport));
  const nt = nextCardTier(ovrOf(s.attrs, profile.sport));
  const rating = overall(s.attrs, profile.sport);
  const rank = rankOf(v.people, ME, { sport: profile.sport });
  const today = s.plan?.days.find((d) => d.date === dayKey(new Date()));
  const doneToday = today ? today.drills.filter((id) => s.done[`${today.date}|${id}`]).length : 0;
  const pendingRequests = s.requests.filter((r) => r.direction === 'in' && r.status === 'pending');
  const unread = selectUnread(s);
  const chats = unreadChats(s);
  const firstName = profile.name.split(' ')[0];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const posts = useMemo(() => {
    const list = feed === 'following' ? v.posts.filter((p) => s.following.includes(p.authorId) || p.authorId === ME) : v.posts.filter((p) => p.sport === profile.sport || s.following.includes(p.authorId) || p.authorId === ME);
    return list.slice(0, 40);
  }, [feed, v.posts, s.following, profile.sport]);

  return (
    <div className="screen">
      <div className="topbar">
        <button onClick={() => nav('/me')} aria-label="My card">
          <Avatar photo={profile.photo} spec={profile.avatar} size={46} name={profile.name} />
        </button>
        <div className="grow">
          <div className="small muted bold">{greet},</div>
          <h2 className="ellipsis">{firstName} 👋</h2>
        </div>
        <button className="icon-btn" aria-label="Messages" onClick={() => nav('/messages')}>
          <IChat />
          {chats > 0 && <span className="dot">{chats}</span>}
        </button>
        <button className="icon-btn" aria-label="Notifications" onClick={() => nav('/notifications')}>
          <IBell />
          {unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
        </button>
      </div>

      {roleOf(profile) === 'athlete' ? (
      <button className="hero" style={{ width: '100%', textAlign: 'left', display: 'block' }} onClick={() => nav('/me')}>
        <div className="row between">
          <div>
            <div className="tiny bold" style={{ opacity: 0.85, letterSpacing: 1 }}>
              {sport.emoji} {sport.name.toUpperCase()} · {tierName(tier).toUpperCase()} CARD
            </div>
            <div className="display" style={{ fontSize: 46, lineHeight: 1 }}>
              {rating}
              <span style={{ fontSize: 18, marginLeft: 6 }}>OVR</span>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="display" style={{ fontSize: 26 }}>{rank ? `#${rank}` : '—'}</div>
            <div className="tiny bold" style={{ opacity: 0.85 }}>
              {rank ? `in ${sport.name}` : 'Not ranked yet'}
            </div>
          </div>
        </div>
        <div className="row between small bold" style={{ marginTop: 12, marginBottom: 6 }}>
          <span>Level {lp.level}</span>
          <span>
            {lp.into}/{lp.needed} XP
          </span>
        </div>
        <Bar pct={lp.pct} light />
        <div className="row between tiny bold" style={{ marginTop: 10, opacity: 0.9 }}>
          <span>
            <IFlame width={14} height={14} style={{ verticalAlign: -2, color: 'var(--lime)' }} /> {s.streak.count}-day streak
          </span>
          <span>{nt ? `${nt.name} card at ${nt.from} rating` : 'Top tier reached 👑'}</span>
        </div>
      </button>
      ) : (
        <div className="hero">
          <div className="tiny bold" style={{ opacity: 0.85, letterSpacing: 1 }}>
            {ROLES.find((r) => r.id === roleOf(profile))?.emoji} {ROLES.find((r) => r.id === roleOf(profile))?.name.toUpperCase()} · {sport.emoji} {sport.name.toUpperCase()}
          </div>
          <div className="row between small bold" style={{ marginTop: 10, marginBottom: 6 }}>
            <span>Level {lp.level}</span>
            <span>{lp.into}/{lp.needed} XP</span>
          </div>
          <Bar pct={lp.pct} light />
          <div className="grid3" style={{ marginTop: 12 }}>
            {(QUICK[roleOf(profile)] ?? []).map((q) => (
              <Link key={q.label} to={q.to === '/officiate/' ? `/officiate/${profile.sport}` : q.to} className="center" style={{ background: 'rgba(255,255,255,.16)', borderRadius: 16, padding: '10px 4px', color: 'inherit' }}>
                <div style={{ fontSize: 24 }}>{q.emoji}</div>
                <div className="tiny bold">{q.label}</div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {roleOf(profile) === 'athlete' && s.assessments.length === 0 && (
        <button className="card tap row section" style={{ width: '100%', textAlign: 'left', background: '#14102E', color: '#fff' }} onClick={() => nav('/assess')}>
          <div style={{ fontSize: 30 }}>📈</div>
          <div className="grow">
            <b>Get your first rating</b>
            <div className="small" style={{ opacity: 0.8 }}>Everyone starts at 40. A quick AI assessment sets your real level.</div>
          </div>
          <IChevron className="chev" />
        </button>
      )}

      {me.roles.includes('athlete') && today && (
        <div className="section">
          <div className="section-head">
            <h3>Today’s training</h3>
            <Link to="/train">Full plan</Link>
          </div>
          <button className="card tap" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav('/train')}>
            <div className="row">
              <div className="emoji-badge" style={{ background: today.rest ? '#e6f9ef' : '#fff0e5' }}>
                {today.rest ? '🧘' : drill(today.drills[1] ?? today.drills[0])?.emoji ?? '💪'}
              </div>
              <div className="grow">
                <b>{today.rest ? 'Recovery day' : today.title}</b>
                <div className="small muted">
                  {today.drills.length} drills · {planMinutes(today)} min · {doneToday}/{today.drills.length} done
                </div>
              </div>
              <IChevron className="chev" />
            </div>
            <div style={{ marginTop: 12 }}>
              <Bar pct={today.drills.length ? doneToday / today.drills.length : 0} />
            </div>
          </button>
        </div>
      )}

      {pendingRequests.length > 0 && (
        <div className="section">
          <div className="section-head">
            <h3>Game requests</h3>
            <Link to="/play?tab=requests">See all</Link>
          </div>
          {pendingRequests.slice(0, 2).map((r) => {
            const coach = personById(v, r.personId);
            return (
              <button key={r.id} className="card tap row" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav('/play?tab=requests')}>
                {coach && <Avatar photo={coach.photo} spec={coach.avatar} size={44} />}
                <div className="grow">
                  <b className="ellipsis">{r.teamName}</b>
                  <div className="small muted">
                    {coach?.name} · {when(r.at)}
                  </div>
                </div>
                <span className="tag orange">New</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="section">
        <div className="section-head">
          <h3>Explore</h3>
          <Link to="/hub">Everything</Link>
        </div>
        <div className="grid3" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          {EXPLORE.map((e) => (
            <Link key={e.to} to={e.to} className="card tap center" style={{ padding: '12px 4px' }}>
              <div style={{ fontSize: 26 }}>{e.emoji}</div>
              <div className="tiny bold" style={{ marginTop: 4 }}>
                {e.label}
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Feed</h3>
          <div style={{ width: 190 }}>
            <Segmented
              value={feed}
              onChange={setFeed}
              options={[
                { id: 'all', label: 'For you' },
                { id: 'following', label: 'Following' },
              ]}
            />
          </div>
        </div>
        {posts.length === 0 ? (
          <div className="card center muted small">No posts yet. Posts from accounts on this phone show up here. Tap + to write the first one.</div>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} author={personById(v, p.authorId)} />)
        )}
      </div>

      <button className="fab" aria-label="New post" onClick={() => nav('/post-new')}>
        <IPlus />
      </button>
    </div>
  );
}
