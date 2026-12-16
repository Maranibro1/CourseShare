import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ICamera } from '../components/Icons';
import { Field, Stepper, TopBar } from '../components/ui';
import { COUNTRIES, SPORTS, SPORT_BY_ID, country, type SportId } from '../data/sports';
import { squareDataUrl } from '../lib/media';
import { useApp } from '../lib/store';
import { ROLES, type Profile, type Role } from '../lib/types';

export function EditProfile() {
  const nav = useNavigate();
  const s = useApp();
  const p = s.profile!;
  const [name, setName] = useState(p.name);
  const [bio, setBio] = useState(p.bio);
  const [city, setCity] = useState(p.city);
  const [countryCode, setCountry] = useState(p.country);
  const [sport, setSport] = useState<SportId>(p.sport);
  const [sports, setSports] = useState<SportId[]>(p.sports);
  const [position, setPosition] = useState(p.position);
  const [heightCm, setHeight] = useState(p.heightCm);
  const [weightKg, setWeight] = useState(p.weightKg);
  const [dominant, setDominant] = useState<Profile['dominant']>(p.dominant);
  const [roles, setRoles] = useState<Role[]>(p.roles);
  const [photo, setPhoto] = useState(p.photo);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function save() {
    if (name.trim().length < 2) return setError('Enter your name.');
    if (!roles.length) return setError('Pick at least one role.');
    s.updateProfile({
      name: name.trim(),
      bio: bio.trim(),
      city: city.trim() || p.city,
      country: countryCode,
      sport,
      sports: [sport, ...sports.filter((x) => x !== sport)],
      position,
      heightCm,
      weightKg,
      dominant,
      roles,
      photo,
    });
    s.showToast('Profile saved');
    nav(-1);
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Edit profile" right={<button className="btn grad sm" onClick={save}>Save</button>} />
      <div className="row" style={{ marginBottom: 18 }}>
        <button onClick={() => fileRef.current?.click()} style={{ width: 88, height: 88, borderRadius: '50%', overflow: 'hidden', background: '#fff', boxShadow: 'var(--shadow)', display: 'grid', placeItems: 'center' }} aria-label="Change photo">
          {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ICamera width={30} height={30} color="var(--violet)" />}
        </button>
        <div className="stack-sm">
          <button className="btn soft sm" onClick={() => fileRef.current?.click()}>
            Change photo
          </button>
          {photo && (
            <button className="btn ghost xs" onClick={() => setPhoto(undefined)}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setPhoto(await squareDataUrl(f).catch(() => photo));
          }}
        />
      </div>
      <Field label="Name">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Bio">
        <textarea className="input" value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} placeholder="One line about you as a player" />
      </Field>
      <div className="grid2">
        <Field label="Country">
          <select className="input" value={countryCode} onChange={(e) => { setCountry(e.target.value); setCity(country(e.target.value).cities[0]); }}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="City">
          <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
      </div>
      <h3 style={{ margin: '6px 0 10px' }}>Roles</h3>
      <div className="chip-wrap">
        {ROLES.map((r) => {
          const on = roles.includes(r.id);
          return (
            <button key={r.id} className={`chip wrap${on ? ' on' : ''}`} onClick={() => setRoles(on ? roles.filter((x) => x !== r.id) : [...roles, r.id])}>
              {r.emoji} {r.name}
            </button>
          );
        })}
      </div>
      <h3 style={{ margin: '18px 0 10px' }}>Main sport</h3>
      <div className="chip-wrap">
        {SPORTS.map((x) => (
          <button
            key={x.id}
            className={`chip wrap${sport === x.id ? ' on' : ''}`}
            onClick={() => {
              setSport(x.id);
              if (x.id !== sport) setPosition(x.positions[0].id);
              if (!sports.includes(x.id)) setSports([...sports, x.id]);
            }}
          >
            {x.emoji} {x.name}
          </button>
        ))}
      </div>
      {sport !== p.sport && <p className="tiny muted" style={{ marginTop: 6 }}>Changing your main sport builds a new training plan. Your XP and level stay.</p>}
      <h3 style={{ margin: '18px 0 10px' }}>Position</h3>
      <div className="chip-wrap">
        {SPORT_BY_ID[sport].positions.map((x) => (
          <button key={x.id} className={`chip wrap${position === x.id ? ' on' : ''}`} onClick={() => setPosition(x.id)}>
            {x.name}
          </button>
        ))}
      </div>
      <h3 style={{ margin: '18px 0 10px' }}>Other sports</h3>
      <div className="chip-wrap">
        {SPORTS.filter((x) => x.id !== sport).map((x) => {
          const on = sports.includes(x.id);
          return (
            <button key={x.id} className={`chip wrap${on ? ' on' : ''}`} onClick={() => setSports(on ? sports.filter((y) => y !== x.id) : [...sports, x.id])}>
              {x.emoji} {x.name}
            </button>
          );
        })}
      </div>
      <div className="card stack section">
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
      {error && <div className="error">{error}</div>}
      <button className="btn grad block section" onClick={save}>
        Save changes
      </button>
    </div>
  );
}
