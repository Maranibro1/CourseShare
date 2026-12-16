import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MiniCard } from '../components/PlayerCard';
import { Empty, Segmented, TopBar } from '../components/ui';
import { COUNTRIES, SPORTS, SPORT_BY_ID, type SportId } from '../data/sports';
import type { AgeGroup } from '../lib/rank';
import { leaderboard } from '../lib/rank';
import { ME, useApp } from '../lib/store';
import { useView } from '../lib/view';

export function Scout() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const [tab, setTab] = useState<'search' | 'shortlist'>('search');
  const [sport, setSport] = useState<SportId>(profile.sport);
  const [position, setPosition] = useState('');
  const [where, setWhere] = useState(profile.country);
  const [age, setAge] = useState<AgeGroup>('all');
  const [minRating, setMinRating] = useState(0);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const sp = SPORT_BY_ID[sport];

  const results = useMemo(
    () =>
      leaderboard(v.people, { sport, country: where || undefined, position: position || undefined, age })
        .filter((x) => x.p.id !== ME && x.rating >= minRating && (!verifiedOnly || x.p.verified))
        .slice(0, 60),
    [v.people, sport, where, position, age, minRating, verifiedOnly],
  );
  const shortlisted = v.people.filter((p) => s.shortlist.includes(p.id));

  return (
    <div className="screen no-nav">
      <TopBar title="Scout players" sub="Find cards that fit your team" />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { id: 'search', label: 'Search' },
          { id: 'shortlist', label: `Shortlist (${s.shortlist.length})` },
        ]}
      />
      {tab === 'search' ? (
        <>
          <div className="card section stack-sm">
            <div className="chips">
              {SPORTS.map((x) => (
                <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => { setSport(x.id); setPosition(''); }}>
                  {x.emoji} {x.name}
                </button>
              ))}
            </div>
            <div className="grid2">
              <select className="input" value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Position">
                <option value="">Any position</option>
                {sp.positions.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select className="input" value={where} onChange={(e) => setWhere(e.target.value)} aria-label="Country">
                <option value="">🌍 Worldwide</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                ))}
              </select>
            </div>
            <div className="chips">
              {(['all', 'u18', '18-23', '24+'] as AgeGroup[]).map((a) => (
                <button key={a} className={`chip${age === a ? ' on' : ''}`} onClick={() => setAge(a)}>
                  {a === 'all' ? 'All ages' : a === 'u18' ? 'Under 18' : a}
                </button>
              ))}
              <button className={`chip${verifiedOnly ? ' on' : ''}`} onClick={() => setVerifiedOnly(!verifiedOnly)}>✓ Verified stats</button>
            </div>
            <label className="small bold row between">
              <span>Minimum rating</span>
              <span className="display">{minRating || 'Any'}</span>
            </label>
            <input type="range" min={0} max={90} step={5} value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--violet)' }} />
          </div>
          <div className="small muted bold" style={{ margin: '10px 2px' }}>{results.length} players</div>
          {results.length === 0 ? (
            <Empty emoji="🔎" title="No players match" body="Try a wider search: another country or a lower rating." />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 10 }}>
              {results.map(({ p }) => (
                <div key={p.id} style={{ position: 'relative' }}>
                  <MiniCard p={p} onClick={() => nav(`/player/${p.id}`)} />
                  <button
                    onClick={() => s.toggleShortlist(p.id)}
                    aria-label={s.shortlist.includes(p.id) ? 'Remove from shortlist' : 'Add to shortlist'}
                    style={{ position: 'absolute', bottom: 8, right: 8, width: 30, height: 30, borderRadius: 15, background: '#fff', boxShadow: 'var(--shadow-sm)', fontSize: 16 }}
                  >
                    {s.shortlist.includes(p.id) ? '⭐' : '☆'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      ) : shortlisted.length === 0 ? (
        <Empty emoji="⭐" title="Your shortlist is empty" body="Tap the star on a player's card to save them here." />
      ) : (
        <div className="section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 10 }}>
          {shortlisted.map((p) => (
            <MiniCard key={p.id} p={p} onClick={() => nav(`/player/${p.id}`)} />
          ))}
        </div>
      )}
      <p className="tiny muted center" style={{ marginTop: 14 }}>Open a card to message the player or send a game request.</p>
    </div>
  );
}
