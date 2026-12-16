import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayerCard } from '../components/PlayerCard';
import { Confetti } from '../components/Confetti';
import { IBack, ICamera } from '../components/Icons';
import { Field, Stepper } from '../components/ui';
import { CameraCapture } from '../components/CameraCapture';
import { COUNTRIES, SPORTS, country, type SportId, SPORT_BY_ID } from '../data/sports';
import { GOALS, type Goal } from '../lib/plan';
import { EXPERIENCE, START_RATING, ageFrom, startingAttributes, type Experience } from '../lib/progress';
import { uid } from '../lib/rng';
import { useApp } from '../lib/store';
import { ROLES, type Person, type Profile, type Role } from '../lib/types';

type Step = 'roles' | 'about' | 'sport' | 'photo' | 'level' | 'goal' | 'parent' | 'reveal';

const JERSEYS = ['#6C4BFF', '#FF4FA3', '#FF7A1A', '#12C26B', '#2F80FF', '#14102E'];

export function Onboarding() {
  const nav = useNavigate();
  const complete = useApp((s) => s.completeOnboarding);
  const [step, setStep] = useState<Step>('roles');
  const [role, setRole] = useState<Role>('athlete');
  const roles: Role[] = [role];
  const directory = useApp((s) => s.directory);
  const taken = new Set(Object.values(directory).map((d) => d.profile?.username));
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [countryCode, setCountry] = useState('KE');
  const [city, setCity] = useState('Nairobi');
  const [sport, setSport] = useState<SportId>('basketball');
  const [position, setPosition] = useState('PG');
  const [heightCm, setHeight] = useState(175);
  const [weightKg, setWeight] = useState(68);
  const [dominant, setDominant] = useState<Profile['dominant']>('Right');
  const [photo, setPhoto] = useState<string | undefined>();
  const [experience, setExperience] = useState<Experience>('amateur');
  const [goal, setGoal] = useState<Goal>('allround');
  const [days, setDays] = useState(4);
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [jersey] = useState(() => JERSEYS[Math.floor(Math.random() * JERSEYS.length)]);
  const [number] = useState(() => 1 + Math.floor(Math.random() * 98));
  const [camera, setCamera] = useState(false);

  const isAthlete = role === 'athlete';
  const age = ageFrom(birthDate);
  const minor = birthDate !== '' && age < 18;

  const steps: Step[] = useMemo(() => {
    const list: Step[] = ['roles', 'about', 'sport', 'photo'];
    if (isAthlete) list.push('level', 'goal');
    if (minor) list.push('parent');
    list.push('reveal');
    return list;
  }, [isAthlete, minor]);
  const index = steps.indexOf(step);

  const attrs = useMemo(() => startingAttributes(), []);
  const profileId = useMemo(() => uid('u'), []);

  const preview: Person = {
    id: 'me',
    name: name.trim() || 'Your Name',
    username: username || 'you',
    country: countryCode,
    city,
    roles,
    sport,
    position,
    age: age || 16,
    heightCm,
    weightKg,
    attrs,
    xp: 0,
    verified: false,
    followers: 0,
    bio: '',
    avatar: { skin: 2, hair: 1, jersey, number },
    photo,
    totals: {},
    games: 0,
  };

  function validate(): string {
    switch (step) {
      case 'roles':
        return '';
      case 'about': {
        if (name.trim().length < 2) return 'Enter your name.';
        if (!/^[a-z0-9_]{3,20}$/.test(username)) return 'Username: 3–20 letters, numbers or _.';
        if (taken.has(username)) return 'Another account on this phone already uses that username.';
        if (!birthDate) return 'Enter your date of birth.';
        if (age < 8 || age > 100) return 'Check your date of birth.';
        if (!city.trim()) return 'Enter your city.';
        return '';
      }
      case 'photo':
        return photo ? '' : 'Take a photo with the camera to continue.';
      case 'parent': {
        if (parentName.trim().length < 2) return 'Enter your parent or guardian’s name.';
        if (!/^\S+@\S+\.\S+$/.test(parentEmail)) return 'Enter a valid email for your parent or guardian.';
        if (!consent) return 'Your parent or guardian needs to agree.';
        return '';
      }
      default:
        return '';
    }
  }

  function next() {
    const e = validate();
    setError(e);
    if (e) return;
    if (step === 'reveal') return finish();
    setStep(steps[index + 1]);
    window.scrollTo(0, 0);
  }

  function back() {
    setError('');
    if (index === 0) nav('/welcome');
    else setStep(steps[index - 1]);
  }

  function finish() {
    const profile: Profile = {
      id: profileId,
      name: name.trim(),
      username,
      birthDate,
      country: countryCode,
      city: city.trim(),
      roles,
      sport,
      sports: [sport],
      position,
      heightCm,
      weightKg,
      dominant,
      photo,
      bio: '',
      experience: isAthlete ? experience : 'beginner',
      goal,
      daysPerWeek: days,
      avatar: { skin: 2, hair: 1, jersey, number },
      parent: minor ? { name: parentName.trim(), email: parentEmail.trim(), consentAt: Date.now(), allowAllMessages: false } : undefined,
      createdAt: Date.now(),
    };
    complete(profile);
    nav('/', { replace: true });
  }

  return (
    <div className="screen no-nav">
      <div className="topbar">
        <button className="icon-btn" onClick={back} aria-label="Back">
          <IBack />
        </button>
        <div className="grow">
          <div className="steps-dots">
            {steps.map((s, i) => (
              <i key={s} className={i <= index ? 'on' : ''} />
            ))}
          </div>
        </div>
        <div style={{ width: 42 }} />
      </div>

      {step === 'roles' && (
        <>
          <h1>What do you want to do?</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            Pick one. Each account has one role and one sport. Want another? Add a second account later from the Me page.
          </p>
          <div className="stack-sm" role="radiogroup" aria-label="Role">
            {ROLES.map((r) => {
              const on = role === r.id;
              return (
                <button
                  key={r.id}
                  role="radio"
                  aria-checked={on}
                  className={`option${on ? ' on' : ''}`}
                  style={{ width: '100%', display: 'flex', gap: 12, alignItems: 'center' }}
                  onClick={() => setRole(r.id)}
                >
                  <span style={{ fontSize: 28 }}>{r.emoji}</span>
                  <span className="grow">
                    <b>{r.name}</b>
                    <div className="small muted">{r.hint}</div>
                  </span>
                  <span className={`check${on ? ' on' : ''}`}>{on ? '✓' : ''}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {step === 'about' && (
        <>
          <h1>About you</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            This goes on your card.
          </p>
          <Field label="Full name">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Amani Otieno" autoComplete="name" />
          </Field>
          <Field label="Username">
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              placeholder="e.g. amani23"
              autoCapitalize="none"
            />
          </Field>
          <Field label="Date of birth">
            <input className="input" type="date" value={birthDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBirthDate(e.target.value)} />
          </Field>
          <div className="grid2">
            <Field label="Country">
              <select
                className="input"
                value={countryCode}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setCity(country(e.target.value).cities[0]);
                }}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="City">
              <input className="input" value={city} onChange={(e) => setCity(e.target.value)} list="cities" />
              <datalist id="cities">
                {country(countryCode).cities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>
          {minor && (
            <div className="card flat small" style={{ background: '#fff8e6', borderColor: '#ffe3a3' }}>
              🛡️ You’re under 18, so we’ll ask a parent or guardian to agree, and messages are limited to coaches, clubs and leagues.
            </div>
          )}
        </>
      )}

      {step === 'sport' && (
        <>
          <h1>Pick your sport</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            {isAthlete ? 'Your sport sets your card, rankings and training.' : role === 'fan' ? 'The sport you follow most.' : 'The sport you work in. One sport per account.'}
          </p>
          <div className="option-grid">
            {SPORTS.map((s) => (
              <button
                key={s.id}
                className={`option${sport === s.id ? ' on' : ''}`}
                onClick={() => {
                  setSport(s.id);
                  setPosition(s.positions[0].id);
                }}
                style={sport === s.id ? { borderColor: s.color, background: s.color + '18' } : undefined}
              >
                <span className="emoji">{s.emoji}</span>
                <b>{s.name}</b>
              </button>
            ))}
          </div>
          {isAthlete && <h3 style={{ margin: '20px 0 10px' }}>Your position</h3>}
          {isAthlete && <div className="chip-wrap">
            {SPORT_BY_ID[sport].positions.map((p) => (
              <button key={p.id} className={`chip wrap${position === p.id ? ' on' : ''}`} onClick={() => setPosition(p.id)}>
                {p.name}
              </button>
            ))}
          </div>}
        </>
      )}

      {step === 'photo' && (
        <>
          <h1>{isAthlete ? 'Build your card' : 'Your profile photo'}</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            Take a clear photo of your face with the camera. Photos from your gallery aren’t accepted, so everyone’s picture is real and current.
          </p>
          <div className="row" style={{ marginBottom: 18 }}>
            <button
              onClick={() => setCamera(true)}
              style={{ width: 96, height: 96, borderRadius: '50%', overflow: 'hidden', background: '#fff', boxShadow: 'var(--shadow)', display: 'grid', placeItems: 'center', flexShrink: 0 }}
              aria-label="Take photo"
            >
              {photo ? <img src={photo} alt="Your photo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ICamera width={32} height={32} color="var(--violet)" />}
            </button>
            <div>
              <button className="btn grad sm" onClick={() => setCamera(true)}>
                {photo ? 'Retake photo' : 'Open camera'}
              </button>
              <p className="tiny muted" style={{ marginTop: 6 }}>
                It stays on this phone.
              </p>
            </div>
          </div>
          <CameraCapture open={camera} onClose={() => setCamera(false)} onPhoto={setPhoto} />
          {isAthlete && (
            <>
              <div className="card stack">
                <div className="row between">
                  <b>Height (cm)</b>
                  <Stepper value={heightCm} onChange={setHeight} min={120} max={230} />
                </div>
                <div className="row between">
                  <b>Weight (kg)</b>
                  <Stepper value={weightKg} onChange={setWeight} min={30} max={160} />
                </div>
                <div className="row between">
                  <b>Strong side</b>
                  <div className="chip-wrap">
                    {(['Right', 'Left', 'Both'] as const).map((d) => (
                      <button key={d} className={`chip${dominant === d ? ' on' : ''}`} onClick={() => setDominant(d)}>
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {step === 'level' && (
        <>
          <h1>Where are you now?</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            This sets how hard your training plan is. It does not change your rating.
          </p>
          <div className="option-grid">
            {EXPERIENCE.map((e) => (
              <button key={e.id} className={`option${experience === e.id ? ' on' : ''}`} onClick={() => setExperience(e.id)}>
                <b>{e.name}</b>
                <div className="small muted">{e.hint}</div>
              </button>
            ))}
          </div>
          <div className="card flat small" style={{ marginTop: 16 }}>
            <b>How ratings work</b>
            <div style={{ marginTop: 4 }}>
              Everyone starts at {START_RATING}. Your rating only goes up when you’re assessed: take the AI assessment (fitness and skill tests) or get rated by a certified referee after a game. Training earns XP and levels, not rating points.
            </div>
          </div>
        </>
      )}

      {step === 'goal' && (
        <>
          <h1>Your goal</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            We’ll build a personal 7-day plan around it.
          </p>
          <div className="option-grid">
            {GOALS.map((g) => (
              <button key={g.id} className={`option${goal === g.id ? ' on' : ''}`} onClick={() => setGoal(g.id)}>
                <span className="emoji">{g.emoji}</span>
                <b>{g.name}</b>
              </button>
            ))}
          </div>
          <div className="card row between" style={{ marginTop: 18 }}>
            <div>
              <b>Training days a week</b>
              <div className="small muted">Rest days are part of the plan</div>
            </div>
            <Stepper value={days} onChange={setDays} min={2} max={6} />
          </div>
        </>
      )}

      {step === 'parent' && (
        <>
          <h1>Parent or guardian</h1>
          <p className="muted" style={{ margin: '6px 0 16px' }}>
            You’re {age}. A parent or guardian needs to agree before you use Sports App.
          </p>
          <Field label="Their name">
            <input className="input" value={parentName} onChange={(e) => setParentName(e.target.value)} />
          </Field>
          <Field label="Their email">
            <input className="input" type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} autoCapitalize="none" />
          </Field>
          <div className="card flat stack-sm small">
            <b>What we do for under-18s</b>
            <div>• You can only message coaches, clubs and leagues.</div>
            <div>• Your exact birthday is never shown, only your age.</div>
            <div>• A parent PIN can be set in Settings to unlock more.</div>
          </div>
          <button className="row" style={{ marginTop: 14, textAlign: 'left' }} onClick={() => setConsent(!consent)}>
            <span className={`check${consent ? ' on' : ''}`}>{consent ? '✓' : ''}</span>
            <span className="small bold">I am this athlete’s parent or guardian and I agree to them using Sports App.</span>
          </button>
        </>
      )}

      {step === 'reveal' && (
        <>
          <Confetti />
          <h1 className="center">{isAthlete ? 'Your card is ready!' : 'You’re all set!'}</h1>
          <p className="muted center" style={{ margin: '6px 0 18px' }}>
            {isAthlete ? `You start at ${START_RATING}. Get assessed by the AI or a referee to climb.` : 'Welcome in. Everything you see is made by real people.'}
          </p>
          <div style={{ width: '78%', margin: '0 auto' }}>
            <PlayerCard p={preview} />
          </div>
        </>
      )}

      {error && (
        <div className="error center" style={{ marginTop: 14 }}>
          {error}
        </div>
      )}
      <button className={`btn block ${step === 'reveal' ? 'lime' : 'grad'}`} style={{ marginTop: 22 }} onClick={next}>
        {step === 'reveal' ? "Let's go! 🚀" : 'Continue'}
      </button>
    </div>
  );
}
