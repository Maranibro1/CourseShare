import { useNavigate } from 'react-router-dom';
import { PlayerCard } from '../components/PlayerCard';
import { SPORTS } from '../data/sports';
import type { Person } from '../lib/types';

const DEMO: Person = {
  id: 'demo',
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
  attrs: { spd: 78, pow: 66, skl: 81, sta: 72, iq: 75, agi: 80 },
  xp: 2900,
  verified: true,
  followers: 1200,
  bio: 'Ready to be discovered.',
  avatar: { skin: 3, hair: 2, jersey: '#6C4BFF', number: 23 },
  totals: { pts: 214, reb: 61, ast: 88, stl: 19, blk: 4 },
  games: 12,
};

export function Welcome() {
  const nav = useNavigate();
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
        <PlayerCard p={DEMO} rank={12} flippable={false} />
      </div>
      <div style={{ marginTop: 'auto' }}>
        <h1 style={{ fontSize: 34 }}>
          Your player card.
          <br />
          <span style={{ color: 'var(--lime)' }}>Your path into the game.</span>
        </h1>
        <p style={{ opacity: 0.82, marginTop: 10, fontSize: 16 }}>Train, level up your card, climb the rankings and get discovered by coaches and clubs worldwide.</p>
        <button className="btn lime block" style={{ marginTop: 22 }} onClick={() => nav('/onboarding')}>
          Create my card
        </button>
        <p className="tiny center" style={{ opacity: 0.6, marginTop: 12 }}>
          Free for athletes. Your data stays on your phone.
        </p>
      </div>
    </div>
  );
}
