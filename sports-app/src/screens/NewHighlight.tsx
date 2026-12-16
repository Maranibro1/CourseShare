import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IVideo } from '../components/Icons';
import { Field, TopBar } from '../components/ui';
import { SPORT_BY_ID } from '../data/sports';
import { clock } from '../lib/format';
import { videoInfo } from '../lib/media';
import { saveMedia } from '../lib/persist';
import { uid } from '../lib/rng';
import { useApp } from '../lib/store';

const MAX_MB = 150;

export function NewHighlight() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [info, setInfo] = useState<{ thumb: string; duration: number } | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  async function pick(f: File | undefined) {
    setError('');
    if (!f) return;
    if (!f.type.startsWith('video/')) return setError('Pick a video file.');
    if (f.size > MAX_MB * 1024 * 1024) return setError(`That video is over ${MAX_MB} MB. Trim it first.`);
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setInfo(await videoInfo(f));
  }

  async function save() {
    if (!file) return setError('Pick a video first.');
    if (title.trim().length < 2) return setError('Give your highlight a title.');
    setBusy(true);
    try {
      const key = uid('vid');
      await saveMedia(key, file);
      s.addHighlight({
        id: uid('h'),
        title: title.trim(),
        at: Date.now(),
        videoKey: key,
        thumb: info?.thumb,
        duration: info?.duration ?? 0,
        views: 0,
        sport: profile.sport,
      });
      if (preview) URL.revokeObjectURL(preview);
      s.showToast('Highlight posted 🎬');
      nav('/me', { replace: true });
    } catch {
      setError('Could not save the video. Your phone may be out of space.');
      setBusy(false);
    }
  }

  return (
    <div className="screen no-nav">
      <TopBar title="New highlight" sub={`${SPORT_BY_ID[profile.sport].emoji} Shown on your card and in the feed`} />
      {preview ? (
        <video src={preview} controls playsInline style={{ width: '100%', borderRadius: 22, background: '#000', maxHeight: '55vh' }} />
      ) : (
        <button className="card center" style={{ width: '100%', padding: 40, border: '2.5px dashed var(--line)', boxShadow: 'none' }} onClick={() => inputRef.current?.click()}>
          <IVideo width={48} height={48} color="var(--violet)" />
          <h3 style={{ marginTop: 10 }}>Pick or record a video</h3>
          <p className="small muted">Your best plays: a montage or one moment. Up to {MAX_MB} MB.</p>
        </button>
      )}
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      {preview && (
        <div className="row between small" style={{ marginTop: 8 }}>
          <span className="muted bold">{info ? `Length ${clock(info.duration)}` : 'Reading video…'}</span>
          <button className="bold" style={{ color: 'var(--violet)' }} onClick={() => inputRef.current?.click()}>
            Choose another
          </button>
        </div>
      )}
      <div className="section">
        <Field label="Title">
          <input className="input" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Crossover and finish vs Lions" />
        </Field>
        <p className="tiny muted" style={{ marginBottom: 12 }}>
          Videos are saved on this phone. Posting earns XP and helps coaches see what you can do.
        </p>
        {error && <div className="error" style={{ marginBottom: 10 }}>{error}</div>}
        <button className="btn grad block" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Post highlight'}
        </button>
      </div>
    </div>
  );
}
