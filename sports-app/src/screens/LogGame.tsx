import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Field, Segmented, Stepper, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, type SportId } from '../data/sports';
import { useApp } from '../lib/store';
import { ATTRS } from '../data/sports';
import { XP } from '../lib/progress';

export function LogGame() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const s = useApp();
  const profile = s.profile!;
  const request = s.requests.find((r) => r.id === params.get('request'));
  const formatId = params.get('format') ?? '';
  const format = s.formats.find((f) => f.id === formatId);
  const [sport, setSport] = useState<SportId>(request?.sport ?? format?.sport ?? profile.sport);
  const [opponent, setOpponent] = useState('');
  const [date, setDate] = useState(() => (request ? new Date(request.at) : new Date()).toISOString().slice(0, 10));
  const [scoreFor, setFor] = useState(0);
  const [scoreAgainst, setAgainst] = useState(0);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [verifier, setVerifier] = useState<'self' | 'coach'>(request ? 'coach' : 'self');
  const [error, setError] = useState('');
  const sp = SPORT_BY_ID[sport];

  function save() {
    if (opponent.trim().length < 2) return setError('Who did you play against?');
    const at = new Date(date + 'T12:00:00').getTime();
    if (!Number.isFinite(at) || at > Date.now() + 86_400_000) return setError('Pick the date of a game you have played.');
    const result = scoreFor > scoreAgainst ? 'W' : scoreFor < scoreAgainst ? 'L' : 'D';
    const reward = s.logGame({
      sport,
      at,
      opponent: opponent.trim(),
      result,
      scoreFor,
      scoreAgainst,
      stats: Object.fromEntries(sp.stats.map((st) => [st.key, stats[st.key] ?? 0])),
      formatId: format?.id,
      // A game set up by a coach's request counts as confirmed by that coach.
      verified: verifier === 'coach' && Boolean(request),
      notes: notes.trim(),
    });
    if (request) s.markRequestLogged(request.id);
    const gains = Object.entries(reward.gains)
      .map(([k, v]) => `${ATTRS.find((a) => a.key === k)?.short} +${v}`)
      .join(', ');
    s.showToast(`Game saved: +${reward.xp} XP${gains ? ` · ${gains}` : ''}`);
    nav('/me', { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Log a game" sub={request ? `${request.teamName} · from a coach’s request` : format ? `Custom game: ${format.name}` : 'Add your stats to your card'} />
      {!request && !format && (
        <div className="chips">
          {SPORTS.filter((x) => profile.sports.includes(x.id)).map((x) => (
            <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => { setSport(x.id); setStats({}); }}>
              {x.emoji} {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="section">
        <Field label="Opponent">
          <input className="input" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="Team or player name" />
        </Field>
        <Field label="Date">
          <input className="input" type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 12 }}>Final score {sport === 'tennis' || sport === 'volleyball' ? '(sets)' : ''}</h3>
        <div className="row between">
          <div className="center">
            <div className="small muted bold">YOU</div>
            <Stepper value={scoreFor} onChange={setFor} max={300} />
          </div>
          <span className="display" style={{ fontSize: 24 }}>–</span>
          <div className="center">
            <div className="small muted bold">THEM</div>
            <Stepper value={scoreAgainst} onChange={setAgainst} max={300} />
          </div>
        </div>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 6 }}>Your stats</h3>
        {sp.stats.map((st) => (
          <div key={st.key} className="list-item">
            <span className="grow bold">{st.name}</span>
            <Stepper value={stats[st.key] ?? 0} onChange={(n) => setStats({ ...stats, [st.key]: n })} max={999} step={st.key.endsWith('yds') || st.key === 'metres' ? 5 : 1} />
          </div>
        ))}
      </div>
      {request && (
        <div className="section">
          <Segmented
            value={verifier}
            onChange={setVerifier}
            options={[
              { id: 'coach', label: '✓ Confirmed by coach' },
              { id: 'self', label: 'Self-reported' },
            ]}
          />
          <p className="tiny muted" style={{ marginTop: 6 }}>
            Games from a coach’s request get a verified badge on your card.
          </p>
        </div>
      )}
      <div className="section">
        <Field label="Notes (optional)">
          <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What went well? What to work on?" />
        </Field>
      </div>
      {error && <div className="error" style={{ marginBottom: 10 }}>{error}</div>}
      <button className="btn grad block" onClick={save}>
        Save game (+{XP.game + (verifier === 'coach' && request ? XP.verifiedGame : 0)} XP)
      </button>
    </div>
  );
}
