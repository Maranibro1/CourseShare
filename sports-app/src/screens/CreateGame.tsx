import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Field, Segmented, Stepper, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, type SportId } from '../data/sports';
import { askClaudeText, claudeErrorText } from '../lib/coach';
import { useApp } from '../lib/store';
import { useView } from '../lib/view';
import { TEAM_COLORS } from './Teams';

interface Draft {
  sport: SportId;
  home: string;
  away: string;
  date: string;
  time: string;
  venue: string;
  city: string;
  price: number;
  playersPerSide: number;
  minutes: number;
  rules: string[];
  recorded: boolean;
}

const STANDARD: Record<SportId, { players: number; minutes: number }> = {
  basketball: { players: 5, minutes: 40 },
  soccer: { players: 11, minutes: 90 },
  football: { players: 11, minutes: 60 },
  tennis: { players: 1, minutes: 90 },
  volleyball: { players: 6, minutes: 90 },
  rugby: { players: 15, minutes: 80 },
  baseball: { players: 9, minutes: 150 },
  cricket: { players: 11, minutes: 180 },
  icehockey: { players: 6, minutes: 60 },
  handball: { players: 7, minutes: 60 },
  tabletennis: { players: 1, minutes: 30 },
};

const isoDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Quick fill without a Claude key: picks out the sport, teams, day, time and price from plain words. */
export function quickParse(text: string, fallback: Draft): Draft {
  const t = text.toLowerCase();
  const d: Draft = { ...fallback };
  const sport = SPORTS.find((s) => t.includes(s.name.toLowerCase()) || (s.id === 'soccer' && /\bfootball\b/.test(t) && !/american/.test(t)) || (s.id === 'icehockey' && /\bhockey\b/.test(t)));
  if (sport) d.sport = sport.id;
  const vs = text.match(/([A-Za-z0-9 '&.-]{2,40}?)\s+(?:vs\.?|versus|v\.?|against)\s+([A-Za-z0-9 '&.-]{2,40}?)(?=\s+(?:on|at|this|next|tomorrow|today|in|for)\b|[,.;]|$)/i);
  if (vs) {
    d.home = vs[1].replace(/^(a|an|the|game|match|play|between)\s+/i, '').trim();
    d.away = vs[2].trim();
  }
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  if (/\btomorrow\b/.test(t)) d.date = isoDay(1);
  else if (/\btoday\b/.test(t)) d.date = isoDay(0);
  else {
    const di = days.findIndex((x) => t.includes(x));
    if (di >= 0) {
      let add = (di - new Date().getDay() + 7) % 7;
      if (add === 0) add = 7;
      if (/\bnext\b/.test(t) && add < 7) add += 7;
      d.date = isoDay(add);
    }
  }
  const tm = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ?? t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (tm) {
    let h = Number(tm[1]);
    const m = Number(tm[2] ?? 0);
    if (tm[3] === 'pm' && h < 12) h += 12;
    if (tm[3] === 'am' && h === 12) h = 0;
    d.time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  if (/\bfree\b/.test(t)) d.price = 0;
  const price = t.match(/\$\s?(\d+)|(\d+)\s?(?:dollars|usd|shillings|ksh)/);
  if (price) d.price = Number(price[1] ?? price[2]);
  const side = t.match(/(\d+)\s?(?:v|vs|a side|-a-side|on)\s?(\d+)?/);
  if (side && Number(side[1]) >= 1 && Number(side[1]) <= 15) d.playersPerSide = Number(side[1]);
  const mins = t.match(/(\d{2,3})\s?(?:min|minutes)/);
  if (mins) d.minutes = Math.min(300, Number(mins[1]));
  const at = text.match(/\bat\s+(?!\d)([A-Z][A-Za-z0-9 '&-]{2,40}?)(?=[,.;]|\s+(?:on|at|this|next|for|in)\b|$)/);
  if (at) d.venue = at[1].trim();
  return d;
}

function parseClaudeGame(text: string, base: Draft): Draft | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const j = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const str = (k: string, max = 60) => (typeof j[k] === 'string' ? (j[k] as string).trim().slice(0, max) : '');
    const num = (k: string) => (typeof j[k] === 'number' && Number.isFinite(j[k]) ? (j[k] as number) : undefined);
    const sport = SPORTS.find((s) => s.id === j.sport)?.id ?? base.sport;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(str('date')) ? str('date') : base.date;
    const time = /^\d{2}:\d{2}$/.test(str('time')) ? str('time') : base.time;
    return {
      sport,
      home: str('home') || base.home,
      away: str('away') || base.away,
      date,
      time,
      venue: str('venue') || base.venue,
      city: str('city') || base.city,
      price: Math.max(0, Math.min(1000, num('price') ?? base.price)),
      playersPerSide: Math.max(1, Math.min(15, Math.round(num('playersPerSide') ?? STANDARD[sport].players))),
      minutes: Math.max(5, Math.min(300, Math.round(num('minutes') ?? STANDARD[sport].minutes))),
      rules: Array.isArray(j.rules) ? (j.rules as unknown[]).filter((r): r is string => typeof r === 'string').map((r) => r.slice(0, 140)).slice(0, 8) : [],
      recorded: typeof j.recorded === 'boolean' ? j.recorded : base.recorded,
    };
  } catch {
    return null;
  }
}

type Q = 'sport' | 'home' | 'away' | 'when' | 'where' | 'format' | 'rules' | 'tickets' | 'review';
const ORDER: Q[] = ['sport', 'home', 'away', 'when', 'where', 'format', 'rules', 'tickets', 'review'];

export function CreateGame() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const [mode, setMode] = useState<'questions' | 'ai'>('questions');
  const [q, setQ] = useState<Q>('sport');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rule, setRule] = useState('');
  const [d, setD] = useState<Draft>(() => ({
    sport: profile.sport,
    home: '',
    away: '',
    date: isoDay(3),
    time: '16:00',
    venue: '',
    city: profile.city,
    price: 0,
    playersPerSide: STANDARD[profile.sport].players,
    minutes: STANDARD[profile.sport].minutes,
    rules: [],
    recorded: true,
  }));
  const sp = SPORT_BY_ID[d.sport];
  const teams = v.teams.filter((t) => t.sport === d.sport);
  const idx = ORDER.indexOf(q);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  function check(step: Q): string {
    switch (step) {
      case 'home':
        return d.home.trim().length < 2 ? 'Name the home team.' : '';
      case 'away':
        if (d.away.trim().length < 2) return 'Name the away team.';
        return d.away.trim().toLowerCase() === d.home.trim().toLowerCase() ? 'A team can’t play itself.' : '';
      case 'when': {
        const at = new Date(`${d.date}T${d.time}:00`).getTime();
        return !Number.isFinite(at) || at < Date.now() ? 'Pick a date and time in the future.' : '';
      }
      case 'where':
        return d.venue.trim().length < 2 ? 'Where is the game?' : '';
      default:
        return '';
    }
  }

  function next() {
    const e = check(q);
    setError(e);
    if (!e) setQ(ORDER[idx + 1]);
  }

  async function fillFromText() {
    setError('');
    if (prompt.trim().length < 8) return setError('Describe the game in a sentence or two.');
    if (s.settings.claudeKey) {
      setBusy(true);
      try {
        const today = new Date().toISOString().slice(0, 10);
        const text = await askClaudeText(
          s.settings.claudeKey,
          'You turn a description of a sports game into JSON for a game scheduler. Answer with JSON only.',
          [
            `Today is ${today} (${new Date().toLocaleDateString(undefined, { weekday: 'long' })}). The organiser is in ${profile.city}.`,
            `Sports (use the id): ${SPORTS.map((x) => `${x.id}=${x.name}`).join(', ')}.`,
            `Description: """${prompt.trim().slice(0, 1200)}"""`,
            'Reply with JSON only: {"sport":"id","home":"team","away":"team","date":"YYYY-MM-DD","time":"HH:MM","venue":"","city":"","price":0,"playersPerSide":n,"minutes":n,"rules":["short house rules, if any"],"recorded":true}',
            'Leave a field empty or use standard values when the description does not say.',
          ].join('\n'),
        );
        const parsed = parseClaudeGame(text, d);
        if (!parsed) throw new Error('parse');
        setD(parsed);
        setQ('review');
      } catch (e) {
        setError(e instanceof Error && e.message === 'parse' ? 'Claude’s answer could not be read. Try again or answer the questions.' : claudeErrorText(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    const parsed = quickParse(prompt, d);
    if (parsed.sport !== d.sport && parsed.playersPerSide === d.playersPerSide) {
      parsed.playersPerSide = STANDARD[parsed.sport].players;
      parsed.minutes = STANDARD[parsed.sport].minutes;
    }
    setD(parsed);
    // Ask about whatever the text didn't cover.
    const missing = ORDER.find((step) => step !== 'sport' && step !== 'review' && checkDraft(parsed, step));
    setMode('questions');
    setQ(missing ?? 'review');
  }

  function checkDraft(x: Draft, step: Q): boolean {
    if (step === 'home') return x.home.trim().length < 2;
    if (step === 'away') return x.away.trim().length < 2;
    if (step === 'where') return x.venue.trim().length < 2;
    return false;
  }

  function teamFor(name: string): string {
    const found = teams.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
    if (found) return found.id;
    const color = TEAM_COLORS[Math.floor(Math.random() * TEAM_COLORS.length)];
    return s.createTeam({
      name: name.trim(),
      short: name.trim().replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || name.trim().slice(0, 3).toUpperCase(),
      sport: d.sport,
      city: d.city.trim() || profile.city,
      country: profile.country,
      colors: color,
      roster: [],
      lineup: Array(sp.formation.length).fill(null),
      coachId: 'me',
    });
  }

  function create() {
    for (const step of ORDER) {
      const e = check(step);
      if (e) {
        setError(e);
        setQ(step);
        return;
      }
    }
    const standard = STANDARD[d.sport];
    let formatId: string | undefined;
    if (d.playersPerSide !== standard.players || d.minutes !== standard.minutes || d.rules.length) {
      formatId = s.createFormat({
        name: `${d.playersPerSide}v${d.playersPerSide} ${sp.name}, ${d.minutes} min`,
        sport: d.sport,
        playersPerSide: d.playersPerSide,
        minutes: d.minutes,
        rules: d.rules,
        scoring: 'Standard scoring',
      });
    }
    const id = s.createGame({
      sport: d.sport,
      homeId: teamFor(d.home),
      awayId: teamFor(d.away),
      at: new Date(`${d.date}T${d.time}:00`).getTime(),
      venue: d.venue.trim(),
      city: d.city.trim() || profile.city,
      price: d.price,
      vipPrice: d.price ? Math.max(d.price * 3, d.price + 5) : 0,
      streamed: d.recorded,
      formatId,
    });
    s.showToast('Game created ✅');
    nav(`/game/${id}`, { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Create a game" sub={mode === 'ai' ? 'Describe it, AI fills it in' : `Question ${Math.min(idx + 1, ORDER.length - 1)} of ${ORDER.length - 1}`} />
      {q !== 'review' && (
        <Segmented
          value={mode}
          onChange={(m) => { setMode(m); setError(''); }}
          options={[
            { id: 'questions', label: '📝 Answer questions' },
            { id: 'ai', label: '✨ Describe it' },
          ]}
        />
      )}

      {mode === 'ai' && q !== 'review' && (
        <div className="section">
          <Field label="Describe the game">
            <textarea
              className="input"
              rows={4}
              value={prompt}
              maxLength={1200}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. 5 a side soccer, Westlands United vs Kilimani FC this Saturday at 4pm at City Park, 40 minutes, free entry"
            />
          </Field>
          <p className="tiny muted" style={{ marginBottom: 10 }}>
            {s.settings.claudeKey ? 'Claude reads your description and fills in the game. You check everything before it’s created.' : 'Without a Claude key, a built-in reader picks out the sport, teams, day, time and price, then asks about the rest. Add a key in Settings for Claude.'}
          </p>
          {error && <div className="error">{error}</div>}
          <button className="btn grad block" disabled={busy} onClick={() => void fillFromText()}>
            {busy ? 'Claude is setting it up…' : s.settings.claudeKey ? '✨ Fill in with Claude' : 'Fill in'}
          </button>
        </div>
      )}

      {mode === 'questions' && (
        <div className="section">
          {q === 'sport' && (
            <>
              <h2>What sport?</h2>
              <div className="option-grid" style={{ marginTop: 12 }}>
                {SPORTS.map((x) => (
                  <button
                    key={x.id}
                    className={`option${d.sport === x.id ? ' on' : ''}`}
                    onClick={() => set({ sport: x.id, playersPerSide: STANDARD[x.id].players, minutes: STANDARD[x.id].minutes })}
                    style={d.sport === x.id ? { borderColor: x.color, background: x.color + '18' } : undefined}
                  >
                    <span className="emoji">{x.emoji}</span>
                    <b>{x.name}</b>
                  </button>
                ))}
              </div>
            </>
          )}

          {(q === 'home' || q === 'away') && (
            <>
              <h2>{q === 'home' ? 'Who’s the home team?' : 'Who are they playing?'}</h2>
              <p className="small muted" style={{ margin: '4px 0 12px' }}>Pick a team or type a new name. New teams are created for you.</p>
              <Field label="Team name">
                <input className="input" value={q === 'home' ? d.home : d.away} maxLength={40} onChange={(e) => set(q === 'home' ? { home: e.target.value } : { away: e.target.value })} placeholder="Team name" />
              </Field>
              {teams.length > 0 && (
                <div className="chip-wrap">
                  {teams
                    .filter((t) => (q === 'away' ? t.name !== d.home : true))
                    .map((t) => (
                      <button key={t.id} className={`chip wrap${(q === 'home' ? d.home : d.away) === t.name ? ' on' : ''}`} onClick={() => set(q === 'home' ? { home: t.name } : { away: t.name })}>
                        {t.mine ? '★ ' : ''}{t.name}
                      </button>
                    ))}
                </div>
              )}
            </>
          )}

          {q === 'when' && (
            <>
              <h2>When is it?</h2>
              <div className="grid2" style={{ marginTop: 12 }}>
                <Field label="Date">
                  <input className="input" type="date" value={d.date} min={isoDay(0)} onChange={(e) => set({ date: e.target.value })} />
                </Field>
                <Field label="Start time">
                  <input className="input" type="time" value={d.time} onChange={(e) => set({ time: e.target.value })} />
                </Field>
              </div>
            </>
          )}

          {q === 'where' && (
            <>
              <h2>Where is it?</h2>
              <Field label="Venue">
                <input className="input" value={d.venue} maxLength={60} onChange={(e) => set({ venue: e.target.value })} placeholder="e.g. City Park pitch 2" />
              </Field>
              <Field label="City">
                <input className="input" value={d.city} maxLength={40} onChange={(e) => set({ city: e.target.value })} />
              </Field>
            </>
          )}

          {q === 'format' && (
            <>
              <h2>How is it played?</h2>
              <p className="small muted" style={{ margin: '4px 0 12px' }}>
                Standard {sp.name.toLowerCase()} is {STANDARD[d.sport].players} a side, about {STANDARD[d.sport].minutes} minutes.
              </p>
              <div className="card stack">
                <div className="row between">
                  <b>Players a side</b>
                  <Stepper value={d.playersPerSide} onChange={(n) => set({ playersPerSide: n })} min={1} max={15} />
                </div>
                <div className="row between">
                  <b>Minutes</b>
                  <Stepper value={d.minutes} onChange={(n) => set({ minutes: n })} min={5} max={300} step={5} />
                </div>
              </div>
            </>
          )}

          {q === 'rules' && (
            <>
              <h2>Any house rules?</h2>
              <p className="small muted" style={{ margin: '4px 0 12px' }}>Optional. Everything else follows the official {sp.name.toLowerCase()} rules.</p>
              <div className="row" style={{ gap: 8 }}>
                <input className="input grow" value={rule} maxLength={140} onChange={(e) => setRule(e.target.value)} placeholder="e.g. Rolling substitutions" />
                <button className="btn soft sm" onClick={() => { if (rule.trim()) { set({ rules: [...d.rules, rule.trim()].slice(0, 8) }); setRule(''); } }}>Add</button>
              </div>
              <div className="stack-sm" style={{ marginTop: 10 }}>
                {d.rules.map((r, i) => (
                  <div key={i} className="list-item small">
                    <span className="grow">{r}</span>
                    <button className="btn ghost xs" onClick={() => set({ rules: d.rules.filter((_, j) => j !== i) })}>Remove</button>
                  </div>
                ))}
              </div>
            </>
          )}

          {q === 'tickets' && (
            <>
              <h2>Tickets and recording</h2>
              <div className="card stack" style={{ marginTop: 12 }}>
                <div className="row between">
                  <b>Ticket price ($)</b>
                  <Stepper value={d.price} onChange={(n) => set({ price: n })} min={0} max={500} />
                </div>
                <p className="tiny muted">{d.price === 0 ? 'Free entry.' : 'Payments are demos for now: nobody is charged.'}</p>
                <div className="row between">
                  <b>Will it be filmed?</b>
                  <div className="chip-wrap">
                    <button className={`chip${d.recorded ? ' on' : ''}`} onClick={() => set({ recorded: true })}>Yes</button>
                    <button className={`chip${!d.recorded ? ' on' : ''}`} onClick={() => set({ recorded: false })}>No</button>
                  </div>
                </div>
              </div>
            </>
          )}

          {q === 'review' && (
            <>
              <h2>Check and create</h2>
              <div className="card stack-sm section">
                {[
                  ['Sport', `${sp.emoji} ${sp.name}`, 'sport'],
                  ['Home', d.home || '—', 'home'],
                  ['Away', d.away || '—', 'away'],
                  ['When', `${new Date(`${d.date}T${d.time}:00`).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`, 'when'],
                  ['Where', `${d.venue || '—'}, ${d.city}`, 'where'],
                  ['Format', `${d.playersPerSide} a side · ${d.minutes} min`, 'format'],
                  ['House rules', d.rules.length ? d.rules.join(' · ') : 'Official rules', 'rules'],
                  ['Tickets', d.price ? `$${d.price}` : 'Free', 'tickets'],
                ].map(([label, value, step]) => (
                  <button key={label} className="list-item small" style={{ width: '100%', textAlign: 'left' }} onClick={() => { setMode('questions'); setQ(step as Q); }}>
                    <span className="muted bold" style={{ width: 90 }}>{label}</span>
                    <span className="grow bold">{value}</span>
                    <span className="tiny" style={{ color: 'var(--violet)' }}>Edit</span>
                  </button>
                ))}
              </div>
              {[d.home, d.away].some((n) => n && !teams.some((t) => t.name.toLowerCase() === n.trim().toLowerCase())) && (
                <p className="tiny muted">New team names will be created as your teams.</p>
              )}
            </>
          )}

          {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
          <div className="btn-row section">
            {idx > 0 && (
              <button className="btn soft" onClick={() => { setError(''); setQ(ORDER[idx - 1]); }}>
                Back
              </button>
            )}
            {q === 'review' ? (
              <button className="btn grad" onClick={create}>Create game</button>
            ) : (
              <button className="btn grad" onClick={next}>Next</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
