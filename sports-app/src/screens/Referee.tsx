import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ICheck } from '../components/Icons';
import { Bar, Empty, Segmented, TopBar } from '../components/ui';
import { COURSES, EXAM_SIZE, PASS_MARK, course, shuffleOptions } from '../data/referee';
import { downloadCertificate, shareCertificate } from '../lib/certificate';
import { SPORT_BY_ID, type SportId } from '../data/sports';
import { dateOnly } from '../lib/format';
import { shuffle, rng } from '../lib/rng';
import { useApp } from '../lib/store';

export function Referee() {
  const s = useApp();
  const accuracy = s.refCalls.total ? Math.round((s.refCalls.correct / s.refCalls.total) * 100) : 0;

  return (
    <div className="screen no-nav">
      <TopBar title="Referee academy" sub="Learn the rules, get certified, officiate online" />
      <div className="hero" style={{ background: 'linear-gradient(135deg, #FFD23F, #FF7A1A)', color: '#14102E' }}>
        <div className="row between">
          <div>
            <h2>🟨 {s.certificates.length} certificate{s.certificates.length === 1 ? '' : 's'}</h2>
            <div className="small bold">
              {s.refCalls.total ? `${s.refCalls.total} calls made · ${accuracy}% correct` : 'Pass a course to unlock online officiating'}
            </div>
          </div>
          <div style={{ fontSize: 46 }}>🧑‍⚖️</div>
        </div>
      </div>
      <div className="stack-sm section">
        {COURSES.map((c) => {
          const sp = SPORT_BY_ID[c.sport];
          const done = (s.lessonsDone[c.sport] ?? []).length;
          const cert = s.certificates.find((x) => x.sport === c.sport);
          return (
            <Link key={c.sport} to={`/referee/${c.sport}`} className="card tap" style={{ padding: 12 }}>
              <div className="row">
                <span className="emoji-badge" style={{ background: sp.color, color: sp.ink }}>{sp.emoji}</span>
                <span className="grow">
                  <b>{sp.name} Level 1</b>
                  <div className="tiny muted">{c.rulebook}</div>
                </span>
                {cert ? <span className="tag green">Certified ✓</span> : <span className="tag">{done}/{c.lessons.length} lessons</span>}
              </div>
              {!cert && <div style={{ marginTop: 8 }}><Bar pct={done / c.lessons.length} /></div>}
            </Link>
          );
        })}
      </div>
      {s.certificates.length > 0 && (
        <div className="section">
          <div className="section-head"><h3>Officiate online</h3></div>
          <div className="grid2">
            {s.certificates.map((c) => (
              <Link key={c.sport} to={`/officiate/${c.sport}`} className="card tap center" style={{ padding: 14 }}>
                <div style={{ fontSize: 30 }}>{SPORT_BY_ID[c.sport].emoji}</div>
                <div className="bold small">Make the call</div>
                <div className="tiny muted">{SPORT_BY_ID[c.sport].name} incidents</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type Mode = 'learn' | 'quiz' | 'cert';

export function CourseScreen() {
  const { sport = '' } = useParams();
  const nav = useNavigate();
  const s = useApp();
  const valid = COURSES.some((c) => c.sport === sport);
  const c = valid ? course(sport as SportId) : null;
  const cert = s.certificates.find((x) => x.sport === sport);
  const [mode, setMode] = useState<Mode>(cert ? 'cert' : 'learn');
  const [open, setOpen] = useState<number | null>(0);
  const [attempt, setAttempt] = useState(0);
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState<null | { passed: boolean; score: number }>(null);

  // Shuffle question order each attempt so retakes aren't memorised by position.
  const questions = useMemo(() => {
    if (!c) return [];
    const rand = rng(attempt + 1 + (Date.now() % 100000));
    return shuffle(rand, c.quiz).slice(0, EXAM_SIZE).map((q) => shuffleOptions(q, rand));
  }, [c, attempt]);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  if (!c) return <div className="screen no-nav"><TopBar title="Course" /><Empty emoji="🤷" title="Course not found" /></div>;
  const sp = SPORT_BY_ID[c.sport];
  const done = s.lessonsDone[c.sport] ?? [];
  const q = questions[qi];

  function restart() {
    setAttempt(attempt + 1);
    setQi(0);
    setPicked(null);
    setCorrect(0);
    setFinished(null);
  }

  function next() {
    const nowCorrect = correct + (picked === q.answer ? 1 : 0);
    if (qi + 1 >= questions.length) {
      const passed = s.finishQuiz(c!.sport, nowCorrect, questions.length);
      setCorrect(nowCorrect);
      setFinished({ passed, score: Math.round((nowCorrect / questions.length) * 100) });
      return;
    }
    setCorrect(nowCorrect);
    setQi(qi + 1);
    setPicked(null);
  }

  return (
    <div className="screen no-nav">
      <TopBar title={`${sp.emoji} ${sp.name} referee`} sub={c.rulebook} />
      <Segmented
        value={mode}
        onChange={(m) => {
          setMode(m);
          if (m === 'quiz') restart();
        }}
        options={[
          { id: 'learn', label: `Lessons ${done.length}/${c.lessons.length}` },
          { id: 'quiz', label: 'Exam' },
          ...(cert ? [{ id: 'cert' as Mode, label: 'Certificate' }] : []),
        ]}
      />

      {mode === 'learn' && (
        <div className="stack-sm section">
          {c.lessons.map((l, i) => {
            const read = done.includes(i);
            return (
              <div key={l.title} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <button className="row" style={{ width: '100%', padding: 14, textAlign: 'left' }} onClick={() => setOpen(open === i ? null : i)}>
                  <span className={`check${read ? ' on' : ''}`}>{read && <ICheck />}</span>
                  <b className="grow">{i + 1}. {l.title}</b>
                  <span className="muted">{open === i ? '−' : '+'}</span>
                </button>
                {open === i && (
                  <div style={{ padding: '0 14px 14px' }}>
                    <ul style={{ paddingLeft: 18 }} className="stack-sm">
                      {l.points.map((p) => <li key={p} className="small">{p}</li>)}
                    </ul>
                    {!read && (
                      <button
                        className="btn grad sm block"
                        style={{ marginTop: 10 }}
                        onClick={() => {
                          s.markLesson(c.sport, i);
                          setOpen(i + 1 < c.lessons.length ? i + 1 : null);
                        }}
                      >
                        Got it ✓
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <p className="tiny muted">Based on the {c.rulebook}. Local leagues and age groups can use modified rules; check with your league.</p>
          <button className="btn grad block" onClick={() => { setMode('quiz'); restart(); }}>
            {done.length < c.lessons.length ? 'Skip to the exam' : 'Take the exam'}
          </button>
        </div>
      )}

      {mode === 'quiz' && !finished && q && (
        <div className="section">
          <div className="row between small bold muted">
            <span>Question {qi + 1} of {questions.length}</span>
            <span>{c.quiz.length}-question pool · pass {PASS_MARK * 100}%</span>
          </div>
          <div style={{ margin: '8px 0 14px' }}><Bar pct={qi / questions.length} /></div>
          <h3>{q.q}</h3>
          <div className="stack-sm" style={{ marginTop: 12 }}>
            {q.options.map((o, i) => {
              const show = picked !== null;
              const good = show && i === q.answer;
              const bad = show && i === picked && i !== q.answer;
              return (
                <button
                  key={o}
                  className={`option${picked === i ? ' on' : ''}`}
                  disabled={show}
                  style={{ width: '100%', borderColor: good ? 'var(--green)' : bad ? 'var(--red)' : undefined, background: good ? '#e8fbf1' : bad ? '#ffecef' : undefined }}
                  onClick={() => setPicked(i)}
                >
                  {o}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className="card section" style={{ background: picked === q.answer ? '#e8fbf1' : '#fff4d6', boxShadow: 'none' }}>
              <b>{picked === q.answer ? '✅ Correct' : '❌ Not quite'}</b>
              <p className="small" style={{ marginTop: 4 }}>{q.why}</p>
            </div>
          )}
          <button className="btn grad block section" disabled={picked === null} onClick={next}>
            {qi + 1 >= questions.length ? 'Finish exam' : 'Next question'}
          </button>
        </div>
      )}

      {mode === 'quiz' && finished && (
        <div className="section center">
          <div style={{ fontSize: 64 }}>{finished.passed ? '🏅' : '📚'}</div>
          <h2>{finished.passed ? 'You passed!' : 'Not yet'}</h2>
          <p className="muted">
            You scored {finished.score}% ({correct}/{questions.length}). {finished.passed ? '' : `You need ${PASS_MARK * 100}% to pass. Review the lessons and try again.`}
          </p>
          <div className="btn-row section">
            {finished.passed ? (
              <>
                <button className="btn soft" onClick={() => setMode('cert')}>View certificate</button>
                <button className="btn grad" onClick={() => nav(`/officiate/${c.sport}`)}>Start officiating</button>
              </>
            ) : (
              <>
                <button className="btn soft" onClick={() => setMode('learn')}>Review lessons</button>
                <button className="btn grad" onClick={restart}>Try again</button>
              </>
            )}
          </div>
        </div>
      )}

      {mode === 'cert' && cert && (
        <div className="section">
          <div className="cert">
            <div style={{ fontSize: 40 }}>🟨</div>
            <div className="tiny bold" style={{ letterSpacing: 2 }}>SPORTS APP REFEREE ACADEMY</div>
            <h2 style={{ marginTop: 6 }}>{s.profile!.name}</h2>
            <p className="small">has completed</p>
            <h3>{sp.name} Referee · Level {cert.level}</h3>
            <p className="small">{c.rulebook} · Score {cert.score}%</p>
            <p className="tiny" style={{ marginTop: 8 }}>Issued {dateOnly(cert.at)} · {cert.code}</p>
          </div>
          <p className="tiny muted center" style={{ marginTop: 8 }}>
            An in-app certificate for officiating games on Sports App. It is not a national federation licence.
          </p>
          <div className="row gap section">
            <button
              className="btn grad"
              style={{ flex: 1 }}
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                setSaveMsg('');
                try {
                  setSaveMsg(await downloadCertificate(s.profile!.name, cert));
                } catch {
                  setSaveMsg('Could not save the certificate. Try again.');
                }
                setSaving(false);
              }}
            >
              {saving ? 'Saving…' : '⬇️ Download certificate'}
            </button>
            <button className="btn soft" onClick={() => shareCertificate(s.profile!.name, cert).catch(() => setSaveMsg('Could not share the certificate.'))}>
              Share
            </button>
          </div>
          {saveMsg && <p className="small center bold" style={{ marginTop: 8 }}>{saveMsg}</p>}
          <button className="btn soft block section" onClick={() => nav(`/officiate/${c.sport}`)}>Officiate online</button>
        </div>
      )}
    </div>
  );
}

export function Officiate() {
  const { sport = '' } = useParams();
  const nav = useNavigate();
  const s = useApp();
  const valid = COURSES.some((c) => c.sport === sport);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  if (!valid) return <div className="screen no-nav"><TopBar title="Officiate" /><Empty emoji="🤷" title="Course not found" /></div>;
  const c = course(sport as SportId);
  const sp = SPORT_BY_ID[c.sport];
  const cert = s.certificates.find((x) => x.sport === c.sport);

  if (!cert) {
    return (
      <div className="screen no-nav">
        <TopBar title="Officiate online" />
        <Empty emoji="🔒" title="Certificate needed" body={`Pass the ${sp.name} Level 1 exam to officiate.`} action={<button className="btn grad sm" onClick={() => nav(`/referee/${c.sport}`)}>Go to course</button>} />
      </div>
    );
  }

  const inc = shuffleOptions(c.incidents[i % c.incidents.length], rng(i * 7919 + c.sport.length));
  const key = `${c.sport}|${i % c.incidents.length}`;
  const seen = s.refCalls.seen.filter((k) => k.startsWith(c.sport + '|')).length;

  return (
    <div className="screen no-nav">
      <TopBar title={`${sp.emoji} Make the call`} sub={`Incident ${(i % c.incidents.length) + 1} of ${c.incidents.length} · ${seen} reviewed`} />
      <div className="hero" style={{ background: `linear-gradient(135deg, #14102E, ${sp.color})` }}>
        <div className="tiny bold" style={{ opacity: 0.8, letterSpacing: 1 }}>INCIDENT REVIEW</div>
        <h2 style={{ marginTop: 4 }}>{inc.title}</h2>
        <p style={{ marginTop: 8, opacity: 0.95 }}>{inc.scene}</p>
      </div>
      <div className="stack-sm section">
        {inc.options.map((o, idx) => {
          const show = picked !== null;
          const good = show && idx === inc.answer;
          const bad = show && idx === picked && idx !== inc.answer;
          return (
            <button
              key={o}
              className={`option${picked === idx ? ' on' : ''}`}
              disabled={show}
              style={{ width: '100%', borderColor: good ? 'var(--green)' : bad ? 'var(--red)' : undefined, background: good ? '#e8fbf1' : bad ? '#ffecef' : undefined }}
              onClick={() => {
                setPicked(idx);
                s.refCall(key, idx === inc.answer);
              }}
            >
              {o}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="card section" style={{ background: picked === inc.answer ? '#e8fbf1' : '#fff4d6', boxShadow: 'none' }}>
          <b>{picked === inc.answer ? '✅ Good call' : '❌ The right call'}</b>
          <p className="small" style={{ marginTop: 4 }}>{inc.why}</p>
        </div>
      )}
      <button className="btn grad block section" disabled={picked === null} onClick={() => { setI(i + 1); setPicked(null); }}>
        Next incident
      </button>
      <p className="tiny muted center" style={{ marginTop: 8 }}>
        {s.refCalls.correct}/{s.refCalls.total} calls correct overall. New correct calls earn XP.
      </p>
    </div>
  );
}
