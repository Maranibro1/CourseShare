import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FieldBackground } from '../components/Art';
import { IStop } from '../components/Icons';
import { Empty, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, type SportId } from '../data/sports';
import { gameLength } from '../data/time';
import { clock } from '../lib/format';
import { saveMedia } from '../lib/persist';
import { uid } from '../lib/rng';
import { useApp } from '../lib/store';
import { gameStatus, liveMinute, teamById, useView } from '../lib/view';
import { TeamBadge } from './Teams';

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/** Games made by accounts on this phone that are on now or later today. Nothing is simulated. */
export function Live() {
  const nav = useNavigate();
  const v = useView();
  const now = useNow(15_000);
  const [sport, setSport] = useState<SportId | 'all'>('all');
  const match = (id: SportId) => sport === 'all' || id === sport;
  const live = v.games.filter((g) => gameStatus(g, now) === 'live' && match(g.sport));
  const later = v.games.filter((g) => g.at > now && g.at < now + 7 * 24 * 3_600_000 && match(g.sport)).slice(0, 12);

  return (
    <div className="screen">
      <TopBar title="Live" right={<button className="btn warm sm" onClick={() => nav('/go-live')}>🎥 Record</button>} />
      <div className="chips">
        <button className={`chip${sport === 'all' ? ' on' : ''}`} onClick={() => setSport('all')}>All</button>
        {SPORTS.map((x) => (
          <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => setSport(x.id)}>{x.emoji} {x.name}</button>
        ))}
      </div>
      {live.length === 0 && (
        <Empty
          emoji="📺"
          title="Nothing on right now"
          body="Games appear here while they’re being played. They come from leagues, clubs and coaches with accounts on this phone."
        />
      )}
      <div className="stack-sm">
        {live.map((g) => {
          const home = teamById(v, g.homeId);
          const away = teamById(v, g.awayId);
          if (!home || !away) return null;
          return (
            <Link key={g.id} to={`/watch/${g.id}`} className="card tap" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ position: 'relative', height: 110, background: SPORT_BY_ID[g.sport].color }}>
                <div className="field-graphic" style={{ position: 'absolute', inset: 0, aspectRatio: 'auto', borderRadius: 0, boxShadow: 'none', opacity: 0.85 }}>
                  <FieldBackground sport={SPORT_BY_ID[g.sport]} />
                </div>
                <span className="tag live" style={{ position: 'absolute', top: 10, left: 10 }}>ON NOW · {liveMinute(g, now)}'</span>
              </div>
              <div className="row" style={{ padding: 12 }}>
                <TeamBadge team={home} size={32} />
                <b className="grow ellipsis">{home.name}</b>
                <span className="display" style={{ fontSize: 22 }}>{g.homeScore ?? 0} – {g.awayScore ?? 0}</span>
                <b className="grow ellipsis" style={{ textAlign: 'right' }}>{away.name}</b>
                <TeamBadge team={away} size={32} />
              </div>
            </Link>
          );
        })}
      </div>
      {later.length > 0 && (
        <div className="section">
          <div className="section-head"><h3>Coming up</h3></div>
          <div className="card" style={{ padding: '4px 12px' }}>
            {later.map((g) => (
              <Link key={g.id} to={`/game/${g.id}`} className="list-item">
                <span style={{ fontSize: 22 }}>{SPORT_BY_ID[g.sport].emoji}</span>
                <span className="grow small bold ellipsis">{teamById(v, g.homeId)?.name} vs {teamById(v, g.awayId)?.name}</span>
                <span className="tiny muted">{new Date(g.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="card flat section small">
        <b>About live video</b>
        <div style={{ marginTop: 4 }}>
          Recording a game with a burned-in scoreboard works now and saves to your highlights. Streaming video to other phones needs a streaming server, which is the next step for the app.
        </div>
      </div>
    </div>
  );
}

export function Watch() {
  const { id = '' } = useParams();
  const v = useView();
  const now = useNow(5_000);
  const g = v.games.find((x) => x.id === id);
  if (!g) return <div className="screen no-nav"><TopBar title="Live" /><Empty emoji="📺" title="Game not found" body="The organiser may have removed it." /></div>;
  const sp = SPORT_BY_ID[g.sport];
  const home = teamById(v, g.homeId);
  const away = teamById(v, g.awayId);
  if (!home || !away) return <div className="screen no-nav"><TopBar title="Live" /><Empty emoji="📺" title="Teams not found" /></div>;
  const len = gameLength(g.sport);
  const status = gameStatus(g, now);
  const minute = liveMinute(g, now);
  const progress = status === 'final' ? 1 : status === 'live' ? Math.min(1, minute / len) : 0;

  return (
    <div className="screen no-nav">
      <TopBar title={`${home.short} vs ${away.short}`} sub={`${sp.emoji} ${sp.name} · ${g.venue}`} />
      <div className="field-graphic" style={{ aspectRatio: '16/11', position: 'relative' }}>
        <FieldBackground sport={sp} />
        <div className="overlay-score">
          <span className="row" style={{ gap: 6 }}><TeamBadge team={home} size={26} /> {home.short}</span>
          <span className="display" style={{ fontSize: 24 }}>{g.homeScore ?? 0} – {g.awayScore ?? 0}</span>
          <span className="row" style={{ gap: 6 }}>{away.short} <TeamBadge team={away} size={26} /></span>
        </div>
        <span className={`tag ${status === 'live' ? 'live' : 'dark'}`} style={{ position: 'absolute', bottom: 10, left: 10 }}>
          {status === 'live' ? `ON NOW · ${minute}'` : status === 'final' ? 'FULL TIME' : 'NOT STARTED'}
        </span>
      </div>
      <div className="bar" style={{ marginTop: 10 }}>
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="card section small">
        The score here is the one the organiser enters. Live video isn’t streamed yet: it needs the streaming server described in the app’s next steps.
      </div>
      <Link to={`/game/${g.id}`} className="btn soft block section">Game details and tickets</Link>
    </div>
  );
}

function pickMime(): string {
  const options = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  if (typeof MediaRecorder === 'undefined') return '';
  return options.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

export function GoLive() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const board = useRef({ home: 'HOME', away: 'AWAY', hs: 0, as: 0, start: 0, recording: false });
  const [status, setStatus] = useState<'idle' | 'starting' | 'ready' | 'recording' | 'saving' | 'error'>('idle');
  const [error, setError] = useState('');
  const [home, setHome] = useState('HOME');
  const [away, setAway] = useState('AWAY');
  const [hs, setHs] = useState(0);
  const [as, setAs] = useState(0);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [elapsed, setElapsed] = useState(0);
  const [title, setTitle] = useState('');
  const sp = SPORT_BY_ID[profile.sport];

  board.current.home = home.slice(0, 10).toUpperCase();
  board.current.away = away.slice(0, 10).toUpperCase();
  board.current.hs = hs;
  board.current.as = as;

  async function start(face = facing) {
    setError('');
    setStatus('starting');
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This device does not allow camera access here.');
      setStatus('error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: face, width: { ideal: s.settings.lowData ? 640 : 1280 }, height: { ideal: s.settings.lowData ? 360 : 720 } },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setStatus('ready');
    } catch (e) {
      const name = (e as DOMException)?.name;
      setError(name === 'NotAllowedError' ? 'Camera or microphone permission was denied. Allow it in your phone settings and try again.' : 'Could not start the camera.');
      setStatus('error');
    }
  }

  // Draw the camera with the scoreboard burned in, so the saved video shows the score.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const v = videoRef.current;
      const c = canvasRef.current;
      if (v && c && v.videoWidth) {
        if (c.width !== v.videoWidth) {
          c.width = v.videoWidth;
          c.height = v.videoHeight;
        }
        const ctx = c.getContext('2d')!;
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const b = board.current;
        const w = c.width;
        const scale = w / 640;
        const h = 44 * scale;
        ctx.fillStyle = 'rgba(20,16,46,0.8)';
        ctx.beginPath();
        ctx.roundRect(12 * scale, 12 * scale, w - 24 * scale, h, 12 * scale);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `900 ${18 * scale}px Nunito, sans-serif`;
        ctx.textBaseline = 'middle';
        const y = 12 * scale + h / 2;
        ctx.textAlign = 'left';
        ctx.fillText(b.home, 26 * scale, y);
        ctx.textAlign = 'right';
        ctx.fillText(b.away, w - 26 * scale, y);
        ctx.textAlign = 'center';
        ctx.font = `${24 * scale}px "Fredoka One", sans-serif`;
        ctx.fillText(`${b.hs} – ${b.as}`, w / 2, y);
        if (b.recording) {
          const secs = (Date.now() - b.start) / 1000;
          ctx.fillStyle = '#FF3B5C';
          ctx.beginPath();
          ctx.arc(24 * scale, 12 * scale + h + 22 * scale, 6 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'left';
          ctx.font = `900 ${14 * scale}px Nunito, sans-serif`;
          ctx.fillText(`LIVE ${clock(secs)}`, 36 * scale, 12 * scale + h + 22 * scale);
        }
        ctx.textAlign = 'right';
        ctx.font = `900 ${12 * scale}px Nunito, sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText('Sports App', w - 16 * scale, c.height - 16 * scale);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(
    () => () => {
      if (recRef.current?.state === 'recording') recRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  useEffect(() => {
    if (status !== 'recording') return;
    const t = window.setInterval(() => setElapsed((Date.now() - board.current.start) / 1000), 500);
    return () => window.clearInterval(t);
  }, [status]);

  function record() {
    const c = canvasRef.current;
    const stream = streamRef.current;
    if (!c || !stream) return;
    const mime = pickMime();
    if (!mime || typeof c.captureStream !== 'function') {
      setError('Recording is not supported on this device.');
      return;
    }
    const out = c.captureStream(30);
    stream.getAudioTracks().forEach((t) => out.addTrack(t));
    const rec = new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: s.settings.lowData ? 1_000_000 : 2_500_000 });
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.start(1000);
    recRef.current = rec;
    board.current.start = Date.now();
    board.current.recording = true;
    setElapsed(0);
    setStatus('recording');
  }

  function stop() {
    const rec = recRef.current;
    if (!rec) return;
    const duration = (Date.now() - board.current.start) / 1000;
    board.current.recording = false;
    const thumb = canvasRef.current?.toDataURL('image/jpeg', 0.7);
    setStatus('saving');
    rec.onstop = async () => {
      const blob = new Blob(chunks.current, { type: rec.mimeType || 'video/webm' });
      if (blob.size < 1000) {
        setError('Nothing was recorded. Try again.');
        setStatus('ready');
        return;
      }
      const key = uid('vid');
      try {
        await saveMedia(key, blob);
        s.addHighlight({
          id: uid('h'),
          title: title.trim() || `${home} ${hs}–${as} ${away}`,
          at: Date.now(),
          videoKey: key,
          thumb,
          duration,
          views: 0,
          sport: profile.sport,
        });
        s.showToast('Stream saved as a highlight 🎬');
        streamRef.current?.getTracks().forEach((t) => t.stop());
        nav('/me', { replace: true });
      } catch {
        setError('Could not save the video. Your phone may be out of space.');
        setStatus('ready');
      }
    };
    rec.stop();
  }

  const live = status === 'recording';

  return (
    <div className="screen no-nav">
      <TopBar title="Record a game" sub={`${sp.emoji} Film with a live scoreboard. Saved to your highlights.`} />
      <div className="camera-view" style={{ aspectRatio: status === 'idle' || status === 'error' ? '4/3' : undefined, display: 'grid', placeItems: 'center' }}>
        <video ref={videoRef} playsInline muted style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', objectFit: 'contain', display: status === 'idle' || status === 'error' ? 'none' : 'block' }} />
        {(status === 'idle' || status === 'error') && (
          <div className="center" style={{ color: '#fff', padding: 20 }}>
            <div style={{ fontSize: 46 }}>🎥</div>
            <p className="small" style={{ opacity: 0.85, margin: '8px 0 14px' }}>Point your phone at the game. The score you set below is shown on the video.</p>
            <button className="btn warm" onClick={() => void start()}>Turn on camera</button>
          </div>
        )}
        {status === 'starting' && <div style={{ color: '#fff', position: 'absolute' }}>Starting camera…</div>}
      </div>
      {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}

      {status !== 'idle' && status !== 'error' && (
        <>
          <div className="card section">
            <div className="row between">
              {[
                { name: home, setName: setHome, score: hs, setScore: setHs },
                { name: away, setName: setAway, score: as, setScore: setAs },
              ].map((t, i) => (
                <div key={i} className="center" style={{ width: '46%' }}>
                  <input className="input" value={t.name} maxLength={10} onChange={(e) => t.setName(e.target.value)} style={{ textAlign: 'center', fontWeight: 900, padding: 8 }} aria-label={i === 0 ? 'Home team name' : 'Away team name'} />
                  <div className="display" style={{ fontSize: 34, margin: '6px 0' }}>{t.score}</div>
                  <div className="btn-row">
                    <button className="btn soft sm" onClick={() => t.setScore(Math.max(0, t.score - 1))} aria-label="Minus one">−1</button>
                    <button className="btn grad sm" onClick={() => t.setScore(t.score + 1)} aria-label="Plus one">+1</button>
                  </div>
                  {(profile.sport === 'basketball' || profile.sport === 'football' || profile.sport === 'rugby') && (
                    <div className="btn-row" style={{ marginTop: 6 }}>
                      {(profile.sport === 'basketball' ? [2, 3] : profile.sport === 'football' ? [3, 6] : [3, 5]).map((n) => (
                        <button key={n} className="btn ghost xs" onClick={() => t.setScore(t.score + n)}>+{n}</button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          {!live && (
            <input className="input section" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title for the saved video (optional)" maxLength={60} />
          )}
          <div className="btn-row section">
            {!live && (
              <button
                className="btn soft"
                disabled={status === 'saving'}
                onClick={() => {
                  const f = facing === 'environment' ? 'user' : 'environment';
                  setFacing(f);
                  void start(f);
                }}
              >
                🔄 Flip
              </button>
            )}
            {live ? (
              <button className="btn danger" onClick={stop}>
                <IStop /> Stop · {clock(elapsed)}
              </button>
            ) : (
              <button className="btn warm" disabled={status !== 'ready'} onClick={record}>
                {status === 'saving' ? 'Saving…' : <><span className="rec-dot" /> Start streaming</>}
              </button>
            )}
          </div>
          <p className="tiny muted center" style={{ marginTop: 10 }}>
            Your stream is recorded on this phone with the scoreboard and saved to your highlights when you stop.
          </p>
        </>
      )}
    </div>
  );
}
