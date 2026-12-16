import { Link } from 'react-router-dom';
import { ISettings } from '../components/Icons';
import { ROLES } from '../lib/types';
import { selectUnread, unreadChats, useApp } from '../lib/store';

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
  const organiser = profile.roles.some((r) => r === 'coach' || r === 'club' || r === 'league');
  const cartCount = s.cart.reduce((n, c) => n + c.qty, 0);

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Play & compete',
      items: [
        { to: '/play', emoji: '🎯', label: 'Opportunities', hint: 'Tryouts, clubs, games, drafts' },
        { to: '/player-mode', emoji: '🎮', label: 'Player mode', hint: 'Your game-style dashboard' },
        { to: '/log-game', emoji: '📝', label: 'Log a game', hint: 'Add stats to your card' },
        { to: '/custom-games', emoji: '🧩', label: 'Custom games', hint: 'Make your own formats & rules' },
        { to: '/rankings', emoji: '🏅', label: 'Rankings', hint: 'By sport, country and age' },
      ],
    },
    {
      title: 'Train & learn',
      items: [
        { to: '/train', emoji: '💪', label: '7-day plan', hint: 'Drills that raise your stats' },
        { to: '/coach', emoji: '🤖', label: 'AI coach', hint: 'Ask anything about training' },
        { to: '/referee', emoji: '🟨', label: 'Referee academy', hint: 'Learn rules, get certified' },
      ],
    },
    {
      title: 'Teams & leagues',
      items: [
        { to: '/teams', emoji: '👥', label: 'Teams', hint: 'Rosters and lineups' },
        { to: '/leagues', emoji: '🏆', label: 'Leagues', hint: 'Tables, fixtures, results' },
        ...(organiser
          ? [
              { to: '/scout', emoji: '🔎', label: 'Scout players', hint: 'Search cards, send game requests' },
              { to: '/opportunity-new', emoji: '📣', label: 'Post an opportunity', hint: 'Tryout, club spot, game or draft' },
              { to: '/game-new', emoji: '📅', label: 'Schedule a game', hint: 'Sell tickets, stream it' },
            ]
          : []),
      ],
    },
    {
      title: 'Watch & go',
      items: [
        { to: '/live', emoji: '📺', label: 'Live', hint: 'Games on now' },
        { to: '/go-live', emoji: '🔴', label: 'Go live', hint: 'Film with a live scoreboard' },
        { to: '/tickets', emoji: '🎟️', label: 'Tickets', hint: 'Book games near you' },
      ],
    },
    {
      title: 'Shop & earn',
      items: [
        { to: '/store', emoji: '🛍️', label: 'Merch', hint: 'Team, league and player stores', badge: cartCount },
        { to: '/my-store', emoji: '🏪', label: 'My store', hint: 'Sell your own merch' },
        { to: '/sponsors', emoji: '🤝', label: 'Sponsorships', hint: 'Brands that back athletes' },
      ],
    },
    {
      title: 'Social',
      items: [
        { to: '/messages', emoji: '💬', label: 'Messages', hint: 'Coaches, players, clubs', badge: unreadChats(s) },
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
        {profile.roles.map((r) => {
          const role = ROLES.find((x) => x.id === r)!;
          return (
            <span key={r} className="tag">
              {role.emoji} {role.name}
            </span>
          );
        })}
        <Link to="/edit-profile" className="tag" style={{ background: 'transparent', border: '1.5px dashed var(--line)' }}>
          + Roles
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
