import { DRILLS, type Drill } from '../data/drills';
import type { AttrKey, SportId } from '../data/sports';
import type { Experience } from './progress';
import { hash, rng, shuffle } from './rng';

export type Goal = 'speed' | 'skill' | 'strength' | 'stamina' | 'allround';

export const GOALS: { id: Goal; name: string; emoji: string; focus: AttrKey[] }[] = [
  { id: 'skill', name: 'Sharpen my skills', emoji: '🎯', focus: ['skl', 'iq'] },
  { id: 'speed', name: 'Get faster', emoji: '⚡', focus: ['spd', 'agi'] },
  { id: 'strength', name: 'Get stronger', emoji: '💪', focus: ['pow'] },
  { id: 'stamina', name: 'Last longer', emoji: '🫀', focus: ['sta'] },
  { id: 'allround', name: 'Make the team', emoji: '🏆', focus: ['skl', 'spd', 'pow', 'sta', 'iq', 'agi'] },
];

export interface PlanDay {
  date: string; // YYYY-MM-DD
  rest: boolean;
  title: string;
  drills: string[];
}

export interface Plan {
  weekOf: string;
  goal: Goal;
  daysPerWeek: number;
  days: PlanDay[];
}

export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(key: string, n: number): string {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Which of the 7 days are training days, spread out so rest days fall between hard days. */
export function trainingPattern(daysPerWeek: number): boolean[] {
  const n = Math.max(2, Math.min(6, daysPerWeek));
  const patterns: Record<number, boolean[]> = {
    2: [true, false, false, true, false, false, false],
    3: [true, false, true, false, true, false, false],
    4: [true, true, false, true, false, true, false],
    5: [true, true, false, true, true, true, false],
    6: [true, true, true, false, true, true, true],
  };
  return patterns[n];
}

function score(d: Drill, focus: AttrKey[]): number {
  return focus.reduce((s, k) => s + (d.gains[k] ?? 0), 0);
}

/**
 * A personalised 7-day plan starting today: a warm-up, two main drills chosen for the
 * athlete's sport and goal, and a finisher on training days; light recovery on rest days.
 */
export function buildPlan(opts: {
  userId: string;
  sport: SportId;
  goal: Goal;
  daysPerWeek: number;
  experience: Experience;
  start: string;
}): Plan {
  const r = rng(hash(`${opts.userId}|${opts.start}|${opts.goal}|${opts.sport}`));
  const focus = GOALS.find((g) => g.id === opts.goal)!.focus;
  const pattern = trainingPattern(opts.daysPerWeek);
  const allowAdvanced = opts.experience === 'club' || opts.experience === 'elite';

  const pool = DRILLS.filter(
    (d) => (d.sport === 'all' || d.sport === opts.sport) && d.id !== 'warmup-dynamic' && d.id !== 'recovery-stretch',
  ).filter((d) => allowAdvanced || d.level !== 'Advanced');

  const sportSkills = shuffle(r, pool.filter((d) => d.sport === opts.sport));
  const ranked = shuffle(r, pool).sort((a, b) => score(b, focus) - score(a, focus));
  const finishers = shuffle(
    r,
    pool.filter((d) => d.category === 'conditioning' || d.category === 'strength'),
  );

  let skillIdx = 0;
  let focusIdx = 0;
  let finIdx = 0;
  let session = 0;
  const days: PlanDay[] = [];

  for (let i = 0; i < 7; i++) {
    const date = addDays(opts.start, i);
    if (!pattern[i]) {
      days.push({ date, rest: true, title: 'Recovery day', drills: ['recovery-stretch'] });
      continue;
    }
    const picks: string[] = ['warmup-dynamic'];
    const add = (d: Drill | undefined) => {
      if (d && !picks.includes(d.id)) picks.push(d.id);
    };
    // A sport skill every session, so the athlete always touches the ball.
    if (sportSkills.length) add(sportSkills[skillIdx++ % sportSkills.length]);
    // One drill for the goal, rotating through the best matches.
    const top = ranked.slice(0, Math.max(4, Math.ceil(ranked.length / 3)));
    for (let tries = 0; tries < top.length && picks.length < 3; tries++) add(top[focusIdx++ % top.length]);
    // A conditioning or strength finisher on alternate sessions.
    if (session % 2 === 1 && finishers.length) {
      for (let tries = 0; tries < finishers.length && picks.length < 4; tries++) add(finishers[finIdx++ % finishers.length]);
    }
    const main = DRILLS.find((d) => d.id === picks[1]);
    days.push({ date, rest: false, title: main ? main.name : 'Training', drills: picks });
    session++;
  }
  return { weekOf: opts.start, goal: opts.goal, daysPerWeek: opts.daysPerWeek, days };
}

export function planMinutes(day: PlanDay): number {
  return day.drills.reduce((s, id) => s + (DRILLS.find((d) => d.id === id)?.minutes ?? 0), 0);
}
