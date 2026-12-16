/**
 * Ratings only move through an assessment: the built-in evaluator, Claude, or a certified referee.
 * Every assessment is capped, so one session can never jump a player more than MAX_STEP per attribute.
 */
import { ATTRS, type AttrKey, type Attributes, type SportId, SPORT_BY_ID } from '../data/sports';
import { clampAttr, MAX_STEP } from './progress';
import type { GameLog } from './types';

export const SELF_COOLDOWN = 24 * 60 * 60 * 1000;
export const REF_COOLDOWN = 24 * 60 * 60 * 1000;

export interface Assessment {
  id: string;
  at: number;
  source: 'ai' | 'claude' | 'referee';
  /** Referee account id (in the owner's frame: ME means the owner). */
  by?: string;
  byName?: string;
  sport: SportId;
  before: Attributes;
  after: Attributes;
  note: string;
}

export interface FitnessTests {
  /** 30 m sprint, seconds. */
  sprint?: number;
  /** Standing vertical jump, cm. */
  jump?: number;
  /** Push-ups in one minute. */
  pushups?: number;
  /** 5-10-5 shuttle, seconds. */
  shuttle?: number;
  /** Beep test level reached. */
  beep?: number;
  /** Successful reps out of 20 in the sport's skill test. */
  skill?: number;
  /** Rules and tactics questions answered correctly. */
  quizCorrect?: number;
  quizTotal?: number;
}

export const TEST_INFO: { key: keyof FitnessTests; label: string; unit: string; min: number; max: number; step: number; hint: string }[] = [
  { key: 'sprint', label: '30 m sprint', unit: 's', min: 3.5, max: 9, step: 0.05, hint: 'From a standing start. Time it with a friend.' },
  { key: 'shuttle', label: '5-10-5 shuttle', unit: 's', min: 3.8, max: 9, step: 0.05, hint: 'Run 5 m, back 10 m, back 5 m, touching each line.' },
  { key: 'jump', label: 'Vertical jump', unit: 'cm', min: 5, max: 110, step: 1, hint: 'Mark your reach, jump, mark the highest touch. The difference is your jump.' },
  { key: 'pushups', label: 'Push-ups in 1 minute', unit: 'reps', min: 0, max: 100, step: 1, hint: 'Chest to a fist’s height from the floor, arms straight at the top.' },
  { key: 'beep', label: 'Beep test level', unit: 'level', min: 1, max: 16, step: 0.5, hint: 'The 20 m multistage fitness test. Free audio tracks are online.' },
];

/** The sport-specific skill test: 20 attempts, count the successful ones. */
export function skillTest(sport: SportId): string {
  const tests: Record<SportId, string> = {
    basketball: '20 free throws. Count the makes.',
    soccer: '20 passes from 15 m at a 1 m wide target (two cones). Count the hits.',
    football: '20 throws (QB) or catches (others) at 15 yards. Count completions.',
    tennis: '20 first serves. Count the ones that land in.',
    volleyball: '20 serves. Count the ones that land in.',
    rugby: '20 passes off both hands to a target 8 m away. Count the hits.',
    baseball: '20 pitches or swings off a tee into the field of play. Count strikes or solid hits.',
    cricket: '20 balls bowled on a good length, or 20 balls batted cleanly in the nets. Count successes.',
    icehockey: '20 wrist shots from the slot at an empty net corner target. Count the hits.',
    handball: '20 jump shots from 9 m at a corner target. Count the goals.',
    tabletennis: '20 forehand topspins against feeding or a robot. Count the ones that land.',
  };
  return tests[sport];
}

const lerp = (v: number, from: number, to: number, lo: number, hi: number) => {
  const t = (v - from) / (to - from);
  return lo + Math.max(0, Math.min(1, t)) * (hi - lo);
};

/** What the tests say each attribute should be, 25-95. Undefined when there is no evidence. */
export function targetsFromTests(t: FitnessTests, logs: GameLog[]): Partial<Attributes> {
  const out: Partial<Attributes> = {};
  if (t.sprint !== undefined) out.spd = lerp(t.sprint, 6.5, 3.8, 25, 95);
  if (t.shuttle !== undefined) out.agi = lerp(t.shuttle, 7, 4.2, 25, 95);
  const pow: number[] = [];
  if (t.jump !== undefined) pow.push(lerp(t.jump, 20, 80, 25, 95));
  if (t.pushups !== undefined) pow.push(lerp(t.pushups, 5, 70, 25, 95));
  if (pow.length) out.pow = pow.reduce((a, b) => a + b, 0) / pow.length;
  if (t.beep !== undefined) out.sta = lerp(t.beep, 2, 14, 25, 95);
  if (t.skill !== undefined) out.skl = lerp(t.skill, 0, 20, 25, 95);
  const iq: number[] = [];
  if (t.quizTotal) iq.push(lerp((t.quizCorrect ?? 0) / t.quizTotal, 0, 1, 30, 90));
  if (logs.length >= 3) {
    const wins = logs.filter((g) => g.result === 'W').length + logs.filter((g) => g.result === 'D').length / 2;
    iq.push(lerp(wins / logs.length, 0, 1, 35, 85));
  }
  if (iq.length) out.iq = iq.reduce((a, b) => a + b, 0) / iq.length;
  return out;
}

/** Moves each attribute toward its target, at most MAX_STEP. */
export function stepToward(current: Attributes, target: Partial<Attributes>): Attributes {
  const next = { ...current };
  for (const a of ATTRS) {
    const t = target[a.key];
    if (t === undefined || Number.isNaN(t)) continue;
    const diff = Math.max(-MAX_STEP, Math.min(MAX_STEP, Math.round(t) - Math.round(current[a.key])));
    next[a.key] = clampAttr(Math.round(current[a.key]) + diff);
  }
  return next;
}

/** Keeps any proposed rating (from Claude or a referee) inside the per-assessment cap. */
export function capChange(current: Attributes, proposed: Partial<Record<AttrKey, unknown>>): Attributes {
  const target: Partial<Attributes> = {};
  for (const a of ATTRS) {
    const v = Number(proposed[a.key]);
    if (Number.isFinite(v)) target[a.key] = v;
  }
  return stepToward(current, target);
}

export function changeSummary(before: Attributes, after: Attributes): string {
  const parts: string[] = [];
  for (const a of ATTRS) {
    const d = Math.round(after[a.key]) - Math.round(before[a.key]);
    if (d) parts.push(`${a.short} ${d > 0 ? '+' : ''}${d}`);
  }
  return parts.length ? parts.join(' · ') : 'No change';
}

export function builtInNote(sport: SportId, before: Attributes, after: Attributes, t: FitnessTests): string {
  const ups = ATTRS.filter((a) => after[a.key] > before[a.key]).map((a) => a.name.toLowerCase());
  const downs = ATTRS.filter((a) => after[a.key] < before[a.key]).map((a) => a.name.toLowerCase());
  const tested = Object.values(t).filter((v) => v !== undefined).length;
  const lines = [`Built-in evaluator: ${tested} measurement${tested === 1 ? '' : 's'} for ${SPORT_BY_ID[sport].name}.`];
  if (ups.length) lines.push(`Up: ${ups.join(', ')}.`);
  if (downs.length) lines.push(`Down: ${downs.join(', ')}.`);
  if (!ups.length && !downs.length) lines.push('Your results match your current rating.');
  lines.push(`Each assessment moves an attribute by at most ${MAX_STEP}, so keep testing as you improve.`);
  return lines.join(' ');
}

/** The prompt for a Claude assessment. Claude answers with JSON only. */
export function claudeAssessPrompt(sport: SportId, position: string, age: number, current: Attributes, t: FitnessTests, logs: GameLog[]): string {
  const sp = SPORT_BY_ID[sport];
  const recent = logs.slice(0, 10).map((g) => ({ result: g.result, score: `${g.scoreFor}-${g.scoreAgainst}`, stats: g.stats, verified: g.verified }));
  return [
    `You are a strict, fair ${sp.name} scout. Rate this ${age}-year-old ${position} on six attributes from 20 to 99.`,
    'Attributes: spd (speed), pow (power), skl (skill), sta (stamina), iq (game sense), agi (agility).',
    `Current ratings: ${JSON.stringify(current)}.`,
    `Measured tests (missing = not done): ${JSON.stringify({ ...t, skillTest: skillTest(sport) })}.`,
    `Recent logged games: ${JSON.stringify(recent)}.`,
    'Only change an attribute when the evidence supports it. Leave the rest at their current value.',
    'Reply with JSON only, no other text: {"attrs":{"spd":n,"pow":n,"skl":n,"sta":n,"iq":n,"agi":n},"note":"two short sentences of feedback"}',
  ].join('\n');
}

export function parseClaudeAssessment(text: string): { attrs: Partial<Record<AttrKey, unknown>>; note: string } | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const data = JSON.parse(text.slice(start, end + 1)) as { attrs?: Record<string, unknown>; note?: unknown };
    if (!data.attrs || typeof data.attrs !== 'object') return null;
    return { attrs: data.attrs as Partial<Record<AttrKey, unknown>>, note: typeof data.note === 'string' ? data.note.slice(0, 400) : '' };
  } catch {
    return null;
  }
}
