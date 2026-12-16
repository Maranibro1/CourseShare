/**
 * Joins every account saved on this phone into one picture for the screens. There is no sample data:
 * every person, team, league, game, opportunity, store and post here was made by a real account.
 */
import { useMemo } from 'react';
import { gameLength, HOUR } from '../data/time';
import { type SportId, SPORT_BY_ID } from '../data/sports';
import { ME, personOf, useApp, type Data } from './store';
import { overall } from './progress';
import type { Application, Comment, Game, League, Opportunity, Person, Post, Product, Store, Team } from './types';

export interface ViewApplication extends Application {
  personId: string;
}

export interface View {
  me: Person | null;
  people: Person[];
  teams: Team[];
  leagues: League[];
  games: Game[];
  opportunities: Opportunity[];
  stores: Store[];
  products: Product[];
  posts: Post[];
  applications: ViewApplication[];
}

/** Every account on the phone with its id in the signed-in account's frame. */
function accounts(s: Data, directory: Record<string, Data>): { id: string; realId: string; d: Data }[] {
  const list: { id: string; realId: string; d: Data }[] = [];
  if (s.profile) list.push({ id: ME, realId: s.profile.id, d: s });
  for (const [id, d] of Object.entries(directory)) if (d.profile && id !== s.profile?.id) list.push({ id, realId: id, d });
  return list;
}

export function buildView(s: Data, directory: Record<string, Data>): View {
  const activeId = s.profile?.id ?? '';
  const all = accounts(s, directory);
  const blocked = new Set(s.blocked);
  /** Maps an id stored in `ownerId`'s data to the signed-in account's frame. */
  const mapper = (ownerId: string) => (id: string) => (id === ME ? ownerId : id === activeId ? ME : id);

  const people: Person[] = [];
  const teams: Team[] = [];
  const leagues: League[] = [];
  const games: Game[] = [];
  const opportunities: Opportunity[] = [];
  const stores: Store[] = [];
  const products: Product[] = [];
  const posts: Post[] = [];
  const applications: ViewApplication[] = [];
  const comments = new Map<string, Comment[]>();
  const likes = new Map<string, number>();

  for (const { id, d } of all) {
    const map = mapper(id);
    const mine = id === ME;
    const person = personOf(d, id);
    if (person && (mine || !blocked.has(id))) people.push(person);
    for (const t of d.myTeams) teams.push({ ...t, mine, roster: t.roster.map(map), lineup: t.lineup.map((x) => (x ? map(x) : null)), coachId: t.coachId ? map(t.coachId) : undefined });
    for (const l of d.myLeagues) leagues.push({ ...l, mine });
    for (const g of d.myGames) games.push({ ...g, mine });
    for (const o of d.myOpportunities) opportunities.push({ ...o, mine, coachId: map(o.coachId) });
    if (d.myStore) stores.push({ ...d.myStore, mine, ownerId: id });
    for (const p of d.myProducts) products.push(p);
    if (mine || !blocked.has(id)) for (const p of d.myPosts) posts.push({ ...p, authorId: map(p.authorId) });
    for (const a of d.applications) applications.push({ ...a, personId: id });
    for (const [postId, list] of Object.entries(d.comments)) {
      const mapped = list.filter(() => mine || !blocked.has(id)).map((c) => ({ ...c, authorId: map(c.authorId) }));
      comments.set(postId, [...(comments.get(postId) ?? []), ...mapped]);
    }
    for (const postId of d.liked) likes.set(postId, (likes.get(postId) ?? 0) + 1);
  }

  // Followers: how many other accounts follow each person.
  for (const p of people) {
    const realId = p.id === ME ? activeId : p.id;
    // Follow lists always hold real profile ids (no account follows itself).
    p.followers = all.filter((a) => a.realId !== realId && a.d.following.includes(realId)).length;
    // A team the person is on, from any account's roster.
    p.teamId = teams.find((t) => t.roster.includes(p.id))?.id ?? p.teamId;
  }

  const fullPosts = posts
    .map((p) => ({ ...p, likes: likes.get(p.id) ?? 0, comments: [...p.comments, ...(comments.get(p.id) ?? [])].sort((a, b) => a.at - b.at) }))
    .sort((a, b) => b.at - a.at);

  return {
    me: people.find((p) => p.id === ME) ?? null,
    people,
    teams,
    leagues,
    games: games.sort((a, b) => a.at - b.at),
    opportunities: opportunities.sort((a, b) => a.at - b.at),
    stores,
    products,
    posts: fullPosts,
    applications,
  };
}

export function useView(): View {
  const s = useApp();
  const hourKey = Math.floor(Date.now() / HOUR);
  return useMemo(
    () => buildView(s, s.directory),
    // Rebuild when any account's shared data changes or the hour turns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.profile, s.attrs, s.xp, s.gameLogs, s.assessments, s.following, s.liked, s.comments, s.applications, s.myTeams, s.joinedTeams, s.myLeagues, s.myGames, s.myOpportunities, s.myStore, s.myProducts, s.myPosts, s.blocked, s.directory, hourKey],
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
  const end = g.at + gameLength(g.sport) * 60_000;
  if (g.homeScore !== undefined && g.awayScore !== undefined) return 'final';
  if (g.at <= now && now < end) return 'live';
  if (end <= now) return 'final';
  return 'upcoming';
}

export function liveMinute(g: Game, now = Date.now()): number {
  return Math.max(0, Math.floor((now - g.at) / 60_000));
}

export function sportColor(id: SportId): string {
  return SPORT_BY_ID[id].color;
}
