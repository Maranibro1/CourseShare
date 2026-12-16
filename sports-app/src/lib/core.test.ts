import { describe, expect, it } from 'vitest';
import { ATTRS, SPORTS } from '../data/sports';
import { allowsDraws, gameLength } from '../data/time';
import { COURSES, EXAM_SIZE, course, shuffleOptions } from '../data/referee';
import { DRILLS, drillsFor } from '../data/drills';
import { capChange, skillTest, stepToward, targetsFromTests } from './assess';
import { addDays, buildPlan, dayKey, trainingPattern } from './plan';
import {
  MAX_STEP,
  START_RATING,
  ageFrom,
  cardTier,
  levelFromXp,
  levelProgress,
  overall,
  startingAttributes,
  xpForNext,
  xpToReach,
} from './progress';
import { leaderboard, rankOf } from './rank';
import { rng } from './rng';
import { ME, initialData, type Data } from './store';
import type { Attributes } from '../data/sports';
import type { Game, League, Person, Profile } from './types';
import { buildView, standings } from './view';

const flat = (n: number): Attributes => ({ spd: n, pow: n, skl: n, sta: n, iq: n, agi: n });

describe('levels', () => {
  it('needs more XP for each level', () => {
    expect(xpForNext(1)).toBe(100);
    expect(xpForNext(2)).toBe(150);
    expect(xpToReach(1)).toBe(0);
    expect(xpToReach(3)).toBe(250);
  });
  it('turns XP into levels at the right points', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(250)).toBe(3);
    const p = levelProgress(175);
    expect(p.level).toBe(2);
    expect(p.into).toBe(75);
    expect(p.needed).toBe(150);
  });
  it('works out age from a birth date', () => {
    expect(ageFrom('2010-06-15', new Date('2026-06-14'))).toBe(15);
    expect(ageFrom('2010-06-15', new Date('2026-06-15'))).toBe(16);
  });
});

describe('ratings', () => {
  it('starts every new player at the same rating', () => {
    const a = startingAttributes();
    for (const k of ATTRS) expect(a[k.key]).toBe(START_RATING);
    for (const s of SPORTS) expect(overall(a, s.id)).toBe(START_RATING);
    expect(cardTier(overall(a, 'soccer'))).toBe('bronze');
  });
  it('picks the card from the overall rating', () => {
    expect(cardTier(49)).toBe('bronze');
    expect(cardTier(50)).toBe('silver');
    expect(cardTier(65)).toBe('gold');
    expect(cardTier(80)).toBe('elite');
  });
  it('weights each sport so a rating stays between 1 and 99', () => {
    for (const s of SPORTS) {
      const sum = Object.values(s.weights).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 5);
      expect(overall(flat(99), s.id)).toBe(99);
    }
  });
  it('moves at most MAX_STEP points per assessment, up or down', () => {
    const next = stepToward(flat(40), { spd: 90, pow: 10, skl: 43 });
    expect(next.spd).toBe(40 + MAX_STEP);
    expect(next.pow).toBe(40 - MAX_STEP);
    expect(next.skl).toBe(43);
    expect(next.sta).toBe(40);
  });
  it('ignores junk in proposed ratings', () => {
    const next = capChange(flat(50), { spd: 'fast', pow: Number.NaN, skl: 99, iq: '52' });
    expect(next.spd).toBe(50);
    expect(next.pow).toBe(50);
    expect(next.skl).toBe(50 + MAX_STEP);
    expect(next.iq).toBe(52);
  });
  it('rates better test results higher', () => {
    const slow = targetsFromTests({ sprint: 6, jump: 25, pushups: 10, shuttle: 6.5, beep: 4, skill: 5 }, []);
    const fast = targetsFromTests({ sprint: 4, jump: 65, pushups: 50, shuttle: 4.4, beep: 12, skill: 18 }, []);
    for (const k of ['spd', 'pow', 'sta', 'skl', 'agi'] as const) {
      expect(fast[k] ?? 0).toBeGreaterThan(slow[k] ?? 0);
    }
  });
});

describe('7-day plan', () => {
  it('trains on the chosen number of days', () => {
    for (let n = 2; n <= 6; n++) expect(trainingPattern(n).filter(Boolean).length).toBe(n);
    expect(trainingPattern(1).filter(Boolean).length).toBe(2);
    expect(trainingPattern(7).filter(Boolean).length).toBe(6);
  });
  it('builds 7 consecutive days with real drills for every sport', () => {
    for (const s of SPORTS) {
      const plan = buildPlan({ userId: 'u1', sport: s.id, goal: 'allround', daysPerWeek: 4, experience: 'amateur', start: '2026-03-30' });
      expect(plan.days).toHaveLength(7);
      expect(plan.days[6].date).toBe(addDays('2026-03-30', 6));
      expect(plan.days.filter((d) => !d.rest)).toHaveLength(4);
      const ids = new Set(drillsFor(s.id).map((d) => d.id));
      for (const d of plan.days) for (const id of d.drills) expect(ids.has(id)).toBe(true);
    }
  });
  it('uses local calendar days', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });
});

describe('sports content', () => {
  it('has 11 sports, each with a full referee course, drills, a skill test and a game length', () => {
    expect(SPORTS).toHaveLength(11);
    for (const s of SPORTS) {
      const c = COURSES.find((x) => x.sport === s.id);
      expect(c, s.id).toBeTruthy();
      expect(course(s.id).sport).toBe(s.id);
      expect(c!.lessons.length).toBeGreaterThanOrEqual(7);
      expect(c!.quiz.length).toBeGreaterThan(EXAM_SIZE);
      expect(c!.incidents.length).toBeGreaterThanOrEqual(6);
      for (const q of [...c!.quiz, ...c!.incidents]) {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
        expect(new Set(q.options).size).toBe(q.options.length);
      }
      expect(new Set(c!.quiz.map((q) => q.q)).size).toBe(c!.quiz.length);
      expect(new Set(c!.lessons.map((l) => l.title)).size, `${s.id} lesson titles`).toBe(c!.lessons.length);
      expect(drillsFor(s.id).filter((d) => d.sport === s.id).length).toBeGreaterThanOrEqual(3);
      expect(skillTest(s.id).length).toBeGreaterThan(10);
      expect(gameLength(s.id)).toBeGreaterThan(0);
    }
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
    expect(allowsDraws('soccer')).toBe(true);
    expect(allowsDraws('basketball')).toBe(false);
  });
  it('keeps the right answer when options are shuffled', () => {
    const q = { q: 'x', options: ['right', 'a', 'b', 'c'], answer: 0, why: '' };
    const seen = new Set<number>();
    for (let i = 0; i < 50; i++) {
      const s = shuffleOptions(q, rng(i));
      expect(s.options[s.answer]).toBe('right');
      expect([...s.options].sort()).toEqual([...q.options].sort());
      seen.add(s.answer);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('league table', () => {
  const league: League = { id: 'L', name: 'L', sport: 'soccer', region: 'x', country: 'KE', level: 'Community', teamIds: ['a', 'b', 'c'], season: '2026' };
  const g = (id: string, h: string, a: string, hs?: number, as?: number): Game => ({
    id, sport: 'soccer', leagueId: 'L', homeId: h, awayId: a, at: 0, venue: '', city: '', price: 0, vipPrice: 0, streamed: false, homeScore: hs, awayScore: as,
  });
  it('gives 3 for a win and 1 for a draw, and skips unplayed games', () => {
    const t = standings(league, [g('1', 'a', 'b', 2, 0), g('2', 'b', 'c', 1, 1), g('3', 'a', 'c')]);
    expect(t.map((r) => r.teamId)).toEqual(['a', 'c', 'b']);
    expect(t[0]).toMatchObject({ played: 1, won: 1, points: 3, pf: 2, pa: 0 });
    expect(t.find((r) => r.teamId === 'c')).toMatchObject({ played: 1, drawn: 1, points: 1 });
  });
});

describe('accounts on one phone', () => {
  const profile = (id: string, name: string, role: Profile['roles'][number] = 'athlete'): Profile => ({
    id, name, username: name.toLowerCase(), birthDate: '2004-01-01', country: 'KE', city: 'Nairobi', roles: [role],
    sport: 'soccer', sports: ['soccer'], position: 'ST', heightCm: 175, weightKg: 70, dominant: 'Right', bio: '', experience: 'amateur',
    goal: 'allround', daysPerWeek: 4, avatar: { skin: 1, hair: 1, jersey: '#6C4BFF', number: 9 }, createdAt: 0,
  });
  const account = (p: Profile, extra: Partial<Data> = {}): Data => ({ ...initialData(), profile: p, attrs: startingAttributes(), ...extra });

  it('shows no one but the real accounts', () => {
    const a = account(profile('pa', 'Amina'));
    const v = buildView(a, { pa: a });
    expect(v.people).toHaveLength(1);
    expect(v.people[0].id).toBe(ME);
    expect(v.teams).toHaveLength(0);
    expect(v.games).toHaveLength(0);
    expect(v.posts).toHaveLength(0);
  });

  it('joins other accounts, maps ids and counts follows and likes', () => {
    const post = { id: 'post-a', authorId: ME, at: 1, text: 'First session done', sport: 'soccer' as const, likes: 0, comments: [] };
    const a = account(profile('pa', 'Amina'), { myPosts: [post] });
    const b = account(profile('pb', 'Brian', 'coach'), {
      following: ['pa'],
      liked: ['post-a'],
      comments: { 'post-a': [{ id: 'c1', authorId: ME, text: 'Nice work', at: 2 }] },
    });
    const v = buildView(a, { pa: a, pb: b });
    expect(v.people.map((p) => p.id).sort()).toEqual([ME, 'pb'].sort());
    expect(v.me?.followers).toBe(1);
    expect(v.posts).toHaveLength(1);
    expect(v.posts[0].authorId).toBe(ME);
    expect(v.posts[0].likes).toBe(1);
    expect(v.posts[0].comments[0].authorId).toBe('pb');

    // Seen from Brian's account, Amina is a normal person and Brian is "me".
    const vb = buildView(b, { pa: a, pb: b });
    expect(vb.me?.roles).toEqual(['coach']);
    expect(vb.posts[0].authorId).toBe('pa');
    expect(vb.posts[0].comments[0].authorId).toBe(ME);
  });

  it('hides blocked accounts', () => {
    const a = account(profile('pa', 'Amina'), { blocked: ['pb'] });
    const b = account(profile('pb', 'Brian'));
    expect(buildView(a, { pa: a, pb: b }).people.map((p) => p.id)).toEqual([ME]);
  });
});

describe('rankings', () => {
  it('ranks athletes in a sport best first and finds a player', () => {
    const person = (id: string, n: number): Person => ({
      id, name: id, username: id, country: 'KE', city: '', roles: ['athlete'], sport: 'basketball', position: 'PG', age: 20,
      heightCm: 180, weightKg: 75, attrs: flat(n), xp: 0, verified: false, followers: 0, bio: '', avatar: { skin: 1, hair: 1, jersey: '#000', number: 1 }, totals: {}, games: 0,
    });
    const people = [person('a', 45), person('b', 70), person('c', 55), person('d', 40)];
    const lb = leaderboard(people, { sport: 'basketball' });
    for (let i = 1; i < lb.length; i++) expect(lb[i - 1].rating).toBeGreaterThanOrEqual(lb[i].rating);
    expect(lb[0].p.id).toBe('b');
    expect(rankOf(people, 'a', { sport: 'basketball' })).toBe(3);
  });
});
