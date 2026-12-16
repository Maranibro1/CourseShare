import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import { ICheck, IPause, IPlayFill } from '../components/Icons';
import { Ring, TopBar, Empty } from '../components/ui';
import { CATEGORY_NAMES, drill as getDrill, videoSearchUrl } from '../data/drills';
import { ATTRS, SPORT_BY_ID } from '../data/sports';
import { clock } from '../lib/format';
import { dayKey } from '../lib/plan';
import { XP } from '../lib/progress';
import { useApp, type Reward } from '../lib/store';

function buzz(on: boolean) {
  if (!on) return;
  if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
  else navigator.vibrate?.(60);
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.36);
    setTimeout(() => void ctx.close(), 500);
  } catch {
    /* no audio */
  }
}

export function DrillSession() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const d = getDrill(id);
  const s = useApp();
  const date = params.get('date') ?? dayKey(new Date());
  const [stepIdx, setStepIdx] = useState(-1);
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const endAt = useRef(0);

  const step = d && stepIdx >= 0 ? d.steps[stepIdx] : undefined;

  useEffect(() => {
    if (!running || !step?.seconds) return;
    const t = setInterval(() => {
      const remaining = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining <= 0) {
        setRunning(false);
        buzz(s.settings.haptics);
        beep();
      }
    }, 250);
    return () => clearInterval(t);
  }, [running, step, s.settings.haptics]);

  if (!d) return <Empty emoji="🤷" title="Drill not found" />;
  const sport = SPORT_BY_ID[s.profile!.sport];
  const doneKey = `${date}|${d.id}`;
  const alreadyDone = Boolean(s.done[doneKey]);
  const future = date > dayKey(new Date());

  function goTo(i: number) {
    if (!d) return;
    setStepIdx(i);
    const st = d.steps[i];
    if (st?.seconds) {
      setLeft(st.seconds);
      endAt.current = Date.now() + st.seconds * 1000;
      setRunning(true);
    } else setRunning(false);
  }

  function toggle() {
    if (!step?.seconds) return;
    if (running) setRunning(false);
    else {
      const from = left > 0 ? left : step.seconds;
      endAt.current = Date.now() + from * 1000;
      setLeft(from);
      setRunning(true);
    }
  }

  function finish() {
    if (!d) return;
    setRunning(false);
    const r = s.completeDrill(d.id, future ? dayKey(new Date()) : date);
    buzz(s.settings.haptics);
    setReward(r);
  }

  if (reward) {
    return (
      <div className="screen no-nav center">
        <div style={{ fontSize: 80, marginTop: 30 }} className="floaty">
          🏆
        </div>
        <h1>Drill complete!</h1>
        <p className="muted" style={{ marginTop: 6 }}>
          {d.name}
        </p>
        <div className="hero" style={{ marginTop: 20 }}>
          <div className="display" style={{ fontSize: 48 }}>
            +{reward.xp} XP
          </div>
          <div className="chip-wrap" style={{ justifyContent: 'center', marginTop: 10 }}>
            {Object.entries(reward.gains).map(([k, v]) => (
              <span key={k} className="tag" style={{ background: 'rgba(255,255,255,.22)', color: '#fff' }}>
                {ATTRS.find((a) => a.key === k)?.short} +{(v as number).toFixed(2)}
              </span>
            ))}
          </div>
          {Object.keys(reward.gains).length === 0 && <p className="small" style={{ marginTop: 8 }}>Those attributes are maxed out. Legend!</p>}
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>
          Your card stats went up. Keep stacking sessions to reach the next tier.
        </p>
        <div className="btn-row" style={{ marginTop: 22 }}>
          <button className="btn light" onClick={() => nav('/me')}>
            See my card
          </button>
          <button className="btn grad" onClick={() => nav('/train')}>
            Back to plan
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen no-nav">
      <TopBar title={d.name} sub={`${d.sport === 'all' ? 'All sports' : sport.name} · ${CATEGORY_NAMES[d.category]}`} />

      {stepIdx < 0 ? (
        <>
          <div className="hero warm center">
            <div style={{ fontSize: 64 }}>{d.emoji}</div>
            <div className="row" style={{ justifyContent: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <span className="tag" style={{ background: 'rgba(255,255,255,.25)', color: '#fff' }}>
                ⏱ {d.minutes} min
              </span>
              <span className="tag" style={{ background: 'rgba(255,255,255,.25)', color: '#fff' }}>
                {d.level}
              </span>
              <span className="tag" style={{ background: 'rgba(255,255,255,.25)', color: '#fff' }}>
                +{XP.drill(d.minutes, d.intensity)} XP
              </span>
            </div>
          </div>
          <div className="card section">
            <div className="small muted bold">EQUIPMENT</div>
            <div>{d.equipment}</div>
            <div className="small muted bold" style={{ marginTop: 12 }}>
              BOOSTS
            </div>
            <div className="chip-wrap" style={{ marginTop: 6 }}>
              {Object.entries(d.gains).map(([k, v]) => (
                <span key={k} className="tag green">
                  {ATTRS.find((a) => a.key === k)?.name} +{v}
                </span>
              ))}
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 6 }}>Steps</h3>
            {d.steps.map((st, i) => (
              <div key={i} className="list-item small">
                <span className="tag dark" style={{ minWidth: 26, justifyContent: 'center' }}>
                  {i + 1}
                </span>
                <span className="grow">{st.text}</span>
                <span className="muted bold">{st.seconds ? clock(st.seconds) : st.reps ?? ''}</span>
              </div>
            ))}
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 6 }}>Coach tips</h3>
            {d.tips.map((t, i) => (
              <p key={i} className="small" style={{ marginTop: 4 }}>
                💡 {t}
              </p>
            ))}
          </div>
          {!s.settings.lowData && (
            <a className="btn light block section" href={videoSearchUrl(d, sport.videoWord)} target="_blank" rel="noreferrer">
              ▶️ Watch demo videos
            </a>
          )}
          {future && <p className="small muted center section">This drill is planned for later. Doing it now counts for today.</p>}
          {alreadyDone && <p className="small muted center section">Already done. Doing it again earns half XP.</p>}
          <button className="btn grad block section" onClick={() => goTo(0)}>
            <IPlayFill /> Start drill
          </button>
        </>
      ) : (
        step && (
          <div className="center">
            <div className="steps-dots" style={{ margin: '6px 0 20px' }}>
              {d.steps.map((_, i) => (
                <i key={i} className={i <= stepIdx ? 'on' : ''} />
              ))}
            </div>
            <div className="small muted bold">
              STEP {stepIdx + 1} OF {d.steps.length}
            </div>
            <h1 style={{ margin: '10px 0 24px', fontSize: 26 }}>{step.text}</h1>
            {step.seconds ? (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <Ring pct={left / step.seconds} size={220} stroke={14} color={left === 0 ? 'var(--green)' : 'var(--violet)'}>
                  <div className="timer-big">{clock(left)}</div>
                  <div className="small muted bold">{left === 0 ? 'Done!' : running ? 'Go!' : 'Paused'}</div>
                </Ring>
              </div>
            ) : (
              <div className="hero cool" style={{ display: 'inline-block', padding: '26px 34px' }}>
                <div className="display" style={{ fontSize: 40 }}>
                  {step.reps ?? 'Ready?'}
                </div>
                <div className="small">{step.reps ? 'Tap next when done' : 'Tap next when ready'}</div>
              </div>
            )}
            <div className="btn-row" style={{ marginTop: 30 }}>
              <button className="btn light" onClick={() => (stepIdx === 0 ? setStepIdx(-1) : goTo(stepIdx - 1))}>
                Back
              </button>
              {step.seconds ? (
                <button className="btn soft" onClick={toggle} aria-label={running ? 'Pause' : 'Resume'}>
                  {running ? <IPause /> : <IPlayFill />}
                </button>
              ) : null}
              {stepIdx < d.steps.length - 1 ? (
                <button className="btn grad" onClick={() => goTo(stepIdx + 1)}>
                  Next
                </button>
              ) : (
                <button className="btn lime" onClick={finish}>
                  <ICheck /> Finish
                </button>
              )}
            </div>
            <p className="small muted" style={{ marginTop: 18 }}>
              💡 {d.tips[stepIdx % d.tips.length]}
            </p>
          </div>
        )
      )}
    </div>
  );
}
