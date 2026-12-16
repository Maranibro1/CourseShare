import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ICheck, IChevron } from '../components/Icons';
import { Sheet, Stepper } from '../components/ui';
import { CATEGORY_NAMES, DRILLS, drill, drillsFor, type DrillCategory } from '../data/drills';
import { ATTRS } from '../data/sports';
import { GOALS, dayKey, planMinutes, type Goal } from '../lib/plan';
import { XP } from '../lib/progress';
import { useApp } from '../lib/store';

export function Train() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const plan = s.plan;
  const today = dayKey(new Date());
  const [selected, setSelected] = useState(today);
  const [cat, setCat] = useState<DrillCategory | 'all'>('all');
  const [editing, setEditing] = useState(false);
  const [goal, setGoal] = useState<Goal>(profile.goal);
  const [days, setDays] = useState(profile.daysPerWeek);

  // A plan covers 7 days; offer a fresh one once it has run out.
  const expired = !plan || !plan.days.some((d) => d.date >= today);
  const day = plan?.days.find((d) => d.date === selected) ?? plan?.days[0];
  const library = useMemo(() => drillsFor(profile.sport).filter((d) => cat === 'all' || d.category === cat), [profile.sport, cat]);

  const weekWorkouts = s.workouts.filter((w) => Date.now() - w.at < 7 * 86_400_000);
  const weekMinutes = weekWorkouts.reduce((sum, w) => sum + w.minutes, 0);
  const weekXp = weekWorkouts.reduce((sum, w) => sum + w.xp, 0);

  return (
    <div className="screen">
      <div className="topbar">
        <h1 className="grow">Train</h1>
        <button className="btn soft sm" onClick={() => setEditing(true)}>
          Plan settings
        </button>
      </div>

      <div className="grid3">
        <div className="stat">
          <div className="v">{weekWorkouts.length}</div>
          <div className="l">drills this week</div>
        </div>
        <div className="stat">
          <div className="v">{weekMinutes}</div>
          <div className="l">minutes</div>
        </div>
        <div className="stat">
          <div className="v">{weekXp}</div>
          <div className="l">XP earned</div>
        </div>
      </div>

      {expired ? (
        <div className="card section center">
          <div style={{ fontSize: 40 }}>📅</div>
          <h3>Your week is done!</h3>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>
            Get a fresh personal plan for the next 7 days.
          </p>
          <button className="btn grad" onClick={() => s.regeneratePlan()}>
            Build my new week
          </button>
        </div>
      ) : (
        plan &&
        day && (
          <div className="section">
            <div className="section-head">
              <h3>Your 7-day plan</h3>
              <span className="tag">{GOALS.find((g) => g.id === plan.goal)?.emoji} {GOALS.find((g) => g.id === plan.goal)?.name}</span>
            </div>
            <div className="week">
              {plan.days.map((d) => {
                const date = new Date(d.date + 'T12:00:00');
                const done = d.drills.every((id) => s.done[`${d.date}|${id}`]);
                return (
                  <button key={d.date} className={selected === d.date ? 'on' : ''} onClick={() => setSelected(d.date)}>
                    <span className="d">{d.date === today ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <span className="n">{date.getDate()}</span>
                    <div className={`pip${done ? ' done' : d.rest ? ' rest' : ''}`} />
                  </button>
                );
              })}
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <div className="row between">
                <div>
                  <h3>{day.rest ? 'Recovery day 🧘' : day.title}</h3>
                  <div className="small muted">
                    {day.drills.length} drills · {planMinutes(day)} min{day.rest ? ' · optional' : ` · +${XP.planDayBonus} XP bonus for finishing all`}
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 6 }}>
                {day.drills.map((id) => {
                  const d = drill(id);
                  if (!d) return null;
                  const done = Boolean(s.done[`${day.date}|${id}`]);
                  const future = day.date > today;
                  return (
                    <button key={id} className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => nav(`/drill/${id}?date=${day.date}`)}>
                      <span className={`check${done ? ' on' : ''}`}>{done && <ICheck />}</span>
                      <span className="emoji-badge" style={{ width: 40, height: 40, fontSize: 20 }}>
                        {d.emoji}
                      </span>
                      <span className="grow">
                        <b className="ellipsis" style={{ display: 'block' }}>
                          {d.name}
                        </b>
                        <span className="small muted">
                          {d.minutes} min · +{XP.drill(d.minutes, d.intensity)} XP{future ? ' · upcoming' : ''}
                        </span>
                      </span>
                      <IChevron className="chev" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )
      )}

      <Link to="/coach" className="hero cool section" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ fontSize: 40 }}>🤖</div>
        <div className="grow">
          <h3>Ask your AI coach</h3>
          <div className="small" style={{ opacity: 0.9 }}>
            Drills, nutrition, nerves, tryouts. Any question.
          </div>
        </div>
        <IChevron width={22} height={22} />
      </Link>

      <div className="section">
        <div className="btn-row">
          <button className="btn light" onClick={() => nav('/log-game')}>
            📊 Log a game
          </button>
          <button className="btn light" onClick={() => nav('/custom-games')}>
            🎲 Custom games
          </button>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Training videos & drills</h3>
          <span className="small muted">{library.length}</span>
        </div>
        <div className="chips">
          <button className={`chip${cat === 'all' ? ' on' : ''}`} onClick={() => setCat('all')}>
            All
          </button>
          {(Object.keys(CATEGORY_NAMES) as DrillCategory[]).map((c) => (
            <button key={c} className={`chip${cat === c ? ' on' : ''}`} onClick={() => setCat(c)}>
              {CATEGORY_NAMES[c]}
            </button>
          ))}
        </div>
        <div className="stack-sm" style={{ marginTop: 8 }}>
          {library.map((d) => (
            <Link key={d.id} to={`/drill/${d.id}`} className="card tap row" style={{ padding: 12 }}>
              <span className="emoji-badge">{d.emoji}</span>
              <span className="grow">
                <b className="ellipsis" style={{ display: 'block' }}>
                  {d.name}
                </b>
                <span className="small muted">
                  {d.minutes} min · {d.level} · {Object.keys(d.gains).map((k) => ATTRS.find((a) => a.key === k)?.short).join(' ')}
                </span>
              </span>
              <span className="tag">{d.sport === 'all' ? 'All sports' : CATEGORY_NAMES[d.category]}</span>
            </Link>
          ))}
        </div>
        <p className="tiny muted center" style={{ marginTop: 10 }}>
          {DRILLS.length} drills in the library. Each one boosts the attributes shown.
        </p>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Plan settings">
        <h3 style={{ marginBottom: 10 }}>Goal</h3>
        <div className="option-grid">
          {GOALS.map((g) => (
            <button key={g.id} className={`option${goal === g.id ? ' on' : ''}`} onClick={() => setGoal(g.id)}>
              <span className="emoji">{g.emoji}</span>
              <b>{g.name}</b>
            </button>
          ))}
        </div>
        <div className="card row between" style={{ marginTop: 14 }}>
          <b>Training days a week</b>
          <Stepper value={days} onChange={setDays} min={2} max={6} />
        </div>
        <button
          className="btn grad block"
          style={{ marginTop: 16 }}
          onClick={() => {
            s.regeneratePlan(goal, days);
            setSelected(today);
            setEditing(false);
            s.showToast('New 7-day plan ready 💪');
          }}
        >
          Rebuild my plan
        </button>
        <p className="tiny muted center" style={{ marginTop: 8 }}>
          Drills you already finished keep their XP.
        </p>
      </Sheet>
    </div>
  );
}
