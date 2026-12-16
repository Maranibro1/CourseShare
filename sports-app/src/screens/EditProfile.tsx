import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ICamera } from '../components/Icons';
import { CameraCapture } from '../components/CameraCapture';
import { Field, Stepper, TopBar } from '../components/ui';
import { COUNTRIES, SPORT_BY_ID, country } from '../data/sports';
import { roleOf, useApp } from '../lib/store';
import { ROLES, type Profile } from '../lib/types';

export function EditProfile() {
  const nav = useNavigate();
  const s = useApp();
  const p = s.profile!;
  const [name, setName] = useState(p.name);
  const [bio, setBio] = useState(p.bio);
  const [city, setCity] = useState(p.city);
  const [countryCode, setCountry] = useState(p.country);
  const sport = p.sport;
  const role = roleOf(p);
  const [position, setPosition] = useState(p.position);
  const [heightCm, setHeight] = useState(p.heightCm);
  const [weightKg, setWeight] = useState(p.weightKg);
  const [dominant, setDominant] = useState<Profile['dominant']>(p.dominant);
  const [photo, setPhoto] = useState(p.photo);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState(false);

  function save() {
    if (name.trim().length < 2) return setError('Enter your name.');
    s.updateProfile({
      name: name.trim(),
      bio: bio.trim(),
      city: city.trim() || p.city,
      country: countryCode,
      position,
      heightCm,
      weightKg,
      dominant,
      photo,
    });
    s.showToast('Profile saved');
    nav(-1);
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Edit profile" right={<button className="btn grad sm" onClick={save}>Save</button>} />
      <div className="row" style={{ marginBottom: 18 }}>
        <button onClick={() => setCamera(true)} style={{ width: 88, height: 88, borderRadius: '50%', overflow: 'hidden', background: '#fff', boxShadow: 'var(--shadow)', display: 'grid', placeItems: 'center' }} aria-label="Take a new photo">
          {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ICamera width={30} height={30} color="var(--violet)" />}
        </button>
        <div className="stack-sm">
          <button className="btn soft sm" onClick={() => setCamera(true)}>
            Take a new photo
          </button>
          <span className="tiny muted">Camera only. Gallery photos aren’t accepted.</span>
        </div>
        <CameraCapture open={camera} onClose={() => setCamera(false)} onPhoto={setPhoto} />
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
      <div className="card flat row between" style={{ marginBottom: 10 }}>
        <div>
          <div className="tiny muted">Role and sport</div>
          <b>
            {ROLES.find((r) => r.id === role)?.emoji} {ROLES.find((r) => r.id === role)?.name} · {SPORT_BY_ID[sport].emoji} {SPORT_BY_ID[sport].name}
          </b>
        </div>
        <span className="tiny muted" style={{ maxWidth: 150, textAlign: 'right' }}>Fixed for this account. Add another account from Me.</span>
      </div>
      {role === 'athlete' && <h3 style={{ margin: '18px 0 10px' }}>Position</h3>}
      {role === 'athlete' && <div className="chip-wrap">
        {SPORT_BY_ID[sport].positions.map((x) => (
          <button key={x.id} className={`chip wrap${position === x.id ? ' on' : ''}`} onClick={() => setPosition(x.id)}>
            {x.name}
          </button>
        ))}
      </div>}
      {role === 'athlete' && <div className="card stack section">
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
      </div>}
      {error && <div className="error">{error}</div>}
      <button className="btn grad block section" onClick={save}>
        Save changes
      </button>
    </div>
  );
}
