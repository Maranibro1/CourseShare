import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Field, Segmented, Sheet, Toggle, TopBar } from '../components/ui';
import { clearAll } from '../lib/persist';
import { ageFrom } from '../lib/progress';
import { useApp } from '../lib/store';
import { personById, useView } from '../lib/view';

export function Settings() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const settings = s.settings;
  const minor = ageFrom(profile.birthDate) < 18;
  const parent = profile.parent;
  const [key, setKey] = useState(settings.claudeKey);
  const [showKey, setShowKey] = useState(false);
  const [pinSheet, setPinSheet] = useState<null | 'set' | 'unlock'>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocked, setUnlocked] = useState(!parent?.pin);
  const v = useView();

  function savePin() {
    if (!/^\d{4}$/.test(pin)) return setPinError('Use 4 digits.');
    if (pinSheet === 'set') {
      s.updateProfile({ parent: parent ? { ...parent, pin } : parent });
      setUnlocked(false);
      s.showToast('Parent PIN set');
    } else {
      if (pin !== parent?.pin) return setPinError('Wrong PIN.');
      setUnlocked(true);
    }
    setPin('');
    setPinError('');
    setPinSheet(null);
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Settings" />
      <button className="card tap row" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav('/edit-profile')}>
        <Avatar photo={profile.photo} spec={profile.avatar} size={52} />
        <span className="grow">
          <b>{profile.name}</b>
          <div className="small muted">@{profile.username} · edit profile, sports and roles</div>
        </span>
      </button>

      <div className="section-head section"><h3>App</h3></div>
      <div className="card stack-sm">
        <Toggle on={settings.lowData} onChange={(lowData) => s.setSettings({ lowData })} label="Low-data mode" />
        <p className="tiny muted" style={{ marginTop: -4 }}>Smaller photos and recordings, no video preloading and fewer images in the feed. Good on slow or expensive mobile data.</p>
        <Toggle on={settings.haptics} onChange={(haptics) => s.setSettings({ haptics })} label="Vibrate during drills" />
        <div>
          <div className="small bold" style={{ marginBottom: 6 }}>Units</div>
          <Segmented
            value={settings.units}
            onChange={(units) => s.setSettings({ units })}
            options={[
              { id: 'metric', label: 'cm · kg' },
              { id: 'imperial', label: 'ft · lb' },
            ]}
          />
        </div>
      </div>

      <div className="section-head section"><h3>🤖 AI coach</h3></div>
      <div className="card">
        <p className="small">
          The coach works offline with built-in advice. For full answers from Claude, paste an Anthropic API key. It's stored only on this phone and sent only to Anthropic.
        </p>
        <Field label="Anthropic API key">
          <div className="row">
            <input
              className="input grow"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value.trim())}
              placeholder="sk-ant-…"
            />
            <button className="btn ghost sm" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Show'}</button>
          </div>
        </Field>
        <div className="btn-row">
          {settings.claudeKey && (
            <button className="btn ghost sm" onClick={() => { setKey(''); s.setSettings({ claudeKey: '' }); s.showToast('Key removed'); }}>Remove</button>
          )}
          <button
            className="btn grad sm"
            disabled={key === settings.claudeKey}
            onClick={() => {
              if (key && !key.startsWith('sk-ant-')) return s.showToast('That does not look like an Anthropic key');
              s.setSettings({ claudeKey: key });
              s.showToast(key ? 'Claude connected' : 'Key removed');
            }}
          >
            Save key
          </button>
        </div>
        <p className="tiny muted" style={{ marginTop: 8 }}>Status: {settings.claudeKey ? '✅ Claude is on' : 'Offline coach'}. Usage is billed to the key's Anthropic account.</p>
      </div>

      {minor && parent && (
        <>
          <div className="section-head section"><h3>🛡️ Parent controls</h3></div>
          <div className="card stack-sm">
            <p className="small">
              Consent given by <b>{parent.name}</b> ({parent.email}) on {new Date(parent.consentAt).toLocaleDateString()}.
            </p>
            {unlocked ? (
              <>
                <Toggle
                  on={parent.allowAllMessages}
                  onChange={(allowAllMessages) => s.updateProfile({ parent: { ...parent, allowAllMessages } })}
                  label="Allow messages with anyone"
                />
                <p className="tiny muted" style={{ marginTop: -4 }}>Off: only coaches, clubs and leagues can be messaged.</p>
                <div className="btn-row">
                  <button className="btn soft sm" onClick={() => { setPinSheet('set'); setPinError(''); }}>{parent.pin ? 'Change PIN' : 'Set a parent PIN'}</button>
                  {parent.pin && <button className="btn ghost sm" onClick={() => setUnlocked(false)}>Lock</button>}
                </div>
              </>
            ) : (
              <button className="btn soft block" onClick={() => { setPinSheet('unlock'); setPinError(''); }}>🔒 Enter parent PIN to change</button>
            )}
          </div>
        </>
      )}

      {s.blocked.length > 0 && (
        <>
          <div className="section-head section"><h3>Blocked</h3></div>
          <div className="card" style={{ padding: '4px 12px' }}>
            {s.blocked.map((id) => {
              const p = personById(v, id) ?? (s.directory[id]?.profile ? { name: s.directory[id].profile!.name } : undefined);
              return (
                <div key={id} className="list-item">
                  <span className="grow bold">{p?.name ?? 'Unknown'}</span>
                  <button className="btn ghost xs" onClick={() => s.unblock(id)}>Unblock</button>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="section-head section"><h3>About</h3></div>
      <div className="card small stack-sm">
        <p>
          <b>Sports App</b> keeps every account, card, post and video on this phone. There is no sample data: every person, team, league,
          game, store and post you see was made by an account on this phone. Sharing with other phones needs the online backend in the
          project’s next steps.
        </p>
        <p>Payments are demos: no money is charged and no card details are collected.</p>
        <p>Referee certificates are for officiating on Sports App and are not national federation licences.</p>
      </div>

      <button
        className="btn danger block section"
        onClick={async () => {
          if (!confirm(`Delete ${s.profile?.name ?? 'this account'}, its videos and data from this phone? Other accounts stay. This cannot be undone.`)) return;
          if (s.profile) await s.deleteAccount(s.profile.id);
          nav('/welcome', { replace: true });
        }}
      >
        Delete this account
      </button>
      <button
        className="btn ghost block"
        style={{ marginTop: 8 }}
        onClick={async () => {
          if (!confirm('Delete EVERY account, video and all app data on this phone? This cannot be undone.')) return;
          await clearAll();
          s.reset();
          nav('/welcome', { replace: true });
        }}
      >
        Delete all accounts on this phone
      </button>

      <Sheet open={!!pinSheet} onClose={() => setPinSheet(null)} title={pinSheet === 'set' ? 'Set parent PIN' : 'Parent PIN'}>
        <input
          className="input"
          inputMode="numeric"
          type="password"
          maxLength={4}
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          placeholder="4 digits"
          style={{ textAlign: 'center', fontSize: 28, letterSpacing: 12 }}
        />
        {pinError && <div className="error" style={{ marginTop: 8 }}>{pinError}</div>}
        <button className="btn grad block" style={{ marginTop: 12 }} onClick={savePin}>{pinSheet === 'set' ? 'Save PIN' : 'Unlock'}</button>
      </Sheet>
    </div>
  );
}
