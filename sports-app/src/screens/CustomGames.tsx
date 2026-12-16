import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IClose } from '../components/Icons';
import { Empty, Field, Sheet, Stepper, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, type SportId } from '../data/sports';
import { ago } from '../lib/format';
import { useApp } from '../lib/store';
import type { CustomFormat } from '../lib/types';

type Draft = Omit<CustomFormat, 'id' | 'createdAt'>;

const TEMPLATES: Draft[] = [
  { name: '3x3 Half Court', sport: 'basketball', playersPerSide: 3, minutes: 10, scoring: 'Inside the arc 1, outside 2. First to 21 wins.', rules: ['12-second shot clock', 'Clear the ball past the arc after a change of possession', 'Winner’s ball after a made basket? No: loser takes it'] },
  { name: '5-a-side', sport: 'soccer', playersPerSide: 5, minutes: 20, scoring: 'Goals. Draws allowed.', rules: ['No slide tackles', 'Kick-ins instead of throw-ins', 'Goalkeeper can’t leave the area'] },
  { name: 'Flag Football', sport: 'football', playersPerSide: 7, minutes: 40, scoring: 'Touchdown 6, extra point 1 (5 yards) or 2 (10 yards).', rules: ['Pull the flag to end the play', 'No blocking or tackling', 'Every player is an eligible receiver'] },
  { name: 'Tiebreak Shootout', sport: 'tennis', playersPerSide: 1, minutes: 30, scoring: 'First to 10 points, win by 2. Best of 3.', rules: ['Serve alternates every 2 points', 'No-ad scoring', 'Change ends every 6 points'] },
  { name: 'Beach Doubles', sport: 'volleyball', playersPerSide: 2, minutes: 40, scoring: 'Sets to 21, deciding set to 15. Win by 2.', rules: ['No open-hand tips', 'Switch sides every 7 points', 'Block counts as a touch'] },
  { name: 'Touch Rugby', sport: 'rugby', playersPerSide: 6, minutes: 30, scoring: 'Try = 1 point.', rules: ['Six touches then hand over', 'A touch is two hands, below the shoulders', 'No kicking'] },
  { name: 'Softball 7-Innings', sport: 'baseball', playersPerSide: 9, minutes: 90, scoring: 'Runs. Most runs after 7 innings wins; extra innings if tied.', rules: ['Underhand pitching', 'Mercy rule: 10-run lead after 5 innings ends the game', 'No leading off before the pitch'] },
  { name: 'Tape-Ball T10', sport: 'cricket', playersPerSide: 8, minutes: 60, scoring: 'Runs. 10 overs a side; most runs wins.', rules: ['Max 2 overs per bowler', 'Wides and no balls add 1 run and are bowled again', 'Free hit after a front-foot no ball'] },
  { name: '3-on-3 Pond Hockey', sport: 'icehockey', playersPerSide: 3, minutes: 30, scoring: 'Goals. Two 15-minute halves.', rules: ['No goalies; small nets', 'No raising the puck above the knee', 'No body checking'] },
  { name: 'Beach Handball', sport: 'handball', playersPerSide: 4, minutes: 20, scoring: 'Goals 1 point; spin shots and in-flight goals 2 points. Two 10-minute sets.', rules: ['Golden goal if a set is tied', 'Played barefoot on sand', 'Goalkeeper goals count 2'] },
  { name: 'Round-the-Table', sport: 'tabletennis', playersPerSide: 4, minutes: 20, scoring: 'Miss a shot and you’re out; last player standing wins the round.', rules: ['Hit once, then run to the other end', 'Legal serve still required', 'Edge balls count'] },
];

const empty = (sport: SportId): Draft => ({ name: '', sport, playersPerSide: SPORT_BY_ID[sport].lineupSize, minutes: 30, scoring: '', rules: [] });

export function CustomGames() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [rule, setRule] = useState('');
  const [error, setError] = useState('');

  function save() {
    if (!draft) return;
    if (draft.name.trim().length < 2) return setError('Name your format.');
    if (!draft.scoring.trim()) return setError('Explain how scoring works.');
    const rules = rule.trim() ? [...draft.rules, rule.trim()] : draft.rules;
    s.createFormat({ ...draft, name: draft.name.trim(), scoring: draft.scoring.trim(), rules });
    setDraft(null);
    setRule('');
    setError('');
    s.showToast('Format saved');
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Custom games" sub="Your own formats and rules" right={<button className="btn grad sm" onClick={() => setDraft(empty(profile.sport))}>+ New</button>} />
      {s.formats.length === 0 ? (
        <Empty emoji="🧩" title="No formats yet" body="Make a format, then schedule games or log your stats with it." />
      ) : (
        <div className="stack-sm">
          {s.formats.map((f) => (
            <div key={f.id} className="card">
              <div className="row">
                <span className="emoji-badge" style={{ background: SPORT_BY_ID[f.sport].color }}>{SPORT_BY_ID[f.sport].emoji}</span>
                <span className="grow">
                  <b>{f.name}</b>
                  <div className="tiny muted">{f.playersPerSide} a side · {f.minutes} min · made {ago(f.createdAt)}</div>
                </span>
                <button className="icon-btn" aria-label={`Delete ${f.name}`} onClick={() => confirm(`Delete ${f.name}?`) && s.deleteFormat(f.id)}>
                  <IClose />
                </button>
              </div>
              <p className="small" style={{ marginTop: 8 }}><b>Scoring:</b> {f.scoring}</p>
              {f.rules.length > 0 && (
                <ul className="small" style={{ paddingLeft: 18, marginTop: 4 }}>
                  {f.rules.map((r) => <li key={r}>{r}</li>)}
                </ul>
              )}
              <div className="btn-row" style={{ marginTop: 10 }}>
                <button className="btn soft sm" onClick={() => nav(`/log-game?format=${f.id}`)}>Log a game</button>
                <button className="btn grad sm" onClick={() => nav(`/game-new?format=${f.id}`)}>Schedule</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="section-head section"><h3>Start from a template</h3></div>
      <div className="hscroll">
        {TEMPLATES.map((t) => (
          <button key={t.name} className="card tap" style={{ width: 170, textAlign: 'left', padding: 14 }} onClick={() => setDraft({ ...t, rules: [...t.rules] })}>
            <div style={{ fontSize: 28 }}>{SPORT_BY_ID[t.sport].emoji}</div>
            <b className="small">{t.name}</b>
            <div className="tiny muted">{t.playersPerSide} a side · {t.minutes} min</div>
          </button>
        ))}
      </div>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title="Game format">
        {draft && (
          <>
            <Field label="Name">
              <input className="input" value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Sunday Shootout" />
            </Field>
            <Field label="Sport">
              <div className="chips">
                {SPORTS.map((x) => (
                  <button key={x.id} className={`chip${draft.sport === x.id ? ' on' : ''}`} onClick={() => setDraft({ ...draft, sport: x.id })}>
                    {x.emoji}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid2">
              <Field label="Players a side">
                <Stepper value={draft.playersPerSide} onChange={(n) => setDraft({ ...draft, playersPerSide: n })} min={1} max={15} />
              </Field>
              <Field label="Minutes">
                <Stepper value={draft.minutes} onChange={(n) => setDraft({ ...draft, minutes: n })} min={5} max={120} step={5} />
              </Field>
            </div>
            <Field label="Scoring">
              <textarea className="input" value={draft.scoring} maxLength={200} onChange={(e) => setDraft({ ...draft, scoring: e.target.value })} placeholder="How do you win?" />
            </Field>
            <Field label="Rules">
              {draft.rules.map((r, i) => (
                <div key={i} className="row small" style={{ marginBottom: 6 }}>
                  <span className="grow">• {r}</span>
                  <button className="icon-btn" aria-label="Remove rule" onClick={() => setDraft({ ...draft, rules: draft.rules.filter((_, j) => j !== i) })}>
                    <IClose width={16} height={16} />
                  </button>
                </div>
              ))}
              <div className="row">
                <input
                  className="input grow"
                  value={rule}
                  maxLength={120}
                  onChange={(e) => setRule(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && rule.trim()) {
                      setDraft({ ...draft, rules: [...draft.rules, rule.trim()] });
                      setRule('');
                    }
                  }}
                  placeholder="Add a rule"
                />
                <button
                  className="btn soft sm"
                  disabled={!rule.trim()}
                  onClick={() => {
                    setDraft({ ...draft, rules: [...draft.rules, rule.trim()] });
                    setRule('');
                  }}
                >
                  Add
                </button>
              </div>
            </Field>
            {error && <div className="error" style={{ marginBottom: 10 }}>{error}</div>}
            <button className="btn grad block" onClick={save}>Save format</button>
          </>
        )}
      </Sheet>
    </div>
  );
}
