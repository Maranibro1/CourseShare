import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MiniCard, PlayerCard } from '../components/PlayerCard';
import { Avatar, Empty, Field, Sheet, Stepper, TopBar, Verified } from '../components/ui';
import { SPORTS, SPORT_BY_ID, country, type SportId } from '../data/sports';
import { dateOnly, when } from '../lib/format';
import { ageFrom } from '../lib/progress';
import { ME, myRating, roleOf, useApp } from '../lib/store';
import type { OpportunityKind } from '../lib/types';
import { personById, rating, useView } from '../lib/view';
import { KIND_INFO, eligibility, statusTag } from './Play';

export function OpportunityScreen() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [applying, setApplying] = useState(false);
  const [note, setNote] = useState('');
  const o = v.opportunities.find((x) => x.id === id);
  if (!o) return <div className="screen no-nav"><TopBar title="Opportunity" /><Empty emoji="🤷" title="This opportunity is no longer open" /></div>;

  const profile = s.profile!;
  const me = v.me!;
  const k = KIND_INFO[o.kind];
  const coach = o.coachId === ME ? me : personById(v, o.coachId);
  const app = s.applications.find((a) => a.opportunityId === o.id && a.status !== 'declined') ?? s.applications.find((a) => a.opportunityId === o.id);
  const issues = eligibility(o, myRating(s), ageFrom(profile.birthDate), profile.position);
  const applicants = v.applications
    .filter((a) => a.opportunityId === o.id)
    .map((a) => ({ a, p: personById(v, a.personId) }))
    .filter((x): x is { a: typeof x.a; p: NonNullable<typeof x.p> } => Boolean(x.p))
    .sort((x, y) => rating(y.p) - rating(x.p));
  const canApply = roleOf(profile) === 'athlete' && profile.sport === o.sport;

  return (
    <div className="screen no-nav">
      <TopBar title={k.label} />
      <div className="hero" style={{ background: `linear-gradient(135deg, ${k.color}, ${SPORT_BY_ID[o.sport].color})` }}>
        <div style={{ fontSize: 40 }}>{k.emoji}</div>
        <h1 style={{ marginTop: 4 }}>{o.title}</h1>
        <div className="small bold" style={{ opacity: 0.9, marginTop: 4 }}>
          {SPORT_BY_ID[o.sport].emoji} {o.org}
        </div>
      </div>

      <div className="grid2 section">
        <div className="stat">
          <div className="l">When</div>
          <div className="bold">{when(o.at)}</div>
        </div>
        <div className="stat">
          <div className="l">Where</div>
          <div className="bold">
            {country(o.country).flag} {o.city}
          </div>
        </div>
        <div className="stat">
          <div className="l">Level</div>
          <div className="bold">{o.minRating ? `${o.minRating}+ rating` : 'All levels'}</div>
        </div>
        <div className="stat">
          <div className="l">Ages · spots</div>
          <div className="bold">
            {o.ageMin}–{o.ageMax} · {o.spots}
          </div>
        </div>
      </div>

      <div className="card section">
        <h3 style={{ marginBottom: 6 }}>About</h3>
        <p>{o.description}</p>
        {o.positions.length > 0 && (
          <div className="chip-wrap" style={{ marginTop: 10 }}>
            {o.positions.map((p) => (
              <span key={p} className="tag">
                {SPORT_BY_ID[o.sport].positions.find((x) => x.id === p)?.name ?? p}
              </span>
            ))}
          </div>
        )}
      </div>

      {coach && !o.mine && (
        <Link to={`/player/${coach.id}`} className="card tap row">
          <Avatar photo={coach.photo} spec={coach.avatar} size={44} />
          <div className="grow">
            <b>
              {coach.name}
              {coach.verified && <Verified />}
            </b>
            <div className="small muted">Coach · reviews applications</div>
          </div>
          <button
            className="btn soft xs"
            onClick={(e) => {
              e.preventDefault();
              nav(`/chat/${coach.id}`);
            }}
          >
            Message
          </button>
        </Link>
      )}

      {o.mine ? (
        <div className="section">
          <h3 style={{ marginBottom: 10 }}>Applicants ({applicants.length})</h3>
          {applicants.length === 0 ? (
            <div className="card small muted center">No applications yet. Athletes with accounts on this phone can apply, and you’ll get a notification for each one.</div>
          ) : (
            <div className="stack-sm">
              {applicants.map(({ a, p }) => (
                <div key={a.id} className="card row" style={{ gap: 12 }}>
                  <MiniCard p={p} onClick={() => nav(`/player/${p.id}`)} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b className="ellipsis" style={{ display: 'block' }}>{p.name}</b>
                    <div className="tiny muted">Rated {rating(p)} · applied {dateOnly(a.at)}</div>
                    {a.note && <div className="small" style={{ marginTop: 4 }}>“{a.note}”</div>}
                    <div style={{ marginTop: 6 }}>{statusTag(a)}</div>
                    {(a.status === 'sent' || a.status === 'viewed') && (
                      <div className="row" style={{ gap: 6, marginTop: 8 }}>
                        <button className="btn danger xs" onClick={() => { s.decideApplication(a.personId, o.id, false); s.showToast('Declined. They got a message.'); }}>Decline</button>
                        <button className="btn grad xs" onClick={() => { s.decideApplication(a.personId, o.id, true); s.showToast(`${p.name.split(' ')[0]} accepted ✅`); }}>Accept</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          <button className="btn ghost sm section" onClick={() => { s.deleteOpportunity(o.id); nav(-1); }}>Close this opportunity</button>
        </div>
      ) : (
        <div className="section">
          {app ? (
            <div className="card center">
              <div className="small muted bold">YOUR APPLICATION</div>
              <div style={{ margin: '8px 0' }}>{statusTag(app)}</div>
              <p className="small muted">Sent {dateOnly(app.at)} with your {app.ratingAtApply}-rated card.</p>
              {app.status === 'declined' && (
                <button className="btn soft sm" style={{ marginTop: 10 }} onClick={() => setApplying(true)}>
                  Apply again
                </button>
              )}
              {(app.status === 'sent' || app.status === 'viewed') && (
                <button className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => s.withdraw(app.id)}>
                  Withdraw
                </button>
              )}
            </div>
          ) : (
            canApply ? <>
              {issues.length > 0 && (
                <div className="card flat small" style={{ background: '#fff8e6', borderColor: '#ffe3a3', marginBottom: 12 }}>
                  ⚠️ Heads up: {issues.join(' · ')}. You can still apply, but they may say no.
                </div>
              )}
              <button className="btn grad block" onClick={() => setApplying(true)}>
                🃏 Apply with my card
              </button>
            </> : (
              <div className="card small muted center">Only {SPORT_BY_ID[o.sport].name} athlete accounts can apply.</div>
            )
          )}
        </div>
      )}

      <Sheet open={applying} onClose={() => setApplying(false)} title="Apply with your card">
        <div style={{ width: '64%', margin: '0 auto 14px' }}>
          <PlayerCard p={me} flippable={false} />
        </div>
        <Field label="Add a short note (optional)">
          <textarea className="input" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder={`Why you'd be great for ${o.org}`} />
        </Field>
        <p className="small muted" style={{ marginBottom: 12 }}>
          The coach sees your card, stats, highlights and level.
        </p>
        <button
          className="btn grad block"
          onClick={() => {
            if (app?.status === 'declined') s.withdraw(app.id);
            s.apply(o.id, note.trim());
            setApplying(false);
            s.showToast('Application sent 🚀');
          }}
        >
          Send application
        </button>
      </Sheet>
    </div>
  );
}

export function NewOpportunity() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const [kind, setKind] = useState<OpportunityKind>('tryout');
  const [sport, setSport] = useState<SportId>(profile.sport);
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState(s.myTeams[0]?.name ?? '');
  const [date, setDate] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  const [time, setTime] = useState('10:00');
  const [minRating, setMinRating] = useState(50);
  const [ageMin, setAgeMin] = useState(15);
  const [ageMax, setAgeMax] = useState(25);
  const [spots, setSpots] = useState(3);
  const [positions, setPositions] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  function save() {
    if (title.trim().length < 3) return setError('Add a title.');
    if (org.trim().length < 2) return setError('Add your club or team name.');
    const at = new Date(`${date}T${time}`).getTime();
    if (!Number.isFinite(at) || at < Date.now()) return setError('Pick a date in the future.');
    if (ageMin > ageMax) return setError('Minimum age is above the maximum.');
    const id = s.createOpportunity({
      kind,
      sport,
      title: title.trim(),
      org: org.trim(),
      city: profile.city,
      country: profile.country,
      at,
      minRating: kind === 'camp' ? 0 : minRating,
      ageMin,
      ageMax,
      positions,
      spots,
      description: description.trim() || 'Apply with your player card.',
    });
    s.showToast('Posted! Players can apply now.');
    nav(`/opportunity/${id}`, { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Post an opportunity" />
      <div className="chips">
        {(Object.keys(KIND_INFO) as OpportunityKind[]).map((k) => (
          <button key={k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
            {KIND_INFO[k].emoji} {KIND_INFO[k].label}
          </button>
        ))}
      </div>
      <div className="section">
        <Field label="Sport">
          <select className="input" value={sport} onChange={(e) => { setSport(e.target.value as SportId); setPositions([]); }}>
            {SPORTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.emoji} {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. U18 open tryout" />
        </Field>
        <Field label="Club or team">
          <input className="input" value={org} onChange={(e) => setOrg(e.target.value)} />
        </Field>
        <div className="grid2">
          <Field label="Date">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Time">
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <div className="card stack">
          {kind !== 'camp' && (
            <div className="row between">
              <b>Minimum rating</b>
              <Stepper value={minRating} onChange={setMinRating} min={30} max={95} />
            </div>
          )}
          <div className="row between">
            <b>Min age</b>
            <Stepper value={ageMin} onChange={setAgeMin} min={8} max={60} />
          </div>
          <div className="row between">
            <b>Max age</b>
            <Stepper value={ageMax} onChange={setAgeMax} min={8} max={60} />
          </div>
          <div className="row between">
            <b>Spots</b>
            <Stepper value={spots} onChange={setSpots} min={1} max={50} />
          </div>
        </div>
        <h3 style={{ margin: '16px 0 8px' }}>Positions (none = any)</h3>
        <div className="chip-wrap">
          {SPORT_BY_ID[sport].positions.map((p) => {
            const on = positions.includes(p.id);
            return (
              <button key={p.id} className={`chip wrap${on ? ' on' : ''}`} onClick={() => setPositions(on ? positions.filter((x) => x !== p.id) : [...positions, p.id])}>
                {p.name}
              </button>
            );
          })}
        </div>
        <div className="section">
          <Field label="Description">
            <textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What to bring, what you look for…" />
          </Field>
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn grad block" style={{ marginTop: 10 }} onClick={save}>
          Post opportunity
        </button>
      </div>
    </div>
  );
}
