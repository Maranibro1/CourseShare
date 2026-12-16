import { Link } from 'react-router-dom';
import { ISettings } from '../components/Icons';
import { ROLES } from '../lib/types';
import { roleOf, selectUnread, unreadChats, useApp } from '../lib/store';
import { SPORT_BY_ID } from '../data/sports';

interface Item {
  to: string;
  emoji: string;
  label: string;
  hint: string;
  badge?: number;
}

export function Hub() {
  const s = useApp();
  const profile = s.profile!;
  const role = roleOf(profile);
  const roleInfo = ROLES.find((x) => x.id === role)!;
  const sport = SPORT_BY_ID[profile.sport];
  const cartCount = s.cart.reduce((n, c) => n + c.qty, 0);
  const athlete = role === 'athlete';
  const organiser = role === 'coach' || role === 'club' || role === 'league';

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Play & compete',
      items: [
        ...(athlete || role === 'coach' || role === 'club' ? [{ to: '/play', emoji: '🎯', label: 'Opportunities', hint: athlete ? 'Tryouts, clubs, games' : 'Post and manage' }] : []),
        ...(athlete
          ? [
              { to: '/assess', emoji: '📈', label: 'Get rated', hint: 'AI assessment of your level' },
              { to: '/player-mode', emoji: '🎮', label: 'Player mode', hint: 'Your game-style dashboard' },
              { to: '/log-game', emoji: '📝', label: 'Log a game', hint: 'Add stats to your card' },
            ]
          : []),
        { to: '/game-create', emoji: '✨', label: 'Create a game', hint: 'With AI or a few questions' },
        { to: '/custom-games', emoji: '🧩', label: 'Custom formats', hint: 'Your own rules' },
        { to: '/rankings', emoji: '🏅', label: 'Rankings', hint: 'By country and age' },
      ],
    },
    {
      title: 'Train & learn',
      items: [
        ...(athlete ? [{ to: '/train', emoji: '💪', label: '7-day plan', hint: 'Drills that earn XP' }] : []),
        { to: '/coach', emoji: '🤖', label: 'AI coach', hint: 'Ask anything about the sport' },
        { to: '/referee', emoji: '🟨', label: 'Referee academy', hint: 'Rules, exams, certificates' },
        ...(role === 'referee' ? [{ to: '/rate', emoji: '📋', label: 'Rate players', hint: 'Assess athletes you’ve watched' }] : []),
      ],
    },
    {
      title: 'Teams & leagues',
      items: [
        { to: '/teams', emoji: '👥', label: 'Teams', hint: organiser ? 'Create teams, set lineups' : 'Rosters and lineups' },
        { to: '/leagues', emoji: '🏆', label: 'Leagues', hint: role === 'league' ? 'Create and run leagues' : 'Tables, fixtures, results' },
        ...(organiser
          ? [
              { to: '/scout', emoji: '🔎', label: 'Scout players', hint: 'Search cards, send game requests' },
              { to: '/opportunity-new', emoji: '📣', label: 'Post an opportunity', hint: 'Tryout, club spot, game or draft' },
              { to: '/game-new', emoji: '📅', label: 'Schedule a game', hint: 'Full form, tickets' },
            ]
          : []),
      ],
    },
    {
      title: 'Watch & go',
      items: [
        { to: '/live', emoji: '📺', label: 'Live', hint: 'Games on now' },
        { to: '/go-live', emoji: '🎥', label: 'Record a game', hint: 'Film with a scoreboard' },
        { to: '/tickets', emoji: '🎟️', label: 'Tickets', hint: 'Book games' },
      ],
    },
    {
      title: 'Shop & earn',
      items: [
        { to: '/store', emoji: '🛍️', label: 'Merch', hint: 'Stores on this phone', badge: cartCount },
        ...(role !== 'fan' && role !== 'referee' ? [{ to: '/my-store', emoji: '🏪', label: 'My store', hint: 'Sell your own merch' }] : []),
        ...(athlete ? [{ to: '/sponsors', emoji: '🤝', label: 'Sponsorships', hint: 'When brands join' }] : []),
      ],
    },
    {
      title: 'Social',
      items: [
        { to: '/messages', emoji: '💬', label: 'Messages', hint: 'Chat with accounts', badge: unreadChats(s) },
        { to: '/notifications', emoji: '🔔', label: 'Notifications', hint: 'Everything that happened', badge: selectUnread(s) },
        { to: '/post-new', emoji: '✍️', label: 'New post', hint: 'Share with the community' },
      ],
    },
  ];

  return (
    <div className="screen">
      <div className="topbar">
        <h1 className="grow">Everything</h1>
        <Link to="/settings" className="icon-btn" aria-label="Settings">
          <ISettings />
        </Link>
      </div>
      <div className="chip-wrap" style={{ marginBottom: 6 }}>
        <span className="tag">
          {roleInfo.emoji} {roleInfo.name}
        </span>
        <span className="tag">
          {sport.emoji} {sport.name}
        </span>
        <Link to="/me" className="tag" style={{ background: 'transparent', border: '1.5px dashed var(--line)' }}>
          ⇄ Switch account
        </Link>
      </div>
      {groups.map((g) => (
        <div key={g.title} className="section">
          <div className="section-head">
            <h3>{g.title}</h3>
          </div>
          <div className="grid2">
            {g.items.map((it) => (
              <Link key={it.to} to={it.to} className="card tap" style={{ padding: 14, position: 'relative' }}>
                <div style={{ fontSize: 28 }}>{it.emoji}</div>
                <div className="bold" style={{ marginTop: 4 }}>
                  {it.label}
                </div>
                <div className="tiny muted">{it.hint}</div>
                {!!it.badge && (
                  <span className="tag red" style={{ position: 'absolute', top: 10, right: 10 }}>
                    {it.badge}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
