import { ATTRS, type Attributes, type AttrKey, type SportId, SPORT_BY_ID } from '../data/sports';

/** XP needed to go from `level` to `level + 1`. */
export function xpForNext(level: number): number {
  return 100 + 50 * (level - 1);
}

/** Total XP needed to reach `level` (level 1 starts at 0). */
export function xpToReach(level: number): number {
  const n = level - 1;
  return 100 * n + 25 * n * (n - 1);
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (xpToReach(level + 1) <= xp) level++;
  return level;
}

/** Progress inside the current level, 0..1. */
export function levelProgress(xp: number): { level: number; into: number; needed: number; pct: number } {
  const level = levelFromXp(xp);
  const into = xp - xpToReach(level);
  const needed = xpForNext(level);
  return { level, into, needed, pct: Math.max(0, Math.min(1, into / needed)) };
}

export type Tier = 'bronze' | 'silver' | 'gold' | 'elite';

export const TIERS: { id: Tier; name: string; from: number }[] = [
  { id: 'bronze', name: 'Bronze', from: 1 },
  { id: 'silver', name: 'Silver', from: 5 },
  { id: 'gold', name: 'Gold', from: 10 },
  { id: 'elite', name: 'Elite', from: 20 },
];

export function tierForLevel(level: number): Tier {
  let t: Tier = 'bronze';
  for (const tier of TIERS) if (level >= tier.from) t = tier.id;
  return t;
}

export function tierName(t: Tier): string {
  return TIERS.find((x) => x.id === t)!.name;
}

export function nextTier(level: number): { name: string; level: number } | null {
  const next = TIERS.find((t) => t.from > level);
  return next ? { name: next.name, level: next.from } : null;
}

export const CARD_TIERS: { id: Tier; name: string; from: number }[] = [
  { id: 'bronze', name: 'Bronze', from: 0 },
  { id: 'silver', name: 'Silver', from: 50 },
  { id: 'gold', name: 'Gold', from: 65 },
  { id: 'elite', name: 'Elite', from: 80 },
];

export function nextCardTier(ovr: number): { name: string; from: number } | null {
  return CARD_TIERS.find((t) => t.from > ovr) ?? null;
}

/** Card colour comes from the overall rating, like a video-game card: bronze, silver, gold, elite. */
export function cardTier(ovr: number): Tier {
  if (ovr >= 80) return 'elite';
  if (ovr >= 65) return 'gold';
  if (ovr >= 50) return 'silver';
  return 'bronze';
}

export function clampAttr(v: number): number {
  return Math.max(20, Math.min(99, v));
}

/** The 0-99 overall rating shown on the card. */
export function overall(attrs: Attributes, sportId: SportId): number {
  const w = SPORT_BY_ID[sportId].weights;
  let sum = 0;
  for (const a of ATTRS) sum += w[a.key] * Math.floor(attrs[a.key]);
  return Math.round(Math.max(1, Math.min(99, sum)));
}

/**
 * Training gain for one attribute. Gains shrink as the attribute nears 99,
 * so early work pays off fast and the top is earned.
 */
export function gainFor(current: number, base: number): number {
  const room = Math.max(0, 99 - current);
  return Math.round(base * Math.min(1.4, Math.max(0.15, room / 40)) * 100) / 100;
}

export function applyGains(attrs: Attributes, gains: Partial<Record<AttrKey, number>>): Attributes {
  const next = { ...attrs };
  for (const k of Object.keys(gains) as AttrKey[]) {
    next[k] = clampAttr(Math.round((next[k] + gainFor(next[k], gains[k] ?? 0)) * 100) / 100);
  }
  return next;
}

export type Experience = 'beginner' | 'amateur' | 'club' | 'elite';

/** Experience only shapes the training plan. It never changes the rating. */
export const EXPERIENCE: { id: Experience; name: string; hint: string }[] = [
  { id: 'beginner', name: 'Beginner', hint: 'Just starting out' },
  { id: 'amateur', name: 'Amateur', hint: 'I play for fun or at school' },
  { id: 'club', name: 'Club player', hint: 'I play for a team in a league' },
  { id: 'elite', name: 'Pro track', hint: 'Academy, college or semi-pro' },
];

/** Every account starts here. Only an assessment (AI or a certified referee) moves a rating. */
export const START_RATING = 40;

/** The most any one assessment can move a single attribute, up or down. */
export const MAX_STEP = 6;

export function startingAttributes(): Attributes {
  const out = {} as Attributes;
  for (const a of ATTRS) out[a.key] = START_RATING;
  return out;
}

export function ageFrom(birthDate: string, now = new Date()): number {
  const b = new Date(birthDate + 'T00:00:00');
  if (Number.isNaN(b.getTime())) return 0;
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export const XP = {
  drill: (minutes: number, intensity: number) => Math.round(10 + minutes * 2 * intensity),
  planDayBonus: 50,
  game: 40,
  verifiedGame: 20,
  highlight: 25,
  post: 5,
  apply: 10,
  quizPass: 120,
  refCall: 12,
  streak: (days: number) => Math.min(50, days * 5),
};
