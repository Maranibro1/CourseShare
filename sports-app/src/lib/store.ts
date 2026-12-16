import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { drill as getDrill } from '../data/drills';
import { type Attributes, type SportId, SPORT_BY_ID } from '../data/sports';
import { DAY } from '../data/time';
import { course, PASS_MARK } from '../data/referee';
import { deleteMedia, idbStorage, loadAccounts, removeAccount, saveAccount } from './persist';
import { buildPlan, dayKey, type Goal, type Plan } from './plan';
import { levelFromXp, overall, startingAttributes, XP, ageFrom } from './progress';
import { REF_COOLDOWN, SELF_COOLDOWN, capChange, changeSummary, type Assessment } from './assess';
import { uid } from './rng';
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
  Role,
  Settings,
  Store,
  Team,
  Ticket,
} from './types';

/** In an account's own data, ME is that account. Other accounts are stored by their profile id. */
export const ME = 'me';
export const TICKET_FEE = 0.05;
export const MERCH_FEE = 0.08;

export interface Workout {
  id: string;
  drillId: string;
  date: string;
  at: number;
  xp: number;
  minutes: number;
}

export interface Celebration {
  kind: 'level' | 'tier' | 'cert' | 'rating';
  title: string;
  body: string;
  /** Where "See certificate" goes. */
  link?: string;
}

export interface Reward {
  xp: number;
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
  liked: string[];
  myPosts: Post[];
  /** Comments this account wrote, by post id. */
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
  myOpportunities: Opportunity[];
  shortlist: string[];
  tickets: Ticket[];
  cart: { productId: string; qty: number; size?: string }[];
  orders: Order[];
  myStore: Store | null;
  myProducts: Product[];
  formats: CustomFormat[];
  certificates: Certificate[];
  lessonsDone: Record<string, number[]>;
  refCalls: { total: number; correct: number; seen: string[] };
  coachChat: { role: 'user' | 'assistant'; text: string; at: number }[];
  assessments: Assessment[];
  /** Ratings this referee gave, for the cooldown. */
  ratingsGiven: { personId: string; at: number }[];
  blocked: string[];
  settings: Settings;
}

export const DATA_KEYS = (): (keyof Data)[] => Object.keys(initialData()) as (keyof Data)[];

interface Actions {
  hydrated: boolean;
  /** Every other account saved on this phone, by profile id. */
  directory: Record<string, Data>;
  accountsLoaded: boolean;
  celebration: Celebration | null;
  toast: { id: number; text: string } | null;
  showToast: (text: string) => void;
  clearCelebration: () => void;

  completeOnboarding: (profile: Profile) => void;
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
  unblock: (personId: string) => void;

  apply: (opportunityId: string, note: string) => void;
  withdraw: (applicationId: string) => void;
  decideApplication: (athleteId: string, opportunityId: string, accept: boolean) => void;
  respondRequest: (id: string, accept: boolean) => void;
  sendGameRequest: (req: Omit<GameRequest, 'id' | 'direction' | 'status' | 'createdAt'>) => void;
  markRequestLogged: (id: string) => void;

  sendMessage: (personId: string, text: string) => void;
  markChatRead: (personId: string) => void;
  markNotificationsRead: () => void;

  createTeam: (team: Omit<Team, 'id' | 'mine' | 'updates'>) => string;
  updateTeam: (id: string, patch: Partial<Team>) => void;
  deleteTeam: (id: string) => void;
  leaveTeam: (id: string) => void;
  postTeamUpdate: (teamId: string, text: string) => void;
  createLeague: (league: Omit<League, 'id' | 'mine'>, schedule: { start: number; venueCity: string; price: number }) => string;
  deleteLeague: (id: string) => void;
  createGame: (game: Omit<Game, 'id' | 'mine'>) => string;
  recordResult: (gameId: string, home: number, away: number) => void;
  createOpportunity: (opp: Omit<Opportunity, 'id' | 'mine' | 'coachId'>) => string;
  deleteOpportunity: (id: string) => void;
  toggleShortlist: (personId: string) => void;

  buyTickets: (t: Omit<Ticket, 'id' | 'boughtAt' | 'code'>) => string;
  addToCart: (productId: string, qty: number, size?: string) => void;
  setCartQty: (index: number, qty: number) => void;
  checkout: (payment: string, products: Product[]) => string | null;
  openStore: (name: string, colors: [string, string]) => void;
  addProduct: (p: Omit<Product, 'id' | 'storeId'>) => void;
  removeProduct: (id: string) => void;

  createFormat: (f: Omit<CustomFormat, 'id' | 'createdAt'>) => string;
  deleteFormat: (id: string) => void;

  markLesson: (sport: SportId, index: number) => void;
  finishQuiz: (sport: SportId, correct: number, total: number) => boolean;
  refCall: (key: string, correct: boolean) => void;

  /** Saves a self-assessment (built-in evaluator or Claude). Null while the cooldown runs. */
  saveAssessment: (a: { source: 'ai' | 'claude'; proposed: Partial<Record<keyof Attributes, unknown>>; note: string }) => Assessment | null;
  /** A certified referee rates another account's athlete. Returns an error message or null. */
  rateAthlete: (athleteId: string, proposed: Attributes, note: string) => string | null;

  addCoachMessage: (role: 'user' | 'assistant', text: string) => void;
  clearCoachChat: () => void;

  loadDirectory: () => Promise<void>;
  logout: () => void;
  switchAccount: (id: string) => void;
  deleteAccount: (id: string) => Promise<void>;
  reset: () => void;
}

export type AppState = Data & Actions;

export const initialData = (): Data => ({
  profile: null,
  attrs: startingAttributes(),
  xp: 0,
  plan: null,
  done: {},
  workouts: [],
  streak: { last: '', count: 0 },
  following: [],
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
  myOpportunities: [],
  shortlist: [],
  tickets: [],
  cart: [],
  orders: [],
  myStore: null,
  myProducts: [],
  formats: [],
  certificates: [],
  lessonsDone: {},
  refCalls: { total: 0, correct: 0, seen: [] },
  coachChat: [],
  assessments: [],
  ratingsGiven: [],
  blocked: [],
  settings: { lowData: false, units: 'metric', claudeKey: '', haptics: true },
});

/** Only the saved fields of the state. */
export function dataOf(s: Data): Data {
  const out = {} as Record<string, unknown>;
  for (const k of DATA_KEYS()) out[k] = s[k];
  return out as unknown as Data;
}

/** Fills in fields added after an account was saved. */
export function normalizeData(d: Partial<Data>): Data {
  const base = initialData();
  return { ...base, ...d, settings: { ...base.settings, ...(d.settings ?? {}) } } as Data;
}

function notify(n: Omit<Notification, 'id' | 'at'>, at = Date.now()): Notification {
  return { ...n, id: uid('n'), at };
}

function addNote(list: Notification[], n: Omit<Notification, 'id' | 'at'>): Notification[] {
  return [notify(n), ...list].slice(0, 150);
}

/** The one role this account has. */
export function roleOf(p: Pick<Profile, 'roles'> | null | undefined): Role {
  return p?.roles[0] ?? 'fan';
}

export function myRating(s: Pick<Data, 'attrs' | 'profile'>): number {
  return s.profile ? overall(s.attrs, s.profile.sport) : 0;
}

/** Season totals for the account's sport. */
export function seasonTotals(sport: SportId, logs: GameLog[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const st of SPORT_BY_ID[sport].stats) totals[st.key] = 0;
  for (const g of logs) if (g.sport === sport) for (const [k, v] of Object.entries(g.stats)) totals[k] = (totals[k] ?? 0) + v;
  return totals;
}

/** The account as a person, with `id` as given (ME for the signed-in account). */
export function personOf(s: Data, id = ME): Person | null {
  const p = s.profile;
  if (!p) return null;
  const sportLogs = s.gameLogs.filter((g) => g.sport === p.sport);
  return {
    id,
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
    verified: s.assessments.some((a) => a.source === 'referee'),
    followers: 0,
    bio: p.bio,
    avatar: p.avatar,
    photo: p.photo,
    totals: seasonTotals(p.sport, sportLogs),
    games: sportLogs.length,
    teamId: s.joinedTeams[0],
  };
}

export const mePerson = (s: Data): Person | null => personOf(s, ME);

/** Rewards XP and handles level and tier ups. Returns the patch to apply. */
function withXp(s: Data, amount: number, title: string): { patch: Partial<Data>; celebration: Celebration | null; levelUp?: { from: number; to: number } } {
  const from = levelFromXp(s.xp);
  const xp = s.xp + amount;
  const to = levelFromXp(xp);
  if (to <= from) return { patch: { xp }, celebration: null };
  const celebration: Celebration = { kind: 'level', title: `Level ${to}!`, body: `${title} pushed you to level ${to}. Keep going!` };
  return {
    patch: { xp, notifications: addNote(s.notifications, { title: celebration.title, body: celebration.body, icon: '⬆️', link: '/me' }) },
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

function planFor(profile: Profile): Plan | null {
  if (roleOf(profile) !== 'athlete') return null;
  return buildPlan({
    userId: profile.id,
    sport: profile.sport,
    goal: profile.goal,
    daysPerWeek: profile.daysPerWeek,
    experience: profile.experience,
    start: dayKey(new Date()),
  });
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      /** The signed-in account's profile id. */
      const myId = () => get().profile?.id ?? '';

      /** Writes a change into another account saved on this phone. */
      const deliver = (targetId: string, mutate: (d: Data) => Partial<Data> | null) => {
        const dir = get().directory;
        const d = dir[targetId];
        if (!d || targetId === myId()) return;
        const patch = mutate(d);
        if (!patch) return;
        const next = { ...d, ...patch };
        set({ directory: { ...dir, [targetId]: next } });
        void saveAccount(targetId, next);
      };

      const blockedBy = (targetId: string) => get().directory[targetId]?.blocked.includes(myId()) ?? false;

      const myName = () => get().profile?.name ?? 'Someone';

      const chatTo = (personId: string, text: string) => {
        const s = get();
        const msg: ChatMessage = { id: uid('m'), from: ME, text, at: Date.now() };
        set({ chats: { ...s.chats, [personId]: [...(s.chats[personId] ?? []), msg] }, chatRead: { ...s.chatRead, [personId]: Date.now() } });
        if (blockedBy(personId)) return;
        const me = myId();
        deliver(personId, (d) => ({
          chats: { ...d.chats, [me]: [...(d.chats[me] ?? []), { ...msg, id: uid('m'), from: me }] },
          notifications: addNote(d.notifications, { title: myName(), body: text.slice(0, 120), icon: '💬', link: `/chat/${me}` }),
        }));
      };

      /** Which account owns something, found by a predicate over its data. */
      const ownerOf = (pred: (d: Data) => boolean): string | null => {
        const s = get();
        if (pred(s)) return ME;
        for (const [id, d] of Object.entries(s.directory)) if (pred(d)) return id;
        return null;
      };

      return {
        ...initialData(),
        hydrated: false,
        directory: {},
        accountsLoaded: false,
        celebration: null,
        toast: null,

        showToast: (text) => set({ toast: { id: Date.now(), text } }),
        clearCelebration: () => set({ celebration: null }),

        completeOnboarding: (profile) => {
          const clean: Profile = { ...profile, roles: [roleOf(profile)], sports: [profile.sport] };
          set({
            ...initialData(),
            settings: { ...get().settings, claudeKey: '' },
            profile: clean,
            attrs: startingAttributes(),
            plan: planFor(clean),
            notifications: [
              notify({
                title: 'Welcome to Sports App! 🎉',
                body:
                  roleOf(clean) === 'athlete'
                    ? 'Your card starts at 40. Get assessed by the AI or a certified referee to raise it.'
                    : 'Your account is ready. Everything you see is created by real people on this phone.',
                icon: '🃏',
                link: roleOf(clean) === 'athlete' ? '/assess' : '/',
              }),
            ],
          });
        },

        updateProfile: (patch) => {
          const p = get().profile;
          if (!p) return;
          // Role and sport are fixed for an account. Make another account for another role or sport.
          const rest = { ...patch };
          delete rest.roles;
          delete rest.sport;
          delete rest.sports;
          delete rest.id;
          set({ profile: { ...p, ...rest } });
        },

        setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

        regeneratePlan: (goal, daysPerWeek) => {
          const s = get();
          if (!s.profile) return;
          const profile = { ...s.profile, goal: goal ?? s.profile.goal, daysPerWeek: daysPerWeek ?? s.profile.daysPerWeek };
          set({ profile, plan: planFor(profile) });
        },

        completeDrill: (drillId, date) => {
          const s = get();
          const d = getDrill(drillId);
          if (!d || !s.profile) return { xp: 0 };
          const today = dayKey(new Date());
          const day = date ?? today;
          const key = `${day}|${drillId}`;
          const already = Boolean(s.done[key]);
          let xp = XP.drill(d.minutes, d.intensity);
          if (already) xp = Math.round(xp / 2);
          const planDay = s.plan?.days.find((x) => x.date === day);
          const done = { ...s.done, [key]: Date.now() };
          let bonus = 0;
          if (!already && planDay && planDay.drills.every((id) => done[`${day}|${id}`])) bonus = XP.planDayBonus;
          const streak = bumpStreak(s, today);
          const streakBonus = streak.count > s.streak.count ? XP.streak(streak.count) : 0;
          const total = xp + bonus + streakBonus;
          const { patch, celebration, levelUp } = withXp(s, total, d.name);
          set({
            ...patch,
            done,
            streak,
            workouts: [{ id: uid('w'), drillId, date: day, at: Date.now(), xp: total, minutes: d.minutes }, ...s.workouts].slice(0, 500),
            celebration: celebration ?? s.celebration,
          });
          return { xp: total, levelUp };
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
          const { patch, celebration, levelUp } = withXp(s, amount, 'Your game');
          set({ ...patch, gameLogs: [entry, ...s.gameLogs], celebration: celebration ?? s.celebration });
          return { xp: amount, levelUp };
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
          set({ ...patch, highlights: [h, ...s.highlights], myPosts: [post, ...s.myPosts], celebration: celebration ?? s.celebration });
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
          set({ ...patch, myPosts: [post, ...s.myPosts], celebration: celebration ?? s.celebration });
        },

        deletePost: (id) => set({ myPosts: get().myPosts.filter((p) => p.id !== id) }),

        toggleLike: (postId) => {
          const liked = get().liked;
          const adding = !liked.includes(postId);
          set({ liked: adding ? [...liked, postId] : liked.filter((x) => x !== postId) });
          if (!adding) return;
          const owner = ownerOf((d) => d.myPosts.some((p) => p.id === postId));
          if (owner && owner !== ME && !blockedBy(owner)) {
            deliver(owner, (d) => ({ notifications: addNote(d.notifications, { title: `${myName()} liked your post`, body: '❤️', icon: '❤️', link: `/post/${postId}` }) }));
          }
        },

        addComment: (postId, text) => {
          const s = get();
          const c: Comment = { id: uid('c'), authorId: ME, text, at: Date.now() };
          set({ comments: { ...s.comments, [postId]: [...(s.comments[postId] ?? []), c] } });
          const owner = ownerOf((d) => d.myPosts.some((p) => p.id === postId));
          if (owner && owner !== ME && !blockedBy(owner)) {
            deliver(owner, (d) => ({ notifications: addNote(d.notifications, { title: `${myName()} commented`, body: text.slice(0, 120), icon: '💬', link: `/post/${postId}` }) }));
          }
        },

        toggleFollow: (personId) => {
          const f = get().following;
          const adding = !f.includes(personId);
          set({ following: adding ? [...f, personId] : f.filter((x) => x !== personId) });
          if (adding && !blockedBy(personId)) {
            const me = myId();
            deliver(personId, (d) => ({ notifications: addNote(d.notifications, { title: `${myName()} followed you`, body: 'Tap to see their profile.', icon: '📣', link: `/player/${me}` }) }));
          }
        },

        block: (personId) => {
          const s = get();
          set({
            blocked: [...new Set([...s.blocked, personId])],
            following: s.following.filter((x) => x !== personId),
            shortlist: s.shortlist.filter((x) => x !== personId),
          });
        },

        unblock: (personId) => set({ blocked: get().blocked.filter((x) => x !== personId) }),

        apply: (opportunityId, note) => {
          const s = get();
          if (s.applications.some((a) => a.opportunityId === opportunityId && a.status !== 'declined')) return;
          const owner = ownerOf((d) => d.myOpportunities.some((o) => o.id === opportunityId));
          if (!owner || owner === ME) return;
          const opp = s.directory[owner]?.myOpportunities.find((o) => o.id === opportunityId);
          const app: Application = { id: uid('a'), opportunityId, at: Date.now(), status: 'sent', note, ratingAtApply: myRating(s) };
          const { patch, celebration } = withXp(s, XP.apply, 'Your application');
          set({ ...patch, applications: [app, ...s.applications], celebration: celebration ?? s.celebration });
          if (!blockedBy(owner)) {
            deliver(owner, (d) => ({
              notifications: addNote(d.notifications, { title: 'New applicant 🃏', body: `${myName()} applied to “${opp?.title ?? 'your opportunity'}”.`, icon: '🃏', link: `/opportunity/${opportunityId}` }),
            }));
          }
        },

        withdraw: (applicationId) => set({ applications: get().applications.filter((a) => a.id !== applicationId) }),

        decideApplication: (athleteId, opportunityId, accept) => {
          const s = get();
          const opp = s.myOpportunities.find((o) => o.id === opportunityId);
          if (!opp) return;
          const status = accept ? ('accepted' as const) : ('declined' as const);
          const joinsTeam = accept && Boolean(opp.teamId) && (opp.kind === 'club' || opp.kind === 'tryout');
          deliver(athleteId, (d) => {
            const app = d.applications.find((a) => a.opportunityId === opportunityId && a.status !== 'declined');
            if (!app) return null;
            return {
              applications: d.applications.map((a) => (a.id === app.id ? { ...a, status } : a)),
              joinedTeams: joinsTeam && opp.teamId && !d.joinedTeams.includes(opp.teamId) ? [opp.teamId, ...d.joinedTeams] : d.joinedTeams,
              notifications: addNote(d.notifications, {
                title: accept ? (opp.kind === 'club' ? `You joined ${opp.org}! 🎉` : 'Application accepted! 🎉') : 'Application update',
                body: accept ? opp.title : `${opp.org}: not this time.`,
                icon: accept ? '✅' : '📩',
                link: `/opportunity/${opportunityId}`,
              }),
            };
          });
          if (joinsTeam) {
            set({
              myTeams: get().myTeams.map((t) => (t.id === opp.teamId && !t.roster.includes(athleteId) ? { ...t, roster: [...t.roster, athleteId] } : t)),
            });
          }
          chatTo(
            athleteId,
            accept
              ? `You're accepted for “${opp.title}” (${opp.org}) on ${new Date(opp.at).toLocaleDateString()}. Welcome!`
              : `Thanks for applying to “${opp.title}”. We can't take you this time. Keep improving and apply again.`,
          );
        },

        respondRequest: (id, accept) => {
          const s = get();
          const req = s.requests.find((r) => r.id === id);
          if (!req || req.status !== 'pending' || req.direction !== 'in') return;
          const status = accept ? ('accepted' as const) : ('declined' as const);
          set({ requests: s.requests.map((r) => (r.id === id ? { ...r, status } : r)) });
          deliver(req.personId, (d) => ({
            requests: d.requests.map((r) => (r.id === id ? { ...r, status } : r)),
            notifications: addNote(d.notifications, {
              title: accept ? 'Game request accepted 🤝' : 'Game request declined',
              body: `${myName()} replied about ${req.teamName}.`,
              icon: accept ? '🤝' : '📩',
              link: '/play?tab=requests',
            }),
          }));
          chatTo(req.personId, accept ? `I'm in for the game on ${new Date(req.at).toLocaleDateString()}. See you there!` : 'Thanks for the invite, but I can’t make this one.');
        },

        sendGameRequest: (req) => {
          const s = get();
          const r: GameRequest = { ...req, id: uid('gr'), direction: 'out', status: 'pending', createdAt: Date.now() };
          set({ requests: [r, ...s.requests] });
          if (blockedBy(req.personId)) return;
          const me = myId();
          deliver(req.personId, (d) => ({
            requests: [{ ...r, direction: 'in', personId: me }, ...d.requests],
            notifications: addNote(d.notifications, { title: 'New game request 📬', body: `${myName()} (${req.teamName}) wants you to play.`, icon: '📬', link: '/play?tab=requests' }),
          }));
        },

        markRequestLogged: (id) => set({ requests: get().requests.map((r) => (r.id === id ? { ...r, logged: true } : r)) }),

        sendMessage: (personId, text) => chatTo(personId, text),

        markChatRead: (personId) => set({ chatRead: { ...get().chatRead, [personId]: Date.now() } }),

        markNotificationsRead: () => set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) }),

        createTeam: (team) => {
          const id = uid('mt');
          set({ myTeams: [{ ...team, id, mine: true, updates: [] }, ...get().myTeams] });
          return id;
        },

        updateTeam: (id, patch) => set({ myTeams: get().myTeams.map((t) => (t.id === id ? { ...t, ...patch } : t)) }),

        deleteTeam: (id) => set({ myTeams: get().myTeams.filter((t) => t.id !== id) }),

        leaveTeam: (id) => {
          const s = get();
          set({ joinedTeams: s.joinedTeams.filter((x) => x !== id) });
          const me = myId();
          const owner = ownerOf((d) => d.myTeams.some((t) => t.id === id));
          if (!owner || owner === ME) return;
          deliver(owner, (d) => ({
            myTeams: d.myTeams.map((t) => (t.id === id ? { ...t, roster: t.roster.filter((x) => x !== me), lineup: t.lineup.map((x) => (x === me ? null : x)) } : t)),
            notifications: addNote(d.notifications, { title: 'A player left your team', body: `${myName()} left.`, icon: '👋', link: `/team/${id}` }),
          }));
        },

        postTeamUpdate: (teamId, text) => {
          const s = get();
          const team = s.myTeams.find((t) => t.id === teamId);
          if (!team || !s.profile) return;
          const update = { id: uid('tu'), text, at: Date.now() };
          set({
            myTeams: s.myTeams.map((t) => (t.id === teamId ? { ...t, updates: [update, ...t.updates] } : t)),
            myPosts: [{ id: uid('mp'), authorId: ME, at: Date.now(), text: `📋 ${team.name}: ${text}`, sport: team.sport, likes: 0, comments: [] }, ...s.myPosts],
          });
          for (const pid of team.roster) {
            if (pid === ME) continue;
            deliver(pid, (d) => ({ notifications: addNote(d.notifications, { title: team.name, body: text.slice(0, 120), icon: '📋', link: `/team/${teamId}` }) }));
          }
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
          if (!s.myGames.some((g) => g.id === gameId)) return;
          set({ myGames: s.myGames.map((g) => (g.id === gameId ? { ...g, homeScore: home, awayScore: away } : g)) });
        },

        createOpportunity: (opp) => {
          const id = uid('mo');
          set({ myOpportunities: [{ ...opp, id, mine: true, coachId: ME }, ...get().myOpportunities] });
          return id;
        },

        deleteOpportunity: (id) => set({ myOpportunities: get().myOpportunities.filter((o) => o.id !== id) }),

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
            notifications: addNote(s.notifications, { title: 'Tickets booked 🎟️', body: `${t.qty} × ${t.tier} for ${t.title}`, icon: '🎟️', link: '/tickets?tab=mine' }),
          });
          const owner = ownerOf((d) => d.myGames.some((g) => g.id === t.gameId));
          if (owner && owner !== ME) {
            deliver(owner, (d) => ({ notifications: addNote(d.notifications, { title: 'Tickets sold 🎟️', body: `${myName()} booked ${t.qty} × ${t.tier} for ${t.title}.`, icon: '🎟️', link: `/game/${t.gameId}` }) }));
          }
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
          if (!items.length) return null;
          const subtotal = items.reduce((sum, i) => sum + i.qty * i.price, 0);
          const order: Order = { id: uid('or'), at: Date.now(), items, total: subtotal, fee: Math.round(subtotal * MERCH_FEE * 100) / 100, payment, status: 'paid' };
          set({
            orders: [order, ...s.orders],
            cart: [],
            notifications: addNote(s.notifications, { title: 'Order placed 🛍️', body: `${items.length} item(s), $${subtotal.toFixed(2)}`, icon: '🛍️', link: '/store?tab=orders' }),
          });
          // Each seller on this phone gets the sale and their stock goes down.
          for (const item of items) {
            const owner = ownerOf((d) => d.myProducts.some((p) => p.id === item.productId));
            if (!owner || owner === ME) continue;
            const total = item.price * item.qty;
            const sale: Order = { id: uid('or'), at: Date.now(), items: [item], total, fee: Math.round(total * MERCH_FEE * 100) / 100, payment, status: 'paid', sale: true, buyer: myName() };
            deliver(owner, (d) => ({
              orders: [sale, ...d.orders],
              myProducts: d.myProducts.map((p) => (p.id === item.productId ? { ...p, stock: Math.max(0, p.stock - item.qty) } : p)),
              notifications: addNote(d.notifications, { title: 'You made a sale! 💸', body: `${myName()} bought ${item.qty} × ${item.name}.`, icon: '💸', link: '/my-store' }),
            }));
          }
          return order.id;
        },

        openStore: (name, colors) => {
          const s = get();
          if (!s.profile) return;
          const r = roleOf(s.profile);
          const store: Store = { id: `st-${s.profile.id}`, name, kind: r === 'athlete' ? 'player' : r === 'league' ? 'league' : 'team', ownerId: ME, sport: s.profile.sport, colors, mine: true };
          set({ myStore: store });
        },

        addProduct: (p) => {
          const s = get();
          if (!s.myStore) return;
          set({ myProducts: [{ ...p, id: uid('pr'), storeId: s.myStore.id }, ...s.myProducts] });
        },

        removeProduct: (id) => set({ myProducts: get().myProducts.filter((p) => p.id !== id) }),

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
          set({
            ...patch,
            certificates,
            celebration: existing
              ? s.celebration
              : { kind: 'cert', title: 'Certified referee! 🟨', body: `You passed the ${SPORT_BY_ID[sport].name} referee exam with ${cert.score}%. You can now officiate, rate players and download your certificate.`, link: `/referee/${sport}` },
            notifications: existing
              ? s.notifications
              : addNote((patch.notifications as Notification[] | undefined) ?? s.notifications, {
                  title: 'Referee certificate earned',
                  body: `${SPORT_BY_ID[sport].name} · ${course(sport).rulebook}`,
                  icon: '🟨',
                  link: '/referee',
                }),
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

        saveAssessment: ({ source, proposed, note }) => {
          const s = get();
          if (!s.profile || roleOf(s.profile) !== 'athlete') return null;
          if (nextSelfAssessment(s) > Date.now()) return null;
          const before = s.attrs;
          const after = capChange(before, proposed);
          const a: Assessment = { id: uid('as'), at: Date.now(), source, sport: s.profile.sport, before, after, note };
          const from = overall(before, s.profile.sport);
          const to = overall(after, s.profile.sport);
          set({
            attrs: after,
            assessments: [a, ...s.assessments].slice(0, 100),
            celebration: to > from ? { kind: 'rating', title: `Rated ${to}! 📈`, body: `Up from ${from}. ${changeSummary(before, after)}` } : s.celebration,
            notifications: addNote(s.notifications, { title: `New rating: ${to}`, body: changeSummary(before, after), icon: '📈', link: '/me' }),
          });
          return a;
        },

        rateAthlete: (athleteId, proposed, note) => {
          const s = get();
          if (!s.profile || roleOf(s.profile) !== 'referee') return 'Only referee accounts can rate players.';
          const target = s.directory[athleteId];
          if (!target?.profile || roleOf(target.profile) !== 'athlete') return 'That player is not an athlete account on this phone.';
          if (target.profile.sport !== s.profile.sport) return `You referee ${SPORT_BY_ID[s.profile.sport].name}. This player plays ${SPORT_BY_ID[target.profile.sport].name}.`;
          const sport = s.profile.sport;
          if (!s.certificates.some((c) => c.sport === sport)) return 'Pass the referee exam for your sport first.';
          const last = s.ratingsGiven.find((r) => r.personId === athleteId);
          if (last && Date.now() - last.at < REF_COOLDOWN) return 'You already rated this player in the last 24 hours.';
          const me = myId();
          const name = s.profile.name;
          deliver(athleteId, (d) => {
            const before = d.attrs;
            const after = capChange(before, proposed);
            const a: Assessment = { id: uid('as'), at: Date.now(), source: 'referee', by: me, byName: name, sport, before, after, note };
            return {
              attrs: after,
              assessments: [a, ...d.assessments].slice(0, 100),
              notifications: addNote(d.notifications, { title: `Referee ${name} rated you`, body: `${changeSummary(before, after)}${note ? ` · “${note.slice(0, 80)}”` : ''}`, icon: '🟨', link: '/me' }),
            };
          });
          set({ ratingsGiven: [{ personId: athleteId, at: Date.now() }, ...s.ratingsGiven.filter((r) => r.personId !== athleteId)].slice(0, 300) });
          return null;
        },

        addCoachMessage: (role, text) => set({ coachChat: [...get().coachChat, { role, text, at: Date.now() }].slice(-60) }),
        clearCoachChat: () => set({ coachChat: [] }),

        loadDirectory: async () => {
          const all = await loadAccounts<Partial<Data>>();
          const active = get().profile?.id;
          const directory: Record<string, Data> = {};
          for (const [id, d] of Object.entries(all)) {
            if (id === active || !d?.profile) continue;
            directory[id] = normalizeData(d);
          }
          set({ directory, accountsLoaded: true });
        },

        logout: () => {
          const s = get();
          if (!s.profile) return;
          const current = dataOf(s);
          void saveAccount(s.profile.id, current);
          set({
            ...initialData(),
            settings: { ...s.settings, claudeKey: '' },
            directory: { ...s.directory, [s.profile.id]: current },
            celebration: null,
          });
        },

        switchAccount: (id) => {
          const s = get();
          const target = s.directory[id];
          if (!target?.profile) return;
          const directory = { ...s.directory };
          delete directory[id];
          if (s.profile) {
            const current = dataOf(s);
            directory[s.profile.id] = current;
            void saveAccount(s.profile.id, current);
          }
          set({ ...normalizeData(target), directory, celebration: null });
        },

        deleteAccount: async (id) => {
          const s = get();
          const data = s.profile?.id === id ? dataOf(s) : s.directory[id];
          if (!data) return;
          await Promise.all(data.highlights.map((h) => deleteMedia(h.videoKey)));
          await removeAccount(id);
          const directory = { ...get().directory };
          delete directory[id];
          if (get().profile?.id === id) set({ ...initialData(), settings: { ...s.settings, claudeKey: '' }, directory, celebration: null });
          else set({ directory });
        },

        reset: () => set({ ...initialData(), directory: {}, celebration: null }),
      };
    },
    {
      name: 'sports-app',
      version: 2,
      storage: idbStorage<Data>(),
      partialize: (s) => dataOf(s),
      // Version 1 came with a sample community. Start clean.
      migrate: (persisted, version) => (version < 2 ? initialData() : normalizeData(persisted as Partial<Data>)) as AppState,
      onRehydrateStorage: () => () => {
        useApp.setState({ hydrated: true });
        void useApp.getState().loadDirectory();
      },
    },
  ),
);

/** When the next self-assessment opens (built-in or Claude). */
export function nextSelfAssessment(s: Pick<Data, 'assessments'>): number {
  const last = s.assessments.find((a) => a.source !== 'referee');
  return last ? last.at + SELF_COOLDOWN : 0;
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
