/** Joins the sample world with what the user created, for the screens. */
import { useMemo } from 'react';
import { getWorld, gameLength, HOUR, scoreFor, type World } from '../data/world';
import { SPORTS, type SportId, SPORT_BY_ID } from '../data/sports';
import { hash, int, rng } from './rng';
import { ME, mePerson, useApp, type Data } from './store';
import { overall } from './progress';
import type { Game, League, Opportunity, Person, Post, Product, Store, Team } from './types';

export interface View extends World {
  me: Person | null;
}

export function buildView(s: Data, now = Date.now()): View {
  const country = s.profile?.country ?? 'KE';
  const w = getWorld(country, now);
  const me = mePerson(s);
  const blocked = new Set(s.blocked);
  const people = me ? [me, ...w.people.filter((p) => !blocked.has(p.id))] : w.people;

  // Teams the user joined include the user on the roster.
  const teams: Team[] = [
    ...s.myTeams,
    ...w.teams.map((t) => (s.joinedTeams.includes(t.id) ? { ...t, roster: [...t.roster, ME] } : t)),
  ];
  const leagues: League[] = [...s.myLeagues, ...w.leagues];
  const games: Game[] = [
    ...s.myGames,
    ...w.games.map((g) => {
      const res = s.results[g.id];
      return res ? { ...g, homeScore: res[0], awayScore: res[1] } : g;
    }),
  ].sort((a, b) => a.at - b.at);
  const opportunities: Opportunity[] = [...s.myOpportunities, ...w.opportunities];
  const stores: Store[] = s.myStore ? [s.myStore, ...w.stores] : w.stores;
  const products: Product[] = [...s.myProducts, ...w.products];
  const posts: Post[] = [...s.myPosts, ...w.posts.filter((p) => !blocked.has(p.authorId))].sort((a, b) => b.at - a.at);
  return { ...w, people, teams, leagues, games, opportunities, stores, products, posts, me };
}

export function useView(): View {
  const s = useApp();
  const hourKey = Math.floor(Date.now() / HOUR);
  return useMemo(
    () => buildView(s),
    // Rebuild when user data changes or the hour turns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.profile, s.attrs, s.xp, s.gameLogs, s.followers, s.myTeams, s.joinedTeams, s.myLeagues, s.myGames, s.results, s.myOpportunities, s.myStore, s.myProducts, s.myPosts, s.blocked, hourKey],
  );
}

export function personById(v: View, id: string): Person | undefined {
  return v.people.find((p) => p.id === id);
}

export function teamById(v: View, id: string): Team | undefined {
  return v.teams.find((t) => t.id === id);
}

export function rating(p: Person): number {
  return overall(p.attrs, p.sport);
}

export interface Standing {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pf: number;
  pa: number;
  points: number;
}

/** League table: 3 points a win, 1 a draw. Sorted by points, then score difference. */
export function standings(league: League, games: Game[]): Standing[] {
  const rows = new Map<string, Standing>();
  for (const id of league.teamIds) rows.set(id, { teamId: id, played: 0, won: 0, drawn: 0, lost: 0, pf: 0, pa: 0, points: 0 });
  for (const g of games) {
    if (g.leagueId !== league.id || g.homeScore === undefined || g.awayScore === undefined) continue;
    const h = rows.get(g.homeId);
    const a = rows.get(g.awayId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.pf += g.homeScore;
    h.pa += g.awayScore;
    a.pf += g.awayScore;
    a.pa += g.homeScore;
    if (g.homeScore > g.awayScore) {
      h.won++;
      a.lost++;
      h.points += 3;
    } else if (g.homeScore < g.awayScore) {
      a.won++;
      h.lost++;
      a.points += 3;
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
    }
  }
  return [...rows.values()].sort((x, y) => y.points - x.points || y.pf - y.pa - (x.pf - x.pa) || y.pf - x.pf);
}

export type GameStatus = 'upcoming' | 'live' | 'final';

export function gameStatus(g: Game, now = Date.now()): GameStatus {
  if (g.homeScore !== undefined && g.awayScore !== undefined && (g.at + gameLength(g.sport) * 60_000 <= now || g.mine)) return 'final';
  if (g.at <= now && now < g.at + gameLength(g.sport) * 60_000) return 'live';
  if (g.at + gameLength(g.sport) * 60_000 <= now) return 'final';
  return 'upcoming';
}

const SLOT = 2 * HOUR;

/** Featured live broadcasts: one game per sport in every two-hour slot, so there is always something on. */
export function featuredLive(v: View, now = Date.now()): Game[] {
  const slot = Math.floor(now / SLOT);
  return SPORTS.map((s, i) => {
    const r = rng(hash(`live|${slot}|${s.id}`));
    const pool = v.teams.filter((t) => t.sport === s.id && !t.mine);
    const a = pool[int(r, 0, pool.length - 1)];
    let b = pool[int(r, 0, pool.length - 1)];
    if (b.id === a.id) b = pool[(pool.indexOf(a) + 1) % pool.length];
    // Stagger start times so games are at different stages.
    const start = slot * SLOT - (i * 13 + 5) * 60_000;
    return {
      id: `live-${slot}-${s.id}`,
      sport: s.id,
      homeId: a.id,
      awayId: b.id,
      at: start,
      venue: `${a.city} Arena`,
      city: a.city,
      price: 0,
      vipPrice: 0,
      streamed: true,
    };
  });
}

export interface LiveEvent {
  minute: number;
  side: 'home' | 'away';
  points: number;
  text: string;
}

/** A believable sequence of scoring events for a broadcast, revealed as time passes. */
export function liveEvents(g: Game, homeName: string, awayName: string): LiveEvent[] {
  const r = rng(hash('ev|' + g.id));
  const [hs, as] = scoreFor(g.sport, r);
  const len = Math.min(gameLength(g.sport), 100);
  const events: LiveEvent[] = [];
  const unit: Record<SportId, number[]> = {
    basketball: [2, 2, 2, 3, 1],
    soccer: [1],
    football: [7, 3, 7],
    tennis: [1],
    volleyball: [1],
    rugby: [5, 7, 3],
  };
  const words: Record<SportId, (pts: number) => string> = {
    basketball: (p) => (p === 3 ? 'drains a three!' : p === 1 ? 'hits the free throw' : 'scores inside'),
    soccer: () => 'GOAL! ⚽',
    football: (p) => (p === 3 ? 'field goal is good' : 'TOUCHDOWN! 🏈'),
    tennis: () => 'wins the set',
    volleyball: () => 'takes the set',
    rugby: (p) => (p === 5 ? 'TRY! 🏉' : p === 7 ? 'try and conversion!' : 'penalty goal'),
  };
  const addSide = (side: 'home' | 'away', total: number) => {
    let left = total;
    while (left > 0) {
      const options = unit[g.sport].filter((u) => u <= left);
      const pts = options.length ? options[int(r, 0, options.length - 1)] : left;
      left -= pts;
      events.push({ minute: int(r, 1, len - 1), side, points: pts, text: `${side === 'home' ? homeName : awayName} ${words[g.sport](pts)}` });
    }
  };
  addSide('home', hs);
  addSide('away', as);
  return events.sort((a, b) => a.minute - b.minute);
}

export function liveMinute(g: Game, now = Date.now()): number {
  return Math.max(0, Math.floor((now - g.at) / 60_000));
}

export function sportColor(id: SportId): string {
  return SPORT_BY_ID[id].color;
}
