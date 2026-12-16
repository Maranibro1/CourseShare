import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MiniCard } from '../components/PlayerCard';
import { Empty, Field, TopBar } from '../components/ui';
import { ATTRS, SPORT_BY_ID, type Attributes } from '../data/sports';
import { REF_COOLDOWN, changeSummary } from '../lib/assess';
import { ago, countdown } from '../lib/format';
import { MAX_STEP, clampAttr, overall } from '../lib/progress';
import { roleOf, useApp } from '../lib/store';
import { personById, rating, useView } from '../lib/view';

/** Athletes a certified referee can rate: same sport, accounts on this phone. */
export function RatePlayers() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const sp = SPORT_BY_ID[profile.sport];
  const certified = s.certificates.some((c) => c.sport === profile.sport);
  const athletes = v.people.filter((p) => p.id !== 'me' && p.roles.includes('athlete') && p.sport === profile.sport).sort((a, b) => rating(b) - rating(a));

  if (roleOf(profile) !== 'referee') {
    return (
      <div className="screen">
        <TopBar title="Rate players" />
        <Empty emoji="🟨" title="For referee accounts" body="Only certified referees can rate players. Create a referee account from the Me page." />
      </div>
    );
  }

  return (
    <div className="screen">
      <TopBar title="Rate players" sub={`${sp.emoji} ${sp.name} athletes on this phone`} />
      {!certified && (
        <div className="card flat small" style={{ background: '#fff8e6', borderColor: '#ffe3a3' }}>
          🟨 Pass the {sp.name} referee exam to start rating players.{' '}
          <button className="link" onClick={() => nav(`/referee/${profile.sport}`)}>Go to the course</button>
        </div>
      )}
      <p className="small muted" style={{ margin: '10px 0' }}>
        Rate a player after you’ve officiated or watched them play. Each rating moves an attribute by at most {MAX_STEP}, and you can rate each player once a day.
      </p>
      {athletes.length === 0 ? (
        <Empty emoji="🃏" title={`No ${sp.name} athletes yet`} body={`When ${sp.name} athletes create accounts on this phone, they’ll appear here.`} />
      ) : (
        <div className="stack-sm">
          {athletes.map((p) => {
            const last = s.ratingsGiven.find((r) => r.personId === p.id);
            const wait = last ? last.at + REF_COOLDOWN - Date.now() : 0;
            return (
              <Link key={p.id} to={`/rate/${p.id}`} className="card tap row" style={{ gap: 12 }}>
                <MiniCard p={p} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="ellipsis" style={{ display: 'block' }}>{p.name}</b>
                  <div className="tiny muted">{sp.positions.find((x) => x.id === p.position)?.name} · rated {rating(p)}</div>
                  <div className="tiny bold" style={{ marginTop: 4, color: wait > 0 ? 'var(--ink-3)' : 'var(--violet)' }}>
                    {wait > 0 ? `Rated ${ago(last!.at)} · again in ${countdown(wait)}` : 'Tap to rate'}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function RatePlayer() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const p = personById(v, id);
  const [values, setValues] = useState<Attributes | null>(() => (p ? roundAll(p.attrs) : null));
  const [note, setNote] = useState('');
  const [watched, setWatched] = useState(false);
  const [error, setError] = useState('');
  if (!p || !values) return <div className="screen no-nav"><TopBar title="Rate player" /><Empty emoji="🤷" title="Player not found" /></div>;
  const current = roundAll(p.attrs);
  const sport = p.sport;

  function submit() {
    if (!watched) return setError('Confirm you watched this player play.');
    if (note.trim().length < 10) return setError('Add a short note (10+ characters) on what you saw.');
    const err = s.rateAthlete(p!.id, values!, note.trim());
    if (err) return setError(err);
    s.showToast(`Rating sent to ${p!.name.split(' ')[0]} ✅`);
    nav('/rate', { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title={`Rate ${p.name.split(' ')[0]}`} sub={`${SPORT_BY_ID[sport].emoji} Current rating ${overall(current, sport)}`} />
      <div className="card">
        {ATTRS.map((a) => {
          const lo = clampAttr(current[a.key] - MAX_STEP);
          const hi = clampAttr(current[a.key] + MAX_STEP);
          const d = values[a.key] - current[a.key];
          return (
            <div key={a.key} style={{ marginBottom: 12 }}>
              <div className="row between small bold">
                <span>{a.name}</span>
                <span>
                  {values[a.key]} {d !== 0 && <span style={{ color: d > 0 ? '#12C26B' : '#FF4F5E' }}>({d > 0 ? '+' : ''}{d})</span>}
                </span>
              </div>
              <input
                type="range"
                min={lo}
                max={hi}
                step={1}
                value={values[a.key]}
                onChange={(e) => setValues({ ...values, [a.key]: Number(e.target.value) })}
                style={{ width: '100%' }}
                aria-label={a.name}
              />
            </div>
          );
        })}
        <div className="row between small">
          <span className="muted bold">New overall</span>
          <b>{overall(current, sport)} → {overall(values, sport)}</b>
        </div>
        <div className="tiny muted" style={{ marginTop: 4 }}>{changeSummary(current, values)}</div>
      </div>
      <Field label="What did you see?">
        <textarea className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Quick first step, good decisions in transition, needs work on the weak hand." />
      </Field>
      <button className="row" style={{ textAlign: 'left', margin: '4px 0 12px' }} onClick={() => setWatched(!watched)}>
        <span className={`check${watched ? ' on' : ''}`}>{watched ? '✓' : ''}</span>
        <span className="small bold">I officiated or watched this player in a game or training session.</span>
      </button>
      {error && <div className="error">{error}</div>}
      <button className="btn grad block" onClick={submit}>
        Send rating
      </button>
    </div>
  );
}

function roundAll(a: Attributes): Attributes {
  const out = { ...a };
  for (const x of ATTRS) out[x.key] = Math.round(a[x.key]);
  return out;
}
