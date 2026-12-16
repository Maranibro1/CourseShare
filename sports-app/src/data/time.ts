/** Time helpers shared by the store and the screens. There is no sample data: everything comes from real accounts. */
import type { SportId } from './sports';

export const DAY = 86_400_000;
export const HOUR = 3_600_000;

/** Start of this week (Monday, 00:00 local time). */
export function weekStart(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

/** Typical game length in minutes, used to show a game as "live now". */
export function gameLength(sportId: SportId): number {
  const minutes: Record<SportId, number> = {
    basketball: 100,
    soccer: 105,
    football: 180,
    tennis: 120,
    volleyball: 100,
    rugby: 100,
    baseball: 180,
    cricket: 210,
    icehockey: 150,
    handball: 75,
    tabletennis: 60,
  };
  return minutes[sportId];
}

/** Whether a game in this sport can end level. */
export function allowsDraws(sportId: SportId): boolean {
  return sportId === 'soccer' || sportId === 'rugby' || sportId === 'cricket' || sportId === 'handball' || sportId === 'football';
}
