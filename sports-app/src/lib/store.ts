import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { drill as getDrill } from '../data/drills';
import { ATTRS, type Attributes, type SportId, SPORT_BY_ID } from '../data/sports';
import { DAY, getWorld, HOUR } from '../data/world';
import { course, PASS_MARK } from '../data/referee';
import { idbStorage } from './persist';
import { buildPlan, dayKey, type Goal, type Plan } from './plan';
import { applyGains, levelFromXp, overall, tierForLevel, tierName, XP, ageFrom } from './progress';
import { hash, int, pick, rng, uid } from './rng';
import type {
  Application,
  Certificate,
  ChatMessage,
  Comment,
  CustomFormat,
  Game,
  GameLog,
  GameRequest,
  Highlight,
  League,
  Notification,
  Opportunity,
  Order,
  Person,
  Post,
  Product,
  Profile,
  Settings,
  SponsorDeal,
  Store,
  Team,
  Ticket,
} from './types';
import { replyFor } from './replies';

export const ME = 'me';
export const TICKET_FEE = 0.05;
export const MERCH_FEE = 0.08;
export const SPONSOR_FEE = 0.1;

type ScheduledKind =
  | 'app-viewed'
  | 'app-decision'
  | 'request-in'
  | 'request-reply'
  | 'chat-reply'
  | 'deal-decision'
  | 'applicant'
  | 'followers'
  | 'store-sale'
  | 'post-likes';

interface Scheduled {
  id: string;
  due: number;
  kind: ScheduledKind;
  ref: string;
}

export interface Workout {
  id: string;
  drillId: string;
  date: string;
  at: number;
  xp: number;
  minutes: number;
}

export interface Celebration {
  kind: 'level' | 'tier' | 'cert';
  title: string;
  body: string;
}

export interface Reward {
  xp: number;
  gains: Partial<Attributes>;
  levelUp?: { from: number; to: number };
}

export interface Data {
  profile: Profile | null;
  attrs: Attributes;
  xp: number;
  plan: Plan | null;
  done: Record<string, number>;
  workouts: Workout[];
  streak: { last: string; count: number };
  following: string[];
  followers: number;
  liked: string[];
  myPosts: Post[];
  comments: Record<string, Comment[]>;
  highlights: Highlight[];
  applications: Application[];
  requests: GameRequest[];
  gameLogs: GameLog[];
  chats: Record<string, ChatMessage[]>;
  chatRead: Record<string, number>;
  notifications: Notification[];
  myTeams: Team[];
  joinedTeams: string[];
  myLeagues: League[];
  myGames: Game[];
  results: Record<string, [number, number]>;
  myOpportunities: Opportunity[];
  applicants: Record<string, string[]>;
  shortlist: string[];
  tickets: Ticket[];
  cart: { productId: string; qty: number; size?: string }[];
  orders: Order[];
  myStore: Store | null;
  myProducts: Product[];
  deals: SponsorDeal[];
  formats: CustomFormat[];
  certificates: Certificate[];
  lessonsDone: Record<string, number[]>;
  refCalls: { total: number; correct: number; seen: string[] };
  coachChat: { role: 'user' | 'assistant'; text: string; at: number }[];
  scheduled: Scheduled[];
  blocked: string[];
  settings: Settings;
}

interface Actions {
  hydrated: boolean;
  celebration: Celebration | null;
  toast: { id: number; text: string } | null;
  showToast: (text: string) => void;
  clearCelebration: () => void;

  completeOnboarding: (profile: Profile, attrs: Attributes) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  setSettings: (patch: Partial<Settings>) => void;
  regeneratePlan: (goal?: Goal, daysPerWeek?: number) => void;
  completeDrill: (drillId: string, date?: string) => Reward;
  addXp: (amount: number, why: string) => void;

  logGame: (log: Omit<GameLog, 'id'>) => Reward;
  addHighlight: (h: Highlight) => void;
  removeHighlight: (id: string) => void;
  createPost: (text: string, media?: Post['media']) => void;
  deletePost: (id: string) => void;
  toggleLike: (postId: string) => void;
  addComment: (postId: string, text: string) => void;
  toggleFollow: (personId: string) => void;
  block: (personId: string) => void;

  apply: (opportunityId: string, note: string) => void;
  withdraw: (applicationId: string) => void;
  respondRequest: (id: string, accept: boolean) => void;
  sendGameRequest: (req: Omit<GameRequest, 'id' | 'direction' | 'status' | 'createdAt'>) => void;
  markRequestLogged: (id: string) => void;

  sendMessage: (personId: string, text: string) => void;
  markChatRead: (personId: string) => void;
  markNotificationsRead: () => void;

  createTeam: (team: Omit<Team, 'id' | 'mine' | 'updates'>) => string;
  updateTeam: (id: string, patch: Partial<Team>) => void;
  deleteTeam: (id: string) => void;
  postTeamUpdate: (teamId: string, text: string) => void;
  createLeague: (league: Omit<League, 'id' | 'mine'>, schedule: { start: number; venueCity: string; price: number }) => string;
  deleteLeague: (id: string) => void;
  createGame: (game: Omit<Game, 'id' | 'mine'>) => string;
  recordResult: (gameId: string, home: number, away: number) => void;
  createOpportunity: (opp: Omit<Opportunity, 'id' | 'mine' | 'coachId'>) => string;
  toggleShortlist: (personId: string) => void;

  buyTickets: (t: Omit<Ticket, 'id' | 'boughtAt' | 'code'>) => string;
  addToCart: (productId: string, qty: number, size?: string) => void;
  setCartQty: (index: number, qty: number) => void;
  checkout: (payment: string, products: Product[]) => string | null;
  openStore: (name: string, colors: [string, string]) => void;
  addProduct: (p: Omit<Product, 'id' | 'storeId'>) => void;
  removeProduct: (id: string) => void;

  applySponsor: (sponsorId: string, value: number) => void;
  createFormat: (f: Omit<CustomFormat, 'id' | 'createdAt'>) => string;
  deleteFormat: (id: string) => void;

  markLesson: (sport: SportId, index: number) => void;
  finishQuiz: (sport: SportId, correct: number, total: number) => boolean;
  refCall: (key: string, correct: boolean) => void;

  addCoachMessage: (role: 'user' | 'assistant', text: string) => void;
  clearCoachChat: () => void;

  tick: (now?: number) => void;
  reset: () => void;
}

export type AppState = Data & Actions;

const DEFAULT_ATTRS: Attributes = { spd: 45, pow: 45, skl: 45, sta: 45, iq: 45, agi: 45 };

export const initialData = (): Data => ({
  profile: null,
  attrs: { ...DEFAULT_ATTRS },
  xp: 0,
  plan: null,
  done: {},
  workouts: [],
  streak: { last: '', count: 0 },
  following: [],
  followers: 0,
  liked: [],
  myPosts: [],
  comments: {},
  highlights: [],
  applications: [],
  requests: [],
  gameLogs: [],
  chats: {},
  chatRead: {},
  notifications: [],
  myTeams: [],
  joinedTeams: [],
  myLeagues: [],
  myGames: [],
  results: {},
  myOpportunities: [],
  applicants: {},
  shortlist: [],
  tickets: [],
  cart: [],
  orders: [],
  myStore: null,
  myProducts: [],
  deals: [],
  formats: [],
  certificates: [],
  lessonsDone: {},
  refCalls: { total: 0, correct: 0, seen: [] },
  coachChat: [],
  scheduled: [],
  blocked: [],
  settings: { lowData: false, units: 'metric', claudeKey: '', haptics: true },
});

function notify(n: Omit<Notification, 'id' | 'at'>, at = Date.now()): Notification {
  return { ...n, id: uid('n'), at };
}

function schedule(kind: ScheduledKind, ref: string, inMs: number, now = Date.now()): Scheduled {
  return { id: uid('s'), kind, ref, due: now + inMs };
}

export function myRating(s: Pick<Data, 'attrs' | 'profile'>): number {
  return s.profile ? overall(s.attrs, s.profile.sport) : 0;
}

export function mePerson(s: Data): Person | null {
  const p = s.profile;
  if (!p) return null;
  const sportLogs = s.gameLogs.filter((g) => g.sport === p.sport);
  const totals: Record<string, number> = {};
  for (const st of SPORT_BY_ID[p.sport].stats) totals[st.key] = 0;
  for (const g of sportLogs) for (const [k, v] of Object.entries(g.stats)) totals[k] = (totals[k] ?? 0) + v;
  return {
    id: ME,
    name: p.name,
    username: p.username,
    country: p.country,
    city: p.city,
    roles: p.roles,
    sport: p.sport,
    position: p.position,
    age: ageFrom(p.birthDate),
    heightCm: p.heightCm,
    weightKg: p.weightKg,
    attrs: s.attrs,
    xp: s.xp,
    verified: sportLogs.some((g) => g.verified),
    followers: s.followers,
    bio: p.bio,
    avatar: p.avatar,
    photo: p.photo,
    totals,
    games: sportLogs.length,
    teamId: s.joinedTeams[0],
  };
}

/** Rewards XP and handles level and tier ups. Returns the patch to apply. */
function withXp(s: Data, amount: number, title: string): { patch: Partial<Data>; celebration: Celebration | null; levelUp?: { from: number; to: number } } {
  const from = levelFromXp(s.xp);
  const xp = s.xp + amount;
  const to = levelFromXp(xp);
  if (to <= from) return { patch: { xp }, celebration: null };
  const fromTier = tierForLevel(from);
  const toTier = tierForLevel(to);
  const tierUp = fromTier !== toTier;
  const celebration: Celebration = tierUp
    ? { kind: 'tier', title: `${tierName(toTier)} card unlocked!`, body: `You reached level ${to}. Your card is now ${tierName(toTier)}.` }
    : { kind: 'level', title: `Level ${to}!`, body: `${title} pushed you to level ${to}. Keep going!` };
  return {
    patch: {
      xp,
      notifications: [
        notify({ title: celebration.title, body: celebration.body, icon: tierUp ? '🏅' : '⬆️', link: '/me' }),
        ...s.notifications,
      ],
    },
    celebration,
    levelUp: { from, to },
  };
}

function bumpStreak(s: Data, today: string): Data['streak'] {
  if (s.streak.last === today) return s.streak;
  const y = new Date(today + 'T12:00:00');
  y.setDate(y.getDate() - 1);
  const yesterday = dayKey(y);
  return { last: today, count: s.streak.last === yesterday ? s.streak.count + 1 : 1 };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initialData(),
      hydrated: false,
      celebration: null,
      toast: null,

      showToast: (text) => set({ toast: { id: Date.now(), text } }),
      clearCelebration: () => set({ celebration: null }),

      completeOnboarding: (profile, attrs) => {
        const now = Date.now();
        const plan = buildPlan({
          userId: profile.id,
          sport: profile.sport,
          goal: profile.goal,
          daysPerWeek: profile.daysPerWeek,
          experience: profile.experience,
          start: dayKey(new Date()),
        });
        set({
          ...initialData(),
          settings: get().settings,
          profile,
          attrs,
          plan,
          notifications: [
            notify({
              title: 'Welcome to Sports App! 🎉',
              body: 'Your player card is ready. Finish today’s workout to earn your first XP.',
              icon: '🃏',
              link: '/train',
            }),
          ],
          // The first coach to notice a new card gets in touch after a little while.
          scheduled: [
            schedule('request-in', 'first', 90_000, now),
            schedule('followers', 'start', 40_000, now),
          ],
        });
      },

      updateProfile: (patch) => {
        const p = get().profile;
        if (!p) return;
        const next = { ...p, ...patch };
        const planInputsChanged =
          patch.sport !== undefined && patch.sport !== p.sport;
        set({ profile: next });
        if (planInputsChanged) get().regeneratePlan();
      },

      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

      regeneratePlan: (goal, daysPerWeek) => {
        const s = get();
        if (!s.profile) return;
        const profile = { ...s.profile, goal: goal ?? s.profile.goal, daysPerWeek: daysPerWeek ?? s.profile.daysPerWeek };
        const plan = buildPlan({
          userId: profile.id,
          sport: profile.sport,
          goal: profile.goal,
          daysPerWeek: profile.daysPerWeek,
          experience: profile.experience,
          start: dayKey(new Date()),
        });
        set({ profile, plan });
      },

      completeDrill: (drillId, date) => {
        const s = get();
        const d = getDrill(drillId);
        if (!d || !s.profile) return { xp: 0, gains: {} };
        const today = dayKey(new Date());
        const day = date ?? today;
        const key = `${day}|${drillId}`;
        const already = Boolean(s.done[key]);
        let xp = XP.drill(d.minutes, d.intensity);
        if (already) xp = Math.round(xp / 2);
        // Bonus for finishing every drill in a plan day.
        const planDay = s.plan?.days.find((x) => x.date === day);
        const done = { ...s.done, [key]: Date.now() };
        let bonus = 0;
        if (!already && planDay && planDay.drills.every((id) => done[`${day}|${id}`])) bonus = XP.planDayBonus;
        const streak = bumpStreak(s, today);
        const streakBonus = streak.count > s.streak.count ? XP.streak(streak.count) : 0;
        const total = xp + bonus + streakBonus;
        const before = s.attrs;
        const attrs = applyGains(s.attrs, d.gains);
        const gains: Partial<Attributes> = {};
        for (const a of ATTRS) {
          const diff = Math.round((attrs[a.key] - before[a.key]) * 100) / 100;
          if (diff > 0) gains[a.key] = diff;
        }
        const { patch, celebration, levelUp } = withXp(s, total, d.name);
        set({
          ...patch,
          attrs,
          done,
          streak,
          workouts: [{ id: uid('w'), drillId, date: day, at: Date.now(), xp: total, minutes: d.minutes }, ...s.workouts].slice(0, 500),
          celebration: celebration ?? s.celebration,
        });
        return { xp: total, gains, levelUp };
      },

      addXp: (amount, why) => {
        const s = get();
        const { patch, celebration } = withXp(s, amount, why);
        set({ ...patch, celebration: celebration ?? s.celebration });
      },

      logGame: (log) => {
        const s = get();
        const entry: GameLog = { ...log, id: uid('gl') };
        const amount = XP.game + (log.verified ? XP.verifiedGame : 0);
        // Playing real games sharpens game sense and stamina.
        const attrs = applyGains(s.attrs, { iq: 0.6, sta: 0.4 });
        const { patch, celebration, levelUp } = withXp(s, amount, 'Your game');
        set({
          ...patch,
          attrs,
          gameLogs: [entry, ...s.gameLogs],
          celebration: celebration ?? s.celebration,
          scheduled: [...s.scheduled, schedule('followers', 'game', 60_000)],
        });
        return { xp: amount, gains: { iq: 0.6, sta: 0.4 }, levelUp };
      },

      addHighlight: (h) => {
        const s = get();
        const { patch, celebration } = withXp(s, XP.highlight, 'Your highlight');
        const post: Post = {
          id: uid('mp'),
          authorId: ME,
          at: Date.now(),
          text: `New highlight: ${h.title}`,
          sport: h.sport,
          media: { kind: 'video', ref: h.videoKey },
          likes: 0,
          comments: [],
        };
        set({
          ...patch,
          highlights: [h, ...s.highlights],
          myPosts: [post, ...s.myPosts],
          celebration: celebration ?? s.celebration,
          scheduled: [...s.scheduled, schedule('followers', 'highlight', 45_000), schedule('post-likes', post.id, 20_000)],
        });
      },

      removeHighlight: (id) => {
        const s = get();
        const h = s.highlights.find((x) => x.id === id);
        set({
          highlights: s.highlights.filter((x) => x.id !== id),
          myPosts: h ? s.myPosts.filter((p) => p.media?.ref !== h.videoKey) : s.myPosts,
        });
      },

      createPost: (text, media) => {
        const s = get();
        if (!s.profile) return;
        const post: Post = { id: uid('mp'), authorId: ME, at: Date.now(), text, sport: s.profile.sport, media, likes: 0, comments: [] };
        const { patch, celebration } = withXp(s, XP.post, 'Your post');
        set({
          ...patch,
          myPosts: [post, ...s.myPosts],
          celebration: celebration ?? s.celebration,
          scheduled: [...s.scheduled, schedule('post-likes', post.id, 15_000)],
        });
      },

      deletePost: (id) => set({ myPosts: get().myPosts.filter((p) => p.id !== id) }),

      toggleLike: (postId) => {
        const liked = get().liked;
        set({ liked: liked.includes(postId) ? liked.filter((x) => x !== postId) : [...liked, postId] });
      },

      addComment: (postId, text) => {
        const s = get();
        const c: Comment = { id: uid('c'), authorId: ME, text, at: Date.now() };
        set({ comments: { ...s.comments, [postId]: [...(s.comments[postId] ?? []), c] } });
      },

      toggleFollow: (personId) => {
        const f = get().following;
        set({ following: f.includes(personId) ? f.filter((x) => x !== personId) : [...f, personId] });
      },

      block: (personId) => {
        const s = get();
        set({
          blocked: [...new Set([...s.blocked, personId])],
          following: s.following.filter((x) => x !== personId),
          shortlist: s.shortlist.filter((x) => x !== personId),
        });
      },

      apply: (opportunityId, note) => {
        const s = get();
        if (s.applications.some((a) => a.opportunityId === opportunityId && a.status !== 'declined')) return;
        const app: Application = {
          id: uid('a'),
          opportunityId,
          at: Date.now(),
          status: 'sent',
          note,
          ratingAtApply: myRating(s),
        };
        const { patch, celebration } = withXp(s, XP.apply, 'Your application');
        set({
          ...patch,
          applications: [app, ...s.applications],
          celebration: celebration ?? s.celebration,
          scheduled: [
            ...s.scheduled,
            schedule('app-viewed', app.id, int(Math.random, 15, 30) * 1000),
            schedule('app-decision', app.id, int(Math.random, 60, 150) * 1000),
          ],
        });
      },

      withdraw: (applicationId) => {
        const s = get();
        set({
          applications: s.applications.filter((a) => a.id !== applicationId),
          scheduled: s.scheduled.filter((x) => x.ref !== applicationId),
        });
      },

      respondRequest: (id, accept) => {
        const s = get();
        const req = s.requests.find((r) => r.id === id);
        if (!req || req.status !== 'pending') return;
        const requests = s.requests.map((r) => (r.id === id ? { ...r, status: accept ? ('accepted' as const) : ('declined' as const) } : r));
        const chats = { ...s.chats };
        const msg: ChatMessage = {
          id: uid('m'),
          from: ME,
          text: accept ? `I'm in for the game on ${new Date(req.at).toLocaleDateString()}. See you there!` : 'Thanks for the invite, but I can’t make this one.',
          at: Date.now(),
        };
        chats[req.personId] = [...(chats[req.personId] ?? []), msg];
        set({ requests, chats, scheduled: [...s.scheduled, schedule('chat-reply', req.personId, 6000)] });
      },

      sendGameRequest: (req) => {
        const s = get();
        const r: GameRequest = { ...req, id: uid('gr'), direction: 'out', status: 'pending', createdAt: Date.now() };
        set({ requests: [r, ...s.requests], scheduled: [...s.scheduled, schedule('request-reply', r.id, int(Math.random, 20, 60) * 1000)] });
      },

      markRequestLogged: (id) => set({ requests: get().requests.map((r) => (r.id === id ? { ...r, logged: true } : r)) }),

      sendMessage: (personId, text) => {
        const s = get();
        const msg: ChatMessage = { id: uid('m'), from: ME, text, at: Date.now() };
        set({
          chats: { ...s.chats, [personId]: [...(s.chats[personId] ?? []), msg] },
          chatRead: { ...s.chatRead, [personId]: Date.now() },
          scheduled: s.scheduled.some((x) => x.kind === 'chat-reply' && x.ref === personId)
            ? s.scheduled
            : [...s.scheduled, schedule('chat-reply', personId, int(Math.random, 4, 10) * 1000)],
        });
      },

      markChatRead: (personId) => set({ chatRead: { ...get().chatRead, [personId]: Date.now() } }),

      markNotificationsRead: () => set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) }),

      createTeam: (team) => {
        const id = uid('mt');
        set({ myTeams: [{ ...team, id, mine: true, updates: [] }, ...get().myTeams] });
        return id;
      },

      updateTeam: (id, patch) => set({ myTeams: get().myTeams.map((t) => (t.id === id ? { ...t, ...patch } : t)) }),

      deleteTeam: (id) => set({ myTeams: get().myTeams.filter((t) => t.id !== id) }),

      postTeamUpdate: (teamId, text) => {
        const s = get();
        const team = s.myTeams.find((t) => t.id === teamId);
        if (!team || !s.profile) return;
        const update = { id: uid('tu'), text, at: Date.now() };
        set({
          myTeams: s.myTeams.map((t) => (t.id === teamId ? { ...t, updates: [update, ...t.updates] } : t)),
          myPosts: [
            { id: uid('mp'), authorId: ME, at: Date.now(), text: `📋 ${team.name}: ${text}`, sport: team.sport, likes: 0, comments: [] },
            ...s.myPosts,
          ],
        });
      },

      createLeague: (league, sched) => {
        const s = get();
        const id = uid('ml');
        const games: Game[] = [];
        const ids = league.teamIds;
        let round = 0;
        for (let a = 0; a < ids.length; a++) {
          for (let b = a + 1; b < ids.length; b++) {
            games.push({
              id: uid('mg'),
              sport: league.sport,
              leagueId: id,
              homeId: round % 2 === 0 ? ids[a] : ids[b],
              awayId: round % 2 === 0 ? ids[b] : ids[a],
              at: sched.start + round * 3 * DAY,
              venue: `${sched.venueCity} Community Ground`,
              city: sched.venueCity,
              price: sched.price,
              vipPrice: Math.max(sched.price * 3, sched.price + 5),
              streamed: true,
              mine: true,
            });
            round++;
          }
        }
        set({
          myLeagues: [{ ...league, id, mine: true }, ...s.myLeagues],
          myGames: [...games, ...s.myGames],
          myTeams: s.myTeams.map((t) => (ids.includes(t.id) ? { ...t, leagueId: id } : t)),
        });
        return id;
      },

      deleteLeague: (id) => {
        const s = get();
        set({
          myLeagues: s.myLeagues.filter((l) => l.id !== id),
          myGames: s.myGames.filter((g) => g.leagueId !== id),
          myTeams: s.myTeams.map((t) => (t.leagueId === id ? { ...t, leagueId: undefined } : t)),
        });
      },

      createGame: (game) => {
        const id = uid('mg');
        set({ myGames: [{ ...game, id, mine: true }, ...get().myGames] });
        return id;
      },

      recordResult: (gameId, home, away) => {
        const s = get();
        if (s.myGames.some((g) => g.id === gameId)) {
          set({ myGames: s.myGames.map((g) => (g.id === gameId ? { ...g, homeScore: home, awayScore: away } : g)) });
        } else {
          set({ results: { ...s.results, [gameId]: [home, away] } });
        }
      },

      createOpportunity: (opp) => {
        const id = uid('mo');
        const s = get();
        set({
          myOpportunities: [{ ...opp, id, mine: true, coachId: ME }, ...s.myOpportunities],
          applicants: { ...s.applicants, [id]: [] },
          scheduled: [
            ...s.scheduled,
            schedule('applicant', id, 25_000),
            schedule('applicant', id, 70_000),
            schedule('applicant', id, 140_000),
          ],
        });
        return id;
      },

      toggleShortlist: (personId) => {
        const l = get().shortlist;
        set({ shortlist: l.includes(personId) ? l.filter((x) => x !== personId) : [...l, personId] });
      },

      buyTickets: (t) => {
        const id = uid('tk');
        const code = 'SA-' + Math.random().toString(36).slice(2, 8).toUpperCase() + '-' + Date.now().toString(36).slice(-4).toUpperCase();
        const s = get();
        set({
          tickets: [{ ...t, id, boughtAt: Date.now(), code }, ...s.tickets],
          notifications: [
            notify({ title: 'Tickets booked 🎟️', body: `${t.qty} × ${t.tier} for ${t.title}`, icon: '🎟️', link: '/tickets?tab=mine' }),
            ...s.notifications,
          ],
        });
        return id;
      },

      addToCart: (productId, qty, size) => {
        const cart = get().cart.slice();
        const i = cart.findIndex((c) => c.productId === productId && c.size === size);
        if (i >= 0) cart[i] = { ...cart[i], qty: cart[i].qty + qty };
        else cart.push({ productId, qty, size });
        set({ cart });
      },

      setCartQty: (index, qty) => {
        const cart = get().cart.slice();
        if (qty <= 0) cart.splice(index, 1);
        else cart[index] = { ...cart[index], qty };
        set({ cart });
      },

      checkout: (payment, products) => {
        const s = get();
        if (!s.cart.length) return null;
        const items = s.cart
          .map((c) => {
            const p = products.find((x) => x.id === c.productId);
            return p ? { productId: p.id, name: p.name, qty: c.qty, price: p.price, size: c.size } : null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        const subtotal = items.reduce((sum, i) => sum + i.qty * i.price, 0);
        const order: Order = {
          id: uid('or'),
          at: Date.now(),
          items,
          total: subtotal,
          fee: Math.round(subtotal * MERCH_FEE * 100) / 100,
          payment,
          status: 'paid',
        };
        set({
          orders: [order, ...s.orders],
          cart: [],
          notifications: [notify({ title: 'Order placed 🛍️', body: `${items.length} item(s), $${subtotal.toFixed(2)}`, icon: '🛍️', link: '/store?tab=orders' }), ...s.notifications],
        });
        return order.id;
      },

      openStore: (name, colors) => {
        const s = get();
        if (!s.profile) return;
        const store: Store = { id: 'st-me', name, kind: 'player', ownerId: ME, sport: s.profile.sport, colors, mine: true };
        set({ myStore: store, scheduled: [...s.scheduled, schedule('store-sale', 'st-me', 120_000)] });
      },

      addProduct: (p) => {
        const s = get();
        if (!s.myStore) return;
        set({ myProducts: [{ ...p, id: uid('pr'), storeId: s.myStore.id }, ...s.myProducts] });
      },

      removeProduct: (id) => set({ myProducts: get().myProducts.filter((p) => p.id !== id) }),

      applySponsor: (sponsorId, value) => {
        const s = get();
        if (s.deals.some((d) => d.sponsorId === sponsorId && d.status !== 'declined')) return;
        const deal: SponsorDeal = { id: uid('d'), sponsorId, status: 'applied', at: Date.now(), value };
        set({ deals: [deal, ...s.deals], scheduled: [...s.scheduled, schedule('deal-decision', deal.id, int(Math.random, 40, 90) * 1000)] });
      },

      createFormat: (f) => {
        const id = uid('cf');
        set({ formats: [{ ...f, id, createdAt: Date.now() }, ...get().formats] });
        return id;
      },

      deleteFormat: (id) => set({ formats: get().formats.filter((f) => f.id !== id) }),

      markLesson: (sport, index) => {
        const s = get();
        const list = s.lessonsDone[sport] ?? [];
        if (list.includes(index)) return;
        set({ lessonsDone: { ...s.lessonsDone, [sport]: [...list, index] } });
      },

      finishQuiz: (sport, correct, total) => {
        const s = get();
        const score = total ? correct / total : 0;
        if (score < PASS_MARK) return false;
        const existing = s.certificates.find((c) => c.sport === sport);
        const cert: Certificate = {
          sport,
          level: 1,
          score: Math.round(score * 100),
          at: Date.now(),
          code: `REF-${sport.slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-6)}`,
        };
        const certificates = existing
          ? s.certificates.map((c) => (c.sport === sport ? { ...c, score: Math.max(c.score, cert.score) } : c))
          : [...s.certificates, cert];
        const { patch } = existing ? { patch: {} as Partial<Data> } : withXp(s, XP.quizPass, 'Your referee certificate');
        const roles = s.profile && !s.profile.roles.includes('referee') ? [...s.profile.roles, 'referee' as const] : s.profile?.roles;
        set({
          ...patch,
          certificates,
          profile: s.profile && roles ? { ...s.profile, roles } : s.profile,
          celebration: existing
            ? s.celebration
            : {
                kind: 'cert',
                title: 'Certified referee! 🟨',
                body: `You passed the ${SPORT_BY_ID[sport].name} Level 1 referee course with ${cert.score}%. Online officiating is now open to you.`,
              },
          notifications: existing
            ? s.notifications
            : [
                notify({ title: 'Referee certificate earned', body: `${SPORT_BY_ID[sport].name} Level 1 · ${course(sport).rulebook}`, icon: '🟨', link: '/referee' }),
                ...((patch.notifications as Notification[] | undefined) ?? s.notifications),
              ],
        });
        return true;
      },

      refCall: (key, correct) => {
        const s = get();
        const refCalls = {
          total: s.refCalls.total + 1,
          correct: s.refCalls.correct + (correct ? 1 : 0),
          seen: s.refCalls.seen.includes(key) ? s.refCalls.seen : [...s.refCalls.seen, key],
        };
        if (correct && !s.refCalls.seen.includes(key)) {
          const { patch, celebration } = withXp(s, XP.refCall, 'Your officiating');
          set({ ...patch, refCalls, celebration: celebration ?? s.celebration });
        } else set({ refCalls });
      },

      addCoachMessage: (role, text) => set({ coachChat: [...get().coachChat, { role, text, at: Date.now() }].slice(-60) }),
      clearCoachChat: () => set({ coachChat: [] }),

      tick: (now = Date.now()) => {
        const s = get();
        if (!s.profile) return;
        const due = s.scheduled.filter((x) => x.due <= now);
        if (!due.length) return;
        let state: Data = { ...s };
        const later: Scheduled[] = s.scheduled.filter((x) => x.due > now);
        for (const item of due) {
          const res = runScheduled(state, item, now);
          state = { ...state, ...res.patch };
          later.push(...res.next);
        }
        set({ ...state, scheduled: later });
      },

      reset: () => set({ ...initialData(), celebration: null }),
    }),
    {
      name: 'sports-app',
      version: 1,
      storage: idbStorage<Data>(),
      partialize: (s) => {
        const out = {} as Record<string, unknown>;
        for (const k of Object.keys(initialData()) as (keyof Data)[]) out[k] = s[k];
        return out as unknown as Data;
      },
      onRehydrateStorage: () => () => {
        useApp.setState({ hydrated: true });
      },
    },
  ),
);

/** Runs one scheduled event from the sample community. Pure: returns the changes. */
export function runScheduled(s: Data, item: Scheduled, now: number): { patch: Partial<Data>; next: Scheduled[] } {
  const profile = s.profile!;
  const world = getWorld(profile.country, now);
  const r = rng(hash(item.id));
  const notes: Notification[] = [];
  const next: Scheduled[] = [];
  let patch: Partial<Data> = {};
  const opps = [...world.opportunities, ...s.myOpportunities];

  switch (item.kind) {
    case 'app-viewed': {
      const app = s.applications.find((a) => a.id === item.ref);
      if (!app || app.status !== 'sent') break;
      const opp = opps.find((o) => o.id === app.opportunityId);
      patch.applications = s.applications.map((a) => (a.id === app.id ? { ...a, status: 'viewed' as const } : a));
      if (opp) notes.push(notify({ title: 'Your card was viewed 👀', body: `${opp.org} opened your application for “${opp.title}”.`, icon: '👀', link: `/opportunity/${opp.id}` }, now));
      break;
    }
    case 'app-decision': {
      const app = s.applications.find((a) => a.id === item.ref);
      if (!app || app.status === 'accepted' || app.status === 'declined') break;
      const opp = opps.find((o) => o.id === app.opportunityId);
      if (!opp) break;
      const age = ageFrom(profile.birthDate);
      const ageOk = age >= opp.ageMin && age <= opp.ageMax;
      const sportOk = opp.sport === profile.sport || profile.sports.includes(opp.sport);
      const posOk = !opp.positions.length || opp.positions.includes(profile.position) || r() < 0.5;
      const ratingOk = app.ratingAtApply >= opp.minRating - 2;
      const accepted = ageOk && sportOk && posOk && ratingOk;
      patch.applications = s.applications.map((a) => (a.id === app.id ? { ...a, status: accepted ? ('accepted' as const) : ('declined' as const) } : a));
      const coachId = opp.coachId;
      const coachMsg: ChatMessage = {
        id: uid('m'),
        from: coachId,
        at: now,
        text: accepted
          ? opp.kind === 'club'
            ? `Welcome to ${opp.org}! We loved your card. Training details are in the team page.`
            : opp.kind === 'game'
              ? `You're in for the game. Be there 45 minutes before kick-off.`
              : `Great card! You're invited to ${opp.title} on ${new Date(opp.at).toLocaleDateString()}. Bring your best.`
          : !ageOk
            ? `Thanks for applying. This one is for ages ${opp.ageMin}–${opp.ageMax}, so we can’t take you this time.`
            : !ratingOk
              ? `Thanks for applying! We’re looking for players rated ${opp.minRating}+. Keep training and apply again soon.`
              : `Thanks for applying. We’ve filled the spots for this one, but keep posting highlights!`,
      };
      if (coachId !== ME) patch.chats = { ...s.chats, [coachId]: [...(s.chats[coachId] ?? []), coachMsg] };
      notes.push(
        notify(
          accepted
            ? { title: opp.kind === 'club' ? `You joined ${opp.org}! 🎉` : 'Application accepted! 🎉', body: opp.title, icon: '✅', link: `/opportunity/${opp.id}` }
            : { title: 'Application update', body: `${opp.org}: not this time. See their message.`, icon: '📩', link: `/chat/${coachId}` },
          now,
        ),
      );
      if (accepted && opp.teamId && (opp.kind === 'club' || opp.kind === 'tryout') && !s.joinedTeams.includes(opp.teamId)) {
        patch.joinedTeams = [opp.teamId, ...s.joinedTeams];
      }
      if (accepted) patch.followers = s.followers + int(r, 5, 25);
      break;
    }
    case 'request-in': {
      const coaches = world.people.filter((p) => p.roles.includes('coach') && p.sport === profile.sport && !s.blocked.includes(p.id));
      if (!coaches.length) break;
      const coach = pick(r, coaches);
      const team = world.teams.find((t) => t.coachId === coach.id && t.sport === profile.sport) ?? world.teams.find((t) => t.sport === profile.sport)!;
      const at = now + int(r, 2, 9) * DAY;
      const atDate = new Date(at);
      atDate.setHours(int(r, 9, 18), 0, 0, 0);
      const req: GameRequest = {
        id: uid('gr'),
        direction: 'in',
        personId: coach.id,
        teamName: team.name,
        sport: profile.sport,
        at: atDate.getTime(),
        venue: `${team.city} ${pick(r, ['Arena', 'Park', 'Sports Centre'])}`,
        city: team.city,
        message: `Hi ${profile.name.split(' ')[0]}, I saw your card. We need a ${profile.position} for our game. Want to play for ${team.name}?`,
        status: 'pending',
        createdAt: now,
      };
      patch.requests = [req, ...s.requests];
      notes.push(notify({ title: 'New game request 📬', body: `${coach.name} (${team.name}) wants you to play.`, icon: '📬', link: '/play?tab=requests' }, now));
      // Another coach gets in touch later.
      next.push({ id: uid('s'), kind: 'request-in', ref: 'repeat', due: now + int(r, 6, 14) * HOUR });
      break;
    }
    case 'request-reply': {
      const req = s.requests.find((x) => x.id === item.ref);
      if (!req || req.status !== 'pending') break;
      const person = world.people.find((p) => p.id === req.personId);
      const yes = r() < 0.75;
      patch.requests = s.requests.map((x) => (x.id === req.id ? { ...x, status: yes ? ('accepted' as const) : ('declined' as const) } : x));
      const msg: ChatMessage = {
        id: uid('m'),
        from: req.personId,
        at: now,
        text: yes ? `Count me in for ${req.teamName}! I'll be at ${req.venue}.` : `Thanks coach, I can't make that date. Keep me in mind for the next one!`,
      };
      patch.chats = { ...s.chats, [req.personId]: [...(s.chats[req.personId] ?? []), msg] };
      notes.push(notify({ title: yes ? 'Game request accepted' : 'Game request declined', body: `${person?.name ?? 'The player'} replied to your request.`, icon: yes ? '🤝' : '📩', link: `/chat/${req.personId}` }, now));
      break;
    }
    case 'chat-reply': {
      const personId = item.ref;
      if (s.blocked.includes(personId)) break;
      const person = world.people.find((p) => p.id === personId);
      if (!person) break;
      const thread = s.chats[personId] ?? [];
      const last = [...thread].reverse().find((m) => m.from === ME);
      if (!last) break;
      const text = replyFor(person, profile, last.text, r);
      const msg: ChatMessage = { id: uid('m'), from: personId, text, at: now };
      patch.chats = { ...s.chats, [personId]: [...thread, msg] };
      notes.push(notify({ title: person.name, body: text, icon: '💬', link: `/chat/${personId}` }, now));
      break;
    }
    case 'deal-decision': {
      const deal = s.deals.find((d) => d.id === item.ref);
      if (!deal || deal.status !== 'applied') break;
      const sponsor = world.sponsors.find((x) => x.id === deal.sponsorId);
      if (!sponsor) break;
      const level = levelFromXp(s.xp);
      const ok = level >= sponsor.minLevel && s.followers >= sponsor.minFollowers && (sponsor.sport === 'all' || sponsor.sport === profile.sport);
      patch.deals = s.deals.map((d) => (d.id === deal.id ? { ...d, status: ok ? ('active' as const) : ('declined' as const) } : d));
      notes.push(
        notify(
          ok
            ? { title: `${sponsor.brand} signed you! 🤝`, body: `$${sponsor.value}/month. Check the deal for what they need from you.`, icon: '💰', link: '/sponsors' }
            : { title: `${sponsor.brand} replied`, body: `They need level ${sponsor.minLevel} and ${sponsor.minFollowers} followers. Keep growing!`, icon: '📩', link: '/sponsors' },
          now,
        ),
      );
      break;
    }
    case 'applicant': {
      const opp = s.myOpportunities.find((o) => o.id === item.ref);
      if (!opp) break;
      const current = s.applicants[opp.id] ?? [];
      const pool = world.people.filter(
        (p) => p.sport === opp.sport && p.roles.includes('athlete') && !current.includes(p.id) && overall(p.attrs, p.sport) >= opp.minRating - 3,
      );
      if (!pool.length) break;
      const who = pick(r, pool);
      patch.applicants = { ...s.applicants, [opp.id]: [...current, who.id] };
      notes.push(notify({ title: 'New applicant 🃏', body: `${who.name} applied to “${opp.title}”.`, icon: '🃏', link: `/opportunity/${opp.id}` }, now));
      break;
    }
    case 'followers': {
      const level = levelFromXp(s.xp);
      const gain = int(r, 2, 6) + level * int(r, 1, 3) + s.highlights.length * 2;
      patch.followers = s.followers + gain;
      notes.push(notify({ title: `+${gain} new followers`, body: 'People are noticing your card. Keep posting!', icon: '📣', link: '/me' }, now));
      break;
    }
    case 'store-sale': {
      if (!s.myStore) break;
      if (s.myProducts.length && s.followers > 0) {
        const p = pick(r, s.myProducts.filter((x) => x.stock > 0));
        if (p) {
          const buyer = pick(r, world.people.filter((x) => x.roles.includes('athlete')));
          const sale: Order = {
            id: uid('or'),
            at: now,
            items: [{ productId: p.id, name: p.name, qty: 1, price: p.price, size: p.sizes?.[int(r, 0, p.sizes.length - 1)] }],
            total: p.price,
            fee: Math.round(p.price * MERCH_FEE * 100) / 100,
            payment: 'Card',
            status: 'paid',
            sale: true,
            buyer: buyer.name,
          };
          patch.orders = [sale, ...s.orders];
          patch.myProducts = s.myProducts.map((x) => (x.id === p.id ? { ...x, stock: x.stock - 1 } : x));
          notes.push(notify({ title: 'You made a sale! 💸', body: `${buyer.name} bought ${p.name}.`, icon: '💸', link: '/my-store' }, now));
        }
      }
      next.push({ id: uid('s'), kind: 'store-sale', ref: 'st-me', due: now + int(r, 20, 60) * 60_000 });
      break;
    }
    case 'post-likes': {
      const post = s.myPosts.find((p) => p.id === item.ref);
      if (!post) break;
      const gain = int(r, 3, 12) + Math.floor(s.followers / 20);
      const commenters = world.people.filter((p) => p.sport === post.sport && p.roles.includes('athlete'));
      const commenter = pick(r, commenters);
      const c: Comment = {
        id: uid('c'),
        authorId: commenter.id,
        text: pick(r, ['🔥🔥🔥', 'Let’s go!', 'Big moves 💪', 'Keep grinding!', 'That’s clean 👏', 'See you at tryouts!']),
        at: now,
      };
      patch.myPosts = s.myPosts.map((p) => (p.id === post.id ? { ...p, likes: p.likes + gain } : p));
      patch.comments = { ...s.comments, [post.id]: [...(s.comments[post.id] ?? []), c] };
      if (post.likes + gain < 40) next.push({ id: uid('s'), kind: 'post-likes', ref: post.id, due: now + int(r, 1, 5) * 60_000 });
      break;
    }
  }

  if (notes.length) patch = { ...patch, notifications: [...notes, ...(patch.notifications ?? s.notifications)].slice(0, 150) };
  return { patch, next };
}

export function selectUnread(s: Data): number {
  return s.notifications.filter((n) => !n.read).length;
}

export function unreadChats(s: Data): number {
  let n = 0;
  for (const [id, msgs] of Object.entries(s.chats)) {
    const read = s.chatRead[id] ?? 0;
    if (msgs.some((m) => m.from !== ME && m.at > read)) n++;
  }
  return n;
}
