import { describe, expect, it } from 'vitest';
import { SPORTS } from '../data/sports';
import { getWorld, scoreFor, DAY } from '../data/world';
import { COURSES } from '../data/referee';
import { DRILLS, drillsFor } from '../data/drills';
import { addDays, buildPlan, dayKey, trainingPattern } from './plan';
import { applyGains, levelFromXp, levelProgress, overall, tierForLevel, xpForNext, xpToReach, ageFrom } from './progress';
import { leaderboard, rankOf } from './rank';
import { rng } from './rng';
import { initialData, runScheduled, type Data } from './store';
import type { League, Game, Profile } from './types';
import { standings } from './view';

describe('levels and tiers', () => {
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
  it('gives Bronze, Silver, Gold and Elite cards', () => {
    expect(tierForLevel(1)).toBe('bronze');
    expect(tierForLevel(5)).toBe('silver');
    expect(tierForLevel(10)).toBe('gold');
    expect(tierForLevel(20)).toBe('elite');
  });
  it('keeps attributes between 20 and 99 and slows gains near the top', () => {
    const low = applyGains({ spd: 40, pow: 40, skl: 40, sta: 40, iq: 40, agi: 40 }, { spd: 1 });
    const high = applyGains({ spd: 95, pow: 40, skl: 40, sta: 40, iq: 40, agi: 40 }, { spd: 1 });
    expect(low.spd - 40).toBeGreaterThan(high.spd - 95);
    expect(high.spd).toBeLessThanOrEqual(99);
  });
  it('weights each sport so a rating stays between 1 and 99', () => {
    for (const s of SPORTS) {
      const sum = Object.values(s.weights).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 5);
      expect(overall({ spd: 99, pow: 99, skl: 99, sta: 99, iq: 99, agi: 99 }, s.id)).toBe(99);
    }
  });
  it('works out age from a birth date', () => {
    expect(ageFrom('2010-06-15', new Date('2026-06-14'))).toBe(15);
    expect(ageFrom('2010-06-15', new Date('2026-06-15'))).toBe(16);
  });
});

describe('7-day plan', () => {
  it('trains on the chosen number of days', () => {
    for (let n = 2; n <= 6; n++) expect(trainingPattern(n).filter(Boolean).length).toBe(n);
    // The app offers 2 to 6 days; anything outside is clamped.
    expect(trainingPattern(1).filter(Boolean).length).toBe(2);
    expect(trainingPattern(7).filter(Boolean).length).toBe(6);
  });
  it('builds 7 consecutive days with real drills for the sport', () => {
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

describe('sample world', () => {
  const now = new Date('2026-05-06T12:00:00Z').getTime();
  it('is the same for the same country and week', () => {
    const a = getWorld('KE', now);
    const b = getWorld('NG', now);
    const c = getWorld('KE', now + 2 * 3_600_000);
    expect(a.people.map((p) => p.id)).toEqual(c.people.map((p) => p.id));
    expect(a.people[0].name).toBe(c.people[0].name);
    expect(b.people.some((p) => p.country === 'NG')).toBe(true);
  });
  it('has teams, leagues and opportunities for every sport', () => {
    const w = getWorld('US', now);
    for (const s of SPORTS) {
      expect(w.teams.filter((t) => t.sport === s.id).length).toBeGreaterThanOrEqual(4);
      expect(w.leagues.filter((l) => l.sport === s.id).length).toBeGreaterThanOrEqual(1);
      expect(w.opportunities.filter((o) => o.sport === s.id).length).toBeGreaterThan(0);
    }
    const ids = new Set(w.people.map((p) => p.id));
    for (const t of w.teams) for (const pid of t.roster) expect(ids.has(pid)).toBe(true);
  });
  it('never produces impossible scores', () => {
    for (let i = 0; i < 300; i++) {
      const r = rng(i);
      const [bh, ba] = scoreFor('basketball', r);
      expect(bh).not.toBe(ba);
      const [th, ta] = scoreFor('tennis', r);
      expect(Math.max(th, ta)).toBe(2);
      const [vh, va] = scoreFor('volleyball', r);
      expect(Math.max(vh, va)).toBe(3);
      const [rh, ra] = scoreFor('rugby', r);
      expect(rh).not.toBe(1);
      expect(ra).not.toBe(1);
    }
  });
});

describe('content', () => {
  it('has a referee course and drills for every sport', () => {
    for (const s of SPORTS) {
      const c = COURSES.find((x) => x.sport === s.id)!;
      expect(c).toBeTruthy();
      expect(c.quiz.length).toBeGreaterThanOrEqual(5);
      for (const q of [...c.quiz, ...c.incidents]) expect(q.answer).toBeLessThan(q.options.length);
      expect(drillsFor(s.id).length).toBeGreaterThanOrEqual(5);
    }
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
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

describe('rankings', () => {
  it('ranks athletes in a sport best first and finds a player', () => {
    const w = getWorld('GB', Date.now());
    const lb = leaderboard(w.people, { sport: 'basketball' });
    for (let i = 1; i < lb.length; i++) expect(lb[i - 1].rating).toBeGreaterThanOrEqual(lb[i].rating);
    expect(rankOf(w.people, lb[2].p.id, { sport: 'basketball' })).toBe(3);
  });
});

describe('simulated community', () => {
  const profile: Profile = {
    id: 'me', name: 'Test Player', username: 'test', birthDate: `${new Date().getFullYear() - 22}-01-01`, country: 'KE', city: 'Nairobi', roles: ['athlete'],
    sport: 'soccer', sports: ['soccer'], position: 'ST', heightCm: 175, weightKg: 70, dominant: 'Right', bio: '', experience: 'amateur',
    goal: 'allround', daysPerWeek: 4, avatar: { skin: 1, hair: 1, jersey: '#6C4BFF', number: 9 }, createdAt: 0,
  };
  const base = (): Data => ({ ...initialData(), profile, attrs: { spd: 60, pow: 60, skl: 60, sta: 60, iq: 60, agi: 60 } });

  it('accepts a fitting application and declines one outside the age range', () => {
    const now = Date.now();
    const w = getWorld('KE', now);
    const o = w.opportunities.find((x) => x.sport === 'soccer' && x.ageMin <= 22 && x.ageMax >= 22)!;
    const fit = { ...profile, position: o.positions[0] ?? profile.position };
    const s = { ...base(), profile: fit, applications: [{ id: 'a1', opportunityId: o.id, at: now, status: 'sent' as const, note: '', ratingAtApply: 99 }] };
    const res = runScheduled(s, { id: 's1', kind: 'app-decision', ref: 'a1', due: now }, now);
    expect(res.patch.applications?.[0].status).toBe('accepted');
    expect(res.patch.notifications?.length).toBe(1);

    const young = { ...s, profile: { ...fit, birthDate: `${new Date().getFullYear() - 8}-01-01` } };
    const res2 = runScheduled(young, { id: 's2', kind: 'app-decision', ref: 'a1', due: now }, now);
    expect(res2.patch.applications?.[0].status).toBe('declined');
  });

  it('replies to messages and keeps coaches sending game requests', () => {
    const now = Date.now();
    const w = getWorld('KE', now);
    const coach = w.people.find((p) => p.roles.includes('coach'))!;
    const s = { ...base(), chats: { [coach.id]: [{ id: 'm1', from: 'me', text: 'Hi coach, any tryouts soon?', at: now }] } };
    const reply = runScheduled(s, { id: 's3', kind: 'chat-reply', ref: coach.id, due: now }, now);
    expect(reply.patch.chats?.[coach.id]).toHaveLength(2);
    const req = runScheduled(base(), { id: 's4', kind: 'request-in', ref: 'x', due: now }, now);
    expect(req.patch.requests).toHaveLength(1);
    expect(req.next).toHaveLength(1);
    expect(req.next[0].due).toBeGreaterThan(now + 5 * 3_600_000);
    expect(req.next[0].due).toBeLessThan(now + DAY);
  });

  it('does nothing for a blocked person', () => {
    const now = Date.now();
    const w = getWorld('KE', now);
    const p = w.people[5];
    const s = { ...base(), blocked: [p.id], chats: { [p.id]: [{ id: 'm1', from: 'me', text: 'hey', at: now }] } };
    expect(runScheduled(s, { id: 's5', kind: 'chat-reply', ref: p.id, due: now }, now).patch.chats).toBeUndefined();
  });
});
