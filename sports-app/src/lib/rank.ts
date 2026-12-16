import type { SportId } from '../data/sports';
import { overall } from './progress';
import type { Person } from './types';

export type AgeGroup = 'all' | 'u18' | '18-23' | '24+';

export interface RankFilter {
  sport: SportId;
  country?: string;
  position?: string;
  age?: AgeGroup;
}

function ageOk(age: number, g: AgeGroup | undefined): boolean {
  switch (g) {
    case 'u18':
      return age < 18;
    case '18-23':
      return age >= 18 && age <= 23;
    case '24+':
      return age >= 24;
    default:
      return true;
  }
}

/** Athletes in a sport, best first: by overall rating, then XP, then name. */
export function leaderboard(people: Person[], f: RankFilter): { p: Person; rating: number; rank: number }[] {
  return people
    .filter((p) => p.roles.includes('athlete') && p.sport === f.sport)
    .filter((p) => !f.country || p.country === f.country)
    .filter((p) => !f.position || p.position === f.position)
    .filter((p) => ageOk(p.age, f.age))
    .map((p) => ({ p, rating: overall(p.attrs, p.sport) }))
    .sort((a, b) => b.rating - a.rating || b.p.xp - a.p.xp || a.p.name.localeCompare(b.p.name))
    .map((x, i) => ({ ...x, rank: i + 1 }));
}

export function rankOf(people: Person[], id: string, f: RankFilter): number | undefined {
  return leaderboard(people, f).find((x) => x.p.id === id)?.rank;
}
