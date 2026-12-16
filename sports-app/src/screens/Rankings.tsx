import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Segmented, Verified } from '../components/ui';
import { SPORTS, SPORT_BY_ID, country, type SportId } from '../data/sports';
import { cardTier, levelFromXp, overall } from '../lib/progress';
import { leaderboard, type AgeGroup } from '../lib/rank';
import { TIER_COLORS } from '../lib/share';
import { ME, useApp } from '../lib/store';
import { useView } from '../lib/view';

export function Rankings() {
  const nav = useNavigate();
  const v = useView();
  const profile = useApp((s) => s.profile!);
  const [sport, setSport] = useState<SportId>(profile.sport);
  const [scope, setScope] = useState<'world' | 'country'>('world');
  const [position, setPosition] = useState('');
  const [age, setAge] = useState<AgeGroup>('all');

  const board = useMemo(
    () => leaderboard(v.people, { sport, country: scope === 'country' ? profile.country : undefined, position: position || undefined, age }),
    [v.people, sport, scope, profile.country, position, age],
  );
  const mine = board.find((x) => x.p.id === ME);
  const top3 = board.slice(0, 3);
  const s = SPORT_BY_ID[sport];

  return (
    <div className="screen">
      <div className="topbar">
        <h1 className="grow">Rankings</h1>
      </div>
      <div className="chips">
        {SPORTS.map((x) => (
          <button
            key={x.id}
            className={`chip${sport === x.id ? ' on' : ''}`}
            onClick={() => {
              setSport(x.id);
              setPosition('');
            }}
          >
            {x.emoji} {x.name}
          </button>
        ))}
      </div>
      <div style={{ margin: '8px 0' }}>
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { id: 'world', label: '🌍 World' },
            { id: 'country', label: `${country(profile.country).flag} ${country(profile.country).name}` },
          ]}
        />
      </div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <select className="input" value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Position">
          <option value="">All positions</option>
          {s.positions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select className="input" value={age} onChange={(e) => setAge(e.target.value as AgeGroup)} aria-label="Age group">
          <option value="all">All ages</option>
          <option value="u18">Under 18</option>
          <option value="18-23">18–23</option>
          <option value="24+">24+</option>
        </select>
      </div>

      {mine && (
        <div className="hero section row between">
          <div>
            <div className="tiny bold" style={{ opacity: 0.85 }}>
              YOUR RANK
            </div>
            <div className="display" style={{ fontSize: 40 }}>
              #{mine.rank}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="display" style={{ fontSize: 28 }}>
              {mine.rating} OVR
            </div>
            <div className="tiny bold" style={{ opacity: 0.85 }}>
              of {board.length} players
            </div>
          </div>
        </div>
      )}
      {!mine && sport === profile.sport && (
        <div className="card section small muted center">You don’t match these filters, so you’re not on this board.</div>
      )}

      {top3.length === 3 && (
        <div className="podium section">
          {[top3[1], top3[0], top3[2]].map((x, i) => {
            const place = [2, 1, 3][i];
            const tier = cardTier(overall(x.p.attrs, x.p.sport));
            return (
              <button key={x.p.id} onClick={() => nav(x.p.id === ME ? '/me' : `/player/${x.p.id}`)}>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <div style={{ borderRadius: '50%', padding: 3, background: `linear-gradient(145deg, ${TIER_COLORS[tier][0]}, ${TIER_COLORS[tier][1]})` }}>
                    <Avatar photo={x.p.photo} spec={x.p.avatar} size={place === 1 ? 70 : 56} />
                  </div>
                </div>
                <div className="small bold ellipsis" style={{ marginTop: 4 }}>
                  {x.p.name.split(' ')[0]}
                </div>
                <div className="tiny muted bold">{x.rating} OVR</div>
                <div className="step" style={{ height: place === 1 ? 74 : place === 2 ? 56 : 44, background: place === 1 ? 'linear-gradient(#FFD23F,#F5B300)' : place === 2 ? 'linear-gradient(#DDE3EE,#A9B3C6)' : 'linear-gradient(#F0A46B,#B8642E)' }}>
                  {place}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="card" style={{ padding: 6 }}>
        {board.slice(3, 60).map((x) => (
          <button key={x.p.id} className={`lb-row${x.p.id === ME ? ' me' : ''}`} style={{ width: '100%', textAlign: 'left' }} onClick={() => nav(x.p.id === ME ? '/me' : `/player/${x.p.id}`)}>
            <span className="lb-rank">{x.rank}</span>
            <Avatar photo={x.p.photo} spec={x.p.avatar} size={38} />
            <span className="grow">
              <b className="ellipsis" style={{ display: 'block' }}>
                {x.p.id === ME ? `${x.p.name} (you)` : x.p.name}
                {x.p.verified && <Verified />}
              </b>
              <span className="tiny muted bold">
                {country(x.p.country).flag} {x.p.position} · Lv {levelFromXp(x.p.xp)} · {x.p.age}y
              </span>
            </span>
            <span className="display" style={{ fontSize: 20 }}>
              {x.rating}
            </span>
          </button>
        ))}
        {mine && mine.rank > 60 && (
          <div className="lb-row me">
            <span className="lb-rank">{mine.rank}</span>
            <Avatar photo={mine.p.photo} spec={mine.p.avatar} size={38} />
            <span className="grow bold">{mine.p.name} (you)</span>
            <span className="display" style={{ fontSize: 20 }}>
              {mine.rating}
            </span>
          </div>
        )}
        {board.length === 0 && <div className="empty small">No players match these filters.</div>}
      </div>
      <p className="tiny muted center" style={{ marginTop: 10 }}>
        Ranked by overall rating, then XP. Train and log games to climb.
      </p>
    </div>
  );
}
