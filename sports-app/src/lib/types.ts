import type { Attributes, SportId } from '../data/sports';
import type { Plan, Goal } from './plan';
import type { Experience } from './progress';

export type Role = 'athlete' | 'coach' | 'club' | 'league' | 'referee' | 'fan';

export const ROLES: { id: Role; name: string; emoji: string; hint: string }[] = [
  { id: 'athlete', name: 'Athlete', emoji: '🏃', hint: 'Build your card, train, get discovered' },
  { id: 'coach', name: 'Coach', emoji: '📋', hint: 'Scout players, set lineups, send game requests' },
  { id: 'club', name: 'Club owner', emoji: '🏟️', hint: 'Run a club, recruit, sell tickets and merch' },
  { id: 'league', name: 'League owner', emoji: '🏆', hint: 'Create leagues, run games, sell tickets' },
  { id: 'referee', name: 'Referee', emoji: '🟨', hint: 'Learn the rules, get certified, officiate' },
  { id: 'fan', name: 'Fan', emoji: '📣', hint: 'Follow players, book games, watch live' },
];

export interface Avatar {
  skin: number;
  hair: number;
  jersey: string;
  number: number;
}

export interface Person {
  id: string;
  name: string;
  username: string;
  country: string;
  city: string;
  roles: Role[];
  sport: SportId;
  position: string;
  age: number;
  heightCm: number;
  weightKg: number;
  attrs: Attributes;
  xp: number;
  verified: boolean;
  followers: number;
  bio: string;
  avatar: Avatar;
  photo?: string;
  /** Season totals, keyed by the sport's stat keys. */
  totals: Record<string, number>;
  games: number;
  teamId?: string;
}

export interface Team {
  id: string;
  name: string;
  short: string;
  sport: SportId;
  city: string;
  country: string;
  colors: [string, string];
  roster: string[];
  /** One player id (or null) per formation slot. */
  lineup: (string | null)[];
  coachId?: string;
  leagueId?: string;
  mine?: boolean;
  updates: { id: string; text: string; at: number }[];
}

export interface League {
  id: string;
  name: string;
  sport: SportId;
  region: string;
  country: string;
  level: 'Youth' | 'Community' | 'Amateur' | 'Semi-pro';
  teamIds: string[];
  mine?: boolean;
  season: string;
}

export interface Game {
  id: string;
  sport: SportId;
  leagueId?: string;
  homeId: string;
  awayId: string;
  at: number;
  venue: string;
  city: string;
  price: number;
  vipPrice: number;
  streamed: boolean;
  homeScore?: number;
  awayScore?: number;
  mine?: boolean;
  formatId?: string;
}

export type OpportunityKind = 'club' | 'tryout' | 'game' | 'draft' | 'camp';

export interface Opportunity {
  id: string;
  kind: OpportunityKind;
  sport: SportId;
  title: string;
  org: string;
  teamId?: string;
  city: string;
  country: string;
  at: number;
  minRating: number;
  ageMin: number;
  ageMax: number;
  positions: string[];
  spots: number;
  description: string;
  coachId: string;
  mine?: boolean;
}

export interface Store {
  id: string;
  name: string;
  kind: 'team' | 'league' | 'player';
  ownerId: string;
  sport: SportId;
  colors: [string, string];
  mine?: boolean;
}

export type ProductKind = 'jersey' | 'cap' | 'hoodie' | 'ball' | 'scarf' | 'shorts' | 'bottle' | 'card';

export interface Product {
  id: string;
  storeId: string;
  name: string;
  kind: ProductKind;
  price: number;
  colors: [string, string];
  photo?: string;
  stock: number;
  sizes?: string[];
}

export interface Sponsor {
  id: string;
  brand: string;
  category: string;
  emoji: string;
  color: string;
  sport: SportId | 'all';
  minLevel: number;
  minFollowers: number;
  value: number;
  deliverables: string[];
  description: string;
}

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  at: number;
}

export interface Post {
  id: string;
  authorId: string;
  at: number;
  text: string;
  sport: SportId;
  media?: { kind: 'image' | 'video' | 'art' | 'card' | 'level'; ref: string };
  likes: number;
  comments: Comment[];
}

export interface ChatMessage {
  id: string;
  from: string;
  text: string;
  at: number;
}

export interface Notification {
  id: string;
  at: number;
  title: string;
  body: string;
  icon: string;
  link?: string;
  read?: boolean;
}

export type ApplicationStatus = 'sent' | 'viewed' | 'accepted' | 'declined';

export interface Application {
  id: string;
  opportunityId: string;
  at: number;
  status: ApplicationStatus;
  note: string;
  ratingAtApply: number;
}

export interface GameRequest {
  id: string;
  /** Who asked whom. Incoming: a coach asked me. Outgoing: I (as coach) asked a player. */
  direction: 'in' | 'out';
  personId: string;
  teamName: string;
  sport: SportId;
  at: number;
  venue: string;
  city: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
  logged?: boolean;
}

export interface GameLog {
  id: string;
  sport: SportId;
  at: number;
  opponent: string;
  result: 'W' | 'L' | 'D';
  scoreFor: number;
  scoreAgainst: number;
  stats: Record<string, number>;
  formatId?: string;
  verified: boolean;
  notes: string;
}

export interface Highlight {
  id: string;
  title: string;
  at: number;
  /** IndexedDB key of the video file. */
  videoKey: string;
  thumb?: string;
  duration: number;
  views: number;
  sport: SportId;
}

export interface Ticket {
  id: string;
  gameId: string;
  title: string;
  sport: SportId;
  at: number;
  venue: string;
  city: string;
  tier: 'General' | 'VIP';
  qty: number;
  total: number;
  fee: number;
  boughtAt: number;
  code: string;
  payment: string;
}

export interface Order {
  id: string;
  at: number;
  items: { productId: string; name: string; qty: number; price: number; size?: string }[];
  total: number;
  fee: number;
  payment: string;
  status: 'paid' | 'shipped' | 'delivered';
  /** Set when the order is a sale from the athlete's own store. */
  sale?: boolean;
  buyer?: string;
}

export interface SponsorDeal {
  id: string;
  sponsorId: string;
  status: 'applied' | 'active' | 'declined';
  at: number;
  value: number;
}

export interface CustomFormat {
  id: string;
  name: string;
  sport: SportId;
  playersPerSide: number;
  minutes: number;
  rules: string[];
  scoring: string;
  createdAt: number;
}

export interface Certificate {
  sport: SportId;
  level: 1 | 2;
  score: number;
  at: number;
  code: string;
}

export interface Profile {
  id: string;
  name: string;
  username: string;
  birthDate: string;
  country: string;
  city: string;
  roles: Role[];
  sport: SportId;
  sports: SportId[];
  position: string;
  heightCm: number;
  weightKg: number;
  dominant: 'Right' | 'Left' | 'Both';
  photo?: string;
  bio: string;
  experience: Experience;
  goal: Goal;
  daysPerWeek: number;
  avatar: Avatar;
  parent?: { name: string; email: string; consentAt: number; pin?: string; allowAllMessages: boolean };
  createdAt: number;
}

export interface Settings {
  lowData: boolean;
  units: 'metric' | 'imperial';
  claudeKey: string;
  haptics: boolean;
}

export type { Plan };
