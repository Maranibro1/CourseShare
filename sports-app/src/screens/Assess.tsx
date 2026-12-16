import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Empty, Field, TopBar } from '../components/ui';
import { ATTRS, SPORT_BY_ID } from '../data/sports';
import { course, shuffleOptions } from '../data/referee';
import {
  TEST_INFO,
  builtInNote,
  capChange,
  changeSummary,
  claudeAssessPrompt,
  parseClaudeAssessment,
  skillTest,
  stepToward,
  targetsFromTests,
  type FitnessTests,
} from '../lib/assess';
import { askClaudeText, claudeErrorText } from '../lib/coach';
import { ago, countdown } from '../lib/format';
import { MAX_STEP, ageFrom, overall } from '../lib/progress';
import { shuffle } from '../lib/rng';
import { nextSelfAssessment, roleOf, useApp } from '../lib/store';

type Step = 'intro' | 'tests' | 'quiz' | 'review';

/** The AI assessment: real measurements in, a capped rating change out. */
export function Assess() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const sp = SPORT_BY_ID[profile.sport];
  const [step, setStep] = useState<Step>('intro');
  const [tests, setTests] = useState<FitnessTests>({});
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ after: ReturnType<typeof stepToward>; note: string; source: 'ai' | 'claude' } | null>(null);
  const questions = useMemo(() => shuffle(Math.random, course(profile.sport).quiz).slice(0, 5).map((q) => shuffleOptions(q)), [profile.sport]);
  const next = nextSelfAssessment(s);
  const logs = s.gameLogs.filter((g) => g.sport === profile.sport);

  if (roleOf(profile) !== 'athlete') {
    return (
      <div className="screen no-nav">
        <TopBar title="Get rated" />
        <Empty emoji="🃏" title="Ratings are for athlete accounts" body="Switch to or create an athlete account from the Me page." />
      </div>
    );
  }

  if (next > Date.now() && !result) {
    const last = s.assessments.find((a) => a.source !== 'referee')!;
    return (
      <div className="screen no-nav">
        <TopBar title="Get rated" />
        <Empty
          emoji="⏳"
          title={`Next assessment in ${countdown(next - Date.now())}`}
          body={`Your last self-assessment was ${ago(last.at)}. One a day keeps ratings honest. A certified referee can still rate you after a game.`}
          action={<button className="btn grad sm" onClick={() => nav('/me')}>See my card</button>}
        />
      </div>
    );
  }

  function setTest(key: keyof FitnessTests, raw: string) {
    const v = raw === '' ? undefined : Number(raw);
    setTests((t) => ({ ...t, [key]: v === undefined || Number.isNaN(v) ? undefined : v }));
  }

  const measured = Object.entries(tests).filter(([k, v]) => v !== undefined && k !== 'quizCorrect' && k !== 'quizTotal').length;

  async function evaluate(useClaude: boolean) {
    setError('');
    const correct = questions.filter((q, i) => answers[i] === q.answer).length;
    const all: FitnessTests = { ...tests, quizCorrect: correct, quizTotal: questions.length };
    // Out-of-range numbers are typos, not evidence.
    for (const info of TEST_INFO) {
      const v = all[info.key];
      if (v !== undefined && (v < info.min || v > info.max)) {
        setError(`${info.label} should be between ${info.min} and ${info.max} ${info.unit}.`);
        return;
      }
    }
    if (all.skill !== undefined && (all.skill < 0 || all.skill > 20)) {
      setError('The skill test is out of 20.');
      return;
    }
    if (useClaude) {
      setBusy(true);
      try {
        const text = await askClaudeText(
          s.settings.claudeKey,
          'You assess athletes for a sports app. Be strict and evidence-based. Answer with JSON only.',
          claudeAssessPrompt(profile.sport, sp.positions.find((p) => p.id === profile.position)?.name ?? profile.position, ageFrom(profile.birthDate), s.attrs, all, logs),
        );
        const parsed = parseClaudeAssessment(text);
        if (!parsed) throw new Error('Claude did not return a rating. Try again or use the built-in evaluator.');
        setResult({ after: capChange(s.attrs, parsed.attrs), note: parsed.note || 'Rated by Claude.', source: 'claude' });
        setStep('review');
      } catch (e) {
        setError(e instanceof Error && e.message.startsWith('Claude did not') ? e.message : claudeErrorText(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    const after = stepToward(s.attrs, targetsFromTests(all, logs));
    setResult({ after, note: builtInNote(profile.sport, s.attrs, after, all), source: 'ai' });
    setStep('review');
  }

  function save() {
    if (!result) return;
    const a = s.saveAssessment({ source: result.source, proposed: result.after, note: result.note });
    if (!a) {
      setError('Could not save: the daily limit was reached.');
      return;
    }
    nav('/me', { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Get rated" sub={`${sp.emoji} ${sp.name} assessment`} />

      {step === 'intro' && (
        <>
          <div className="hero" style={{ background: 'linear-gradient(135deg,#14102E,#6C4BFF)' }}>
            <div className="tiny bold" style={{ opacity: 0.75 }}>CURRENT RATING</div>
            <div className="display" style={{ fontSize: 56, lineHeight: 1 }}>{overall(s.attrs, profile.sport)}</div>
            <p className="small" style={{ opacity: 0.85, marginTop: 6 }}>
              Do a few real tests, answer 5 rules questions, and the evaluator updates your attributes. Each attribute moves at most {MAX_STEP} per assessment, up or down.
            </p>
          </div>
          <div className="card section stack-sm small">
            <b>You’ll need</b>
            <div>• A stopwatch (your phone) and a friend to time you</div>
            <div>• A tape measure and a wall for the jump</div>
            <div>• Your {sp.name.toLowerCase()} gear for the skill test</div>
            <div className="muted">Skip any test you can’t do. Only the tests you do count.</div>
          </div>
          <button className="btn grad block section" onClick={() => setStep('tests')}>
            Start
          </button>
        </>
      )}

      {step === 'tests' && (
        <>
          <h2>Fitness tests</h2>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>Enter what you measured. Leave blank to skip.</p>
          {TEST_INFO.map((info) => (
            <Field key={info.key} label={`${info.label} (${info.unit})`}>
              <input
                className="input"
                type="number"
                inputMode="decimal"
                step={info.step}
                min={info.min}
                max={info.max}
                value={tests[info.key] ?? ''}
                onChange={(e) => setTest(info.key, e.target.value)}
                placeholder="Skip"
              />
              <div className="tiny muted" style={{ marginTop: 4 }}>{info.hint}</div>
            </Field>
          ))}
          <Field label="Skill test (successes out of 20)">
            <input className="input" type="number" inputMode="numeric" min={0} max={20} value={tests.skill ?? ''} onChange={(e) => setTest('skill', e.target.value)} placeholder="Skip" />
            <div className="tiny muted" style={{ marginTop: 4 }}>{skillTest(profile.sport)}</div>
          </Field>
          {error && <div className="error">{error}</div>}
          <button className="btn grad block" onClick={() => setStep('quiz')}>
            Next: rules questions
          </button>
        </>
      )}

      {step === 'quiz' && (
        <>
          <h2>Game sense</h2>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>5 questions from the {sp.name} rulebook. They count towards Game IQ.</p>
          {questions.map((q, i) => (
            <div key={i} className="card">
              <b>{i + 1}. {q.q}</b>
              <div className="stack-sm" style={{ marginTop: 8 }}>
                {q.options.map((o, j) => (
                  <button key={j} className={`option${answers[i] === j ? ' on' : ''}`} style={{ width: '100%', textAlign: 'left' }} onClick={() => setAnswers({ ...answers, [i]: j })}>
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {measured === 0 && Object.keys(answers).length === 0 && <p className="small muted">You haven’t entered any tests or answers yet, so nothing will change.</p>}
          {error && <div className="error">{error}</div>}
          <button className="btn grad block" disabled={busy} onClick={() => void evaluate(false)}>
            🤖 Rate me (built-in evaluator)
          </button>
          {s.settings.claudeKey ? (
            <button className="btn soft block" style={{ marginTop: 8 }} disabled={busy} onClick={() => void evaluate(true)}>
              {busy ? 'Claude is rating you…' : '✨ Rate me with Claude'}
            </button>
          ) : (
            <p className="tiny muted center" style={{ marginTop: 8 }}>Add your Claude API key in Settings to get rated by Claude too.</p>
          )}
        </>
      )}

      {step === 'review' && result && (
        <>
          <div className="hero" style={{ background: 'linear-gradient(135deg,#14102E,#12C26B)' }}>
            <div className="tiny bold" style={{ opacity: 0.75 }}>{result.source === 'claude' ? 'CLAUDE’S RATING' : 'BUILT-IN EVALUATOR'}</div>
            <div className="display" style={{ fontSize: 52, lineHeight: 1 }}>
              {overall(s.attrs, profile.sport)} → {overall(result.after, profile.sport)}
            </div>
            <p className="small" style={{ opacity: 0.85, marginTop: 6 }}>{changeSummary(s.attrs, result.after)}</p>
          </div>
          <div className="card section">
            {ATTRS.map((a) => {
              const b = Math.round(s.attrs[a.key]);
              const n = Math.round(result.after[a.key]);
              return (
                <div key={a.key} className="row between small" style={{ padding: '4px 0' }}>
                  <b>{a.name}</b>
                  <span className="bold">
                    {b} → {n} {n !== b && <span style={{ color: n > b ? '#12C26B' : '#FF4F5E' }}>({n > b ? '+' : ''}{n - b})</span>}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="card small">{result.note}</div>
          {error && <div className="error">{error}</div>}
          <div className="btn-row">
            <button className="btn soft" onClick={() => { setResult(null); setStep('tests'); }}>Edit answers</button>
            <button className="btn grad" onClick={save}>Save rating</button>
          </div>
        </>
      )}
    </div>
  );
}
