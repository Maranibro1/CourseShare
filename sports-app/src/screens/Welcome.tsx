import { useNavigate } from 'react-router-dom';
import { PlayerCard } from '../components/PlayerCard';
import { Avatar } from '../components/ui';
import { SPORTS, SPORT_BY_ID } from '../data/sports';
import { startingAttributes } from '../lib/progress';
import { roleOf, useApp } from '../lib/store';
import { ROLES, type Person } from '../lib/types';

const PREVIEW: Person = {
  id: 'preview',
  name: 'Your Name',
  username: 'you',
  country: 'KE',
  city: 'Nairobi',
  roles: ['athlete'],
  sport: 'basketball',
  position: 'PG',
  age: 17,
  heightCm: 180,
  weightKg: 70,
  attrs: startingAttributes(),
  xp: 0,
  verified: false,
  followers: 0,
  bio: '',
  avatar: { skin: 3, hair: 2, jersey: '#6C4BFF', number: 23 },
  totals: {},
  games: 0,
};

export function Welcome() {
  const nav = useNavigate();
  const directory = useApp((s) => s.directory);
  const accounts = Object.entries(directory).filter(([, d]) => d.profile);
  const switchAccount = useApp((s) => s.switchAccount);
  return (
    <div className="welcome">
      <div className="row between">
        <span className="display" style={{ fontSize: 22 }}>
          Sports App
        </span>
        <span className="tag dark" style={{ background: 'rgba(255,255,255,.14)' }}>
          {SPORTS.map((s) => s.emoji).join(' ')}
        </span>
      </div>
      <div className="floaty" style={{ margin: '26px auto 8px', width: '72%', maxWidth: 260 }}>
        <PlayerCard p={PREVIEW} flippable={false} />
      </div>
      <div style={{ marginTop: 'auto' }}>
        <h1 style={{ fontSize: 34 }}>
          Your player card.
          <br />
          <span style={{ color: 'var(--lime)' }}>Your path into the game.</span>
        </h1>
        <p style={{ opacity: 0.82, marginTop: 10, fontSize: 16 }}>Train, get rated by AI or certified referees, climb the rankings and get discovered by coaches and clubs.</p>
        {accounts.length > 0 && (
          <div className="stack-sm" style={{ marginTop: 18 }}>
            <div className="tiny bold" style={{ opacity: 0.75 }}>ACCOUNTS ON THIS PHONE</div>
            {accounts.map(([id, d]) => {
              const p = d.profile!;
              const role = ROLES.find((r) => r.id === roleOf(p));
              return (
                <button key={id} className="account-row" onClick={() => { switchAccount(id); nav('/', { replace: true }); }}>
                  <Avatar photo={p.photo} spec={p.avatar} size={40} />
                  <span className="grow" style={{ textAlign: 'left' }}>
                    <b>Continue as {p.name}</b>
                    <div className="tiny" style={{ opacity: 0.75 }}>
                      {role?.emoji} {role?.name} · {SPORT_BY_ID[p.sport].emoji} {SPORT_BY_ID[p.sport].name} · @{p.username}
                    </div>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <button className="btn lime block" style={{ marginTop: 18 }} onClick={() => nav('/onboarding')}>
          {accounts.length ? 'Create a new account' : 'Create my account'}
        </button>
        <p className="tiny center" style={{ opacity: 0.6, marginTop: 12 }}>
          Free. Accounts and data stay on this phone.
        </p>
      </div>
    </div>
  );
}
