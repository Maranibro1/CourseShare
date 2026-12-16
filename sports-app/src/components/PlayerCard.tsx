import { useState, type CSSProperties } from 'react';
import { ATTRS, SPORT_BY_ID, country, positionName } from '../data/sports';
import { cardTier, levelFromXp, overall, tierName } from '../lib/progress';
import { TIER_COLORS } from '../lib/share';
import type { Person } from '../lib/types';
import { Avatar, Silhouette } from './ui';

export function PlayerCard({ p, rank, flippable = true, small }: { p: Person; rank?: number; flippable?: boolean; small?: boolean }) {
  const [flipped, setFlipped] = useState(false);
  const level = levelFromXp(p.xp);
  const s = SPORT_BY_ID[p.sport];
  const ovr = overall(p.attrs, p.sport);
  const tier = cardTier(ovr);
  const [c1, c2, ink] = TIER_COLORS[tier];
  const faceStyle: CSSProperties = { background: `linear-gradient(145deg, ${c1}, ${c2})`, color: ink };

  return (
    <div className="pcard-wrap" style={small ? { transform: 'scale(.86)', transformOrigin: 'top center' } : undefined}>
      <div
        className={`pcard ${tier}${flipped ? ' flipped' : ''}`}
        onClick={() => flippable && setFlipped((f) => !f)}
        role={flippable ? 'button' : undefined}
        aria-label={flippable ? 'Flip card' : `${p.name}'s player card`}
      >
        <div className="pcard-face front" style={faceStyle}>
          <div className="pcard-shine" />
          <div className="pcard-pattern" />
          <div className="pcard-top">
            <div className="pcard-ovr">
              <span className="num">{ovr}</span>
              <span className="pos">{p.position}</span>
              <div className="pcard-divider" />
              <div style={{ fontSize: 20 }}>{s.emoji}</div>
              <div style={{ fontSize: 18, marginTop: 2 }}>{country(p.country).flag}</div>
            </div>
            <div className="pcard-photo">{p.photo ? <img src={p.photo} alt={p.name} /> : <Silhouette spec={p.avatar} label={p.name} />}</div>
          </div>
          <div className="pcard-name">{p.name}</div>
          <div className="pcard-sub">
            {positionName(p.sport, p.position)} · Age {p.age}
          </div>
          <div className="pcard-attrs">
            {ATTRS.map((a) => (
              <div key={a.key}>
                <b>{Math.round(p.attrs[a.key])}</b>
                <span>{a.short}</span>
              </div>
            ))}
          </div>
          <div className="pcard-foot">
            <span className="pcard-chip">{tierName(tier)}</span>
            <span>Lv {level}</span>
            {rank ? <span>#{rank}</span> : null}
            {p.verified ? <span title="Rated by a referee">✓ Ref</span> : null}
          </div>
        </div>
        <div className="pcard-face back" style={faceStyle}>
          <div className="row" style={{ position: 'relative', zIndex: 1 }}>
            <Avatar photo={p.photo} spec={p.avatar} size={44} name={p.name} />
            <div className="grow">
              <div className="display" style={{ fontSize: 18 }}>
                {p.name}
              </div>
              <div className="tiny bold" style={{ opacity: 0.8 }}>
                @{p.username}
              </div>
            </div>
          </div>
          <div style={{ position: 'relative', zIndex: 1, marginTop: 12 }}>
            <div className="tiny bold" style={{ opacity: 0.75, letterSpacing: 1 }}>
              PHYSICAL
            </div>
            <div className="row between" style={{ marginTop: 4, fontWeight: 900 }}>
              <span>{p.heightCm} cm</span>
              <span>{p.weightKg} kg</span>
              <span>{p.games} games</span>
            </div>
            <div className="tiny bold" style={{ opacity: 0.75, letterSpacing: 1, marginTop: 12 }}>
              GAME STATS · {p.games} {p.games === 1 ? 'GAME' : 'GAMES'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 6 }}>
              {s.stats.map((st) => (
                <div key={st.key} style={{ background: 'rgba(255,255,255,.28)', borderRadius: 12, padding: '6px 4px', textAlign: 'center' }}>
                  <div className="display" style={{ fontSize: 18 }}>
                    {p.totals[st.key] ?? 0}
                  </div>
                  <div className="tiny bold" style={{ opacity: 0.8 }}>
                    {st.short}
                  </div>
                </div>
              ))}
              <div style={{ background: 'rgba(255,255,255,.28)', borderRadius: 12, padding: '6px 4px', textAlign: 'center' }}>
                <div className="display" style={{ fontSize: 18 }}>
                  {p.games ? ((p.totals[s.stats[0].key] ?? 0) / p.games).toFixed(1) : '0'}
                </div>
                <div className="tiny bold" style={{ opacity: 0.8 }}>
                  {s.stats[0].short}/G
                </div>
              </div>
            </div>
            <p className="small" style={{ marginTop: 12, fontWeight: 700, fontStyle: 'italic', opacity: 0.9 }}>
              “{p.bio || 'Ready to play.'}”
            </p>
          </div>
          <div className="pcard-foot" style={{ marginTop: 'auto' }}>
            {country(p.country).name} · {s.name}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A small card for lists and carousels. */
export function MiniCard({ p, onClick }: { p: Person; onClick?: () => void }) {
  const ovr = overall(p.attrs, p.sport);
  const [c1, c2, ink] = TIER_COLORS[cardTier(ovr)];
  return (
    <button className="mini-card" onClick={onClick} style={{ background: `linear-gradient(145deg, ${c1}, ${c2})`, color: ink, textAlign: 'left', width: 120 }}>
      <div className="row between">
        <span className="display" style={{ fontSize: 24 }}>
          {ovr}
        </span>
        <span className="tiny bold">{p.position}</span>
      </div>
      <div style={{ width: 64, height: 64, margin: '4px auto', borderRadius: '50%', overflow: 'hidden', border: '2px solid rgba(255,255,255,.6)' }}>
        {p.photo ? <img src={p.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Silhouette spec={p.avatar} />}
      </div>
      <div className="bold small ellipsis center">{p.name.split(' ')[0]}</div>
      <div className="tiny bold center" style={{ opacity: 0.8 }}>
        {SPORT_BY_ID[p.sport].emoji} {country(p.country).flag}
      </div>
    </button>
  );
}
