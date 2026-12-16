export type SportId =
  | 'basketball'
  | 'soccer'
  | 'football'
  | 'tennis'
  | 'volleyball'
  | 'rugby'
  | 'baseball'
  | 'cricket'
  | 'icehockey'
  | 'handball'
  | 'tabletennis';

export type AttrKey = 'spd' | 'pow' | 'skl' | 'sta' | 'iq' | 'agi';

export const ATTRS: { key: AttrKey; short: string; name: string }[] = [
  { key: 'spd', short: 'SPD', name: 'Speed' },
  { key: 'pow', short: 'POW', name: 'Power' },
  { key: 'skl', short: 'SKL', name: 'Skill' },
  { key: 'sta', short: 'STA', name: 'Stamina' },
  { key: 'iq', short: 'IQ', name: 'Game IQ' },
  { key: 'agi', short: 'AGI', name: 'Agility' },
];

export type Attributes = Record<AttrKey, number>;

export interface StatDef {
  key: string;
  short: string;
  name: string;
}

export interface Sport {
  id: SportId;
  name: string;
  emoji: string;
  color: string;
  /** Text colour that reads on top of `color`. */
  ink: string;
  positions: { id: string; name: string }[];
  stats: StatDef[];
  /** How much each attribute counts toward the overall rating (sums to 1). */
  weights: Attributes;
  /** Players on the field per side. */
  lineupSize: number;
  /** Where each starter stands on the field, from the team's own end (y=1) to the far end (y=0). */
  formation: { x: number; y: number; pos: string }[];
  field: 'court' | 'pitch' | 'gridiron' | 'tennis' | 'volley' | 'diamond' | 'oval' | 'rink' | 'table';
  /** Search words for training videos. */
  videoWord: string;
}

export const SPORTS: Sport[] = [
  {
    id: 'basketball',
    name: 'Basketball',
    emoji: '🏀',
    color: '#FF7A1A',
    ink: '#FFFFFF',
    positions: [
      { id: 'PG', name: 'Point guard' },
      { id: 'SG', name: 'Shooting guard' },
      { id: 'SF', name: 'Small forward' },
      { id: 'PF', name: 'Power forward' },
      { id: 'C', name: 'Center' },
    ],
    stats: [
      { key: 'pts', short: 'PTS', name: 'Points' },
      { key: 'reb', short: 'REB', name: 'Rebounds' },
      { key: 'ast', short: 'AST', name: 'Assists' },
      { key: 'stl', short: 'STL', name: 'Steals' },
      { key: 'blk', short: 'BLK', name: 'Blocks' },
    ],
    weights: { spd: 0.16, pow: 0.14, skl: 0.24, sta: 0.12, iq: 0.18, agi: 0.16 },
    lineupSize: 5,
    formation: [
      { x: 0.5, y: 0.78, pos: 'PG' },
      { x: 0.18, y: 0.6, pos: 'SG' },
      { x: 0.82, y: 0.6, pos: 'SF' },
      { x: 0.32, y: 0.32, pos: 'PF' },
      { x: 0.68, y: 0.32, pos: 'C' },
    ],
    field: 'court',
    videoWord: 'basketball',
  },
  {
    id: 'soccer',
    name: 'Soccer',
    emoji: '⚽',
    color: '#12C26B',
    ink: '#FFFFFF',
    positions: [
      { id: 'GK', name: 'Goalkeeper' },
      { id: 'DEF', name: 'Defender' },
      { id: 'MID', name: 'Midfielder' },
      { id: 'FWD', name: 'Forward' },
    ],
    stats: [
      { key: 'goals', short: 'G', name: 'Goals' },
      { key: 'assists', short: 'A', name: 'Assists' },
      { key: 'shots', short: 'SH', name: 'Shots on target' },
      { key: 'tackles', short: 'TK', name: 'Tackles' },
      { key: 'saves', short: 'SV', name: 'Saves' },
    ],
    weights: { spd: 0.2, pow: 0.12, skl: 0.24, sta: 0.18, iq: 0.14, agi: 0.12 },
    lineupSize: 11,
    formation: [
      { x: 0.5, y: 0.92, pos: 'GK' },
      { x: 0.14, y: 0.72, pos: 'DEF' },
      { x: 0.38, y: 0.76, pos: 'DEF' },
      { x: 0.62, y: 0.76, pos: 'DEF' },
      { x: 0.86, y: 0.72, pos: 'DEF' },
      { x: 0.2, y: 0.48, pos: 'MID' },
      { x: 0.5, y: 0.54, pos: 'MID' },
      { x: 0.8, y: 0.48, pos: 'MID' },
      { x: 0.2, y: 0.22, pos: 'FWD' },
      { x: 0.5, y: 0.16, pos: 'FWD' },
      { x: 0.8, y: 0.22, pos: 'FWD' },
    ],
    field: 'pitch',
    videoWord: 'soccer football',
  },
  {
    id: 'football',
    name: 'Football',
    emoji: '🏈',
    color: '#E8453C',
    ink: '#FFFFFF',
    positions: [
      { id: 'QB', name: 'Quarterback' },
      { id: 'RB', name: 'Running back' },
      { id: 'WR', name: 'Wide receiver' },
      { id: 'TE', name: 'Tight end' },
      { id: 'OL', name: 'Offensive line' },
      { id: 'DL', name: 'Defensive line' },
      { id: 'LB', name: 'Linebacker' },
      { id: 'DB', name: 'Defensive back' },
    ],
    stats: [
      { key: 'passyds', short: 'PASS', name: 'Passing yards' },
      { key: 'rushyds', short: 'RUSH', name: 'Rushing yards' },
      { key: 'recyds', short: 'REC', name: 'Receiving yards' },
      { key: 'td', short: 'TD', name: 'Touchdowns' },
      { key: 'tackles', short: 'TKL', name: 'Tackles' },
    ],
    weights: { spd: 0.18, pow: 0.22, skl: 0.16, sta: 0.12, iq: 0.16, agi: 0.16 },
    lineupSize: 11,
    formation: [
      { x: 0.5, y: 0.7, pos: 'QB' },
      { x: 0.5, y: 0.86, pos: 'RB' },
      { x: 0.08, y: 0.56, pos: 'WR' },
      { x: 0.92, y: 0.56, pos: 'WR' },
      { x: 0.2, y: 0.6, pos: 'WR' },
      { x: 0.8, y: 0.54, pos: 'TE' },
      { x: 0.34, y: 0.54, pos: 'OL' },
      { x: 0.42, y: 0.54, pos: 'OL' },
      { x: 0.5, y: 0.54, pos: 'OL' },
      { x: 0.58, y: 0.54, pos: 'OL' },
      { x: 0.66, y: 0.54, pos: 'OL' },
    ],
    field: 'gridiron',
    videoWord: 'american football',
  },
  {
    id: 'tennis',
    name: 'Tennis',
    emoji: '🎾',
    color: '#B5E61D',
    ink: '#14102E',
    positions: [
      { id: 'SGL', name: 'Singles' },
      { id: 'DBL', name: 'Doubles' },
    ],
    stats: [
      { key: 'aces', short: 'ACE', name: 'Aces' },
      { key: 'winners', short: 'WIN', name: 'Winners' },
      { key: 'setswon', short: 'SETS', name: 'Sets won' },
      { key: 'breaks', short: 'BRK', name: 'Breaks of serve' },
      { key: 'dfaults', short: 'DF', name: 'Double faults' },
    ],
    weights: { spd: 0.18, pow: 0.14, skl: 0.26, sta: 0.16, iq: 0.14, agi: 0.12 },
    lineupSize: 2,
    formation: [
      { x: 0.3, y: 0.82, pos: 'SGL' },
      { x: 0.7, y: 0.62, pos: 'DBL' },
    ],
    field: 'tennis',
    videoWord: 'tennis',
  },
  {
    id: 'volleyball',
    name: 'Volleyball',
    emoji: '🏐',
    color: '#2F80FF',
    ink: '#FFFFFF',
    positions: [
      { id: 'OH', name: 'Outside hitter' },
      { id: 'OPP', name: 'Opposite' },
      { id: 'MB', name: 'Middle blocker' },
      { id: 'S', name: 'Setter' },
      { id: 'L', name: 'Libero' },
    ],
    stats: [
      { key: 'kills', short: 'K', name: 'Kills' },
      { key: 'blocks', short: 'BLK', name: 'Blocks' },
      { key: 'aces', short: 'ACE', name: 'Aces' },
      { key: 'digs', short: 'DIG', name: 'Digs' },
      { key: 'assists', short: 'AST', name: 'Assists' },
    ],
    weights: { spd: 0.14, pow: 0.2, skl: 0.22, sta: 0.12, iq: 0.14, agi: 0.18 },
    lineupSize: 6,
    formation: [
      { x: 0.2, y: 0.3, pos: 'OH' },
      { x: 0.5, y: 0.3, pos: 'MB' },
      { x: 0.8, y: 0.3, pos: 'OPP' },
      { x: 0.2, y: 0.72, pos: 'OH' },
      { x: 0.5, y: 0.78, pos: 'L' },
      { x: 0.8, y: 0.72, pos: 'S' },
    ],
    field: 'volley',
    videoWord: 'volleyball',
  },
  {
    id: 'rugby',
    name: 'Rugby',
    emoji: '🏉',
    color: '#8B3DFF',
    ink: '#FFFFFF',
    positions: [
      { id: 'PR', name: 'Prop' },
      { id: 'HK', name: 'Hooker' },
      { id: 'LK', name: 'Lock' },
      { id: 'FL', name: 'Flanker' },
      { id: 'N8', name: 'Number 8' },
      { id: 'SH', name: 'Scrum-half' },
      { id: 'FH', name: 'Fly-half' },
      { id: 'CE', name: 'Centre' },
      { id: 'WG', name: 'Wing' },
      { id: 'FB', name: 'Fullback' },
    ],
    stats: [
      { key: 'tries', short: 'TRY', name: 'Tries' },
      { key: 'tackles', short: 'TKL', name: 'Tackles' },
      { key: 'carries', short: 'CAR', name: 'Carries' },
      { key: 'metres', short: 'MTR', name: 'Metres gained' },
      { key: 'conversions', short: 'CON', name: 'Conversions' },
    ],
    weights: { spd: 0.16, pow: 0.22, skl: 0.16, sta: 0.18, iq: 0.14, agi: 0.14 },
    lineupSize: 15,
    formation: [
      { x: 0.3, y: 0.32, pos: 'PR' },
      { x: 0.5, y: 0.32, pos: 'HK' },
      { x: 0.7, y: 0.32, pos: 'PR' },
      { x: 0.4, y: 0.4, pos: 'LK' },
      { x: 0.6, y: 0.4, pos: 'LK' },
      { x: 0.24, y: 0.44, pos: 'FL' },
      { x: 0.76, y: 0.44, pos: 'FL' },
      { x: 0.5, y: 0.48, pos: 'N8' },
      { x: 0.42, y: 0.58, pos: 'SH' },
      { x: 0.32, y: 0.66, pos: 'FH' },
      { x: 0.42, y: 0.74, pos: 'CE' },
      { x: 0.6, y: 0.74, pos: 'CE' },
      { x: 0.08, y: 0.72, pos: 'WG' },
      { x: 0.92, y: 0.72, pos: 'WG' },
      { x: 0.5, y: 0.9, pos: 'FB' },
    ],
    field: 'pitch',
    videoWord: 'rugby',
  },
  {
    id: 'baseball',
    name: 'Baseball',
    emoji: '⚾',
    color: '#E63946',
    ink: '#FFFFFF',
    positions: [
      { id: 'P', name: 'Pitcher' },
      { id: 'C', name: 'Catcher' },
      { id: '1B', name: 'First base' },
      { id: '2B', name: 'Second base' },
      { id: '3B', name: 'Third base' },
      { id: 'SS', name: 'Shortstop' },
      { id: 'LF', name: 'Left field' },
      { id: 'CF', name: 'Centre field' },
      { id: 'RF', name: 'Right field' },
    ],
    stats: [
      { key: 'hits', short: 'H', name: 'Hits' },
      { key: 'hr', short: 'HR', name: 'Home runs' },
      { key: 'rbi', short: 'RBI', name: 'Runs batted in' },
      { key: 'sb', short: 'SB', name: 'Stolen bases' },
      { key: 'so', short: 'K', name: 'Strikeouts (pitching)' },
    ],
    weights: { spd: 0.14, pow: 0.2, skl: 0.26, sta: 0.08, iq: 0.18, agi: 0.14 },
    lineupSize: 9,
    formation: [
      { x: 0.5, y: 0.62, pos: 'P' },
      { x: 0.5, y: 0.9, pos: 'C' },
      { x: 0.74, y: 0.6, pos: '1B' },
      { x: 0.62, y: 0.46, pos: '2B' },
      { x: 0.26, y: 0.6, pos: '3B' },
      { x: 0.38, y: 0.46, pos: 'SS' },
      { x: 0.16, y: 0.24, pos: 'LF' },
      { x: 0.5, y: 0.14, pos: 'CF' },
      { x: 0.84, y: 0.24, pos: 'RF' },
    ],
    field: 'diamond',
    videoWord: 'baseball',
  },
  {
    id: 'cricket',
    name: 'Cricket',
    emoji: '🏏',
    color: '#0FA3B1',
    ink: '#FFFFFF',
    positions: [
      { id: 'BAT', name: 'Batter' },
      { id: 'BOWL', name: 'Bowler' },
      { id: 'AR', name: 'All-rounder' },
      { id: 'WK', name: 'Wicketkeeper' },
    ],
    stats: [
      { key: 'runs', short: 'R', name: 'Runs' },
      { key: 'fours', short: '4s', name: 'Fours' },
      { key: 'sixes', short: '6s', name: 'Sixes' },
      { key: 'wickets', short: 'W', name: 'Wickets' },
      { key: 'catches', short: 'CT', name: 'Catches' },
    ],
    weights: { spd: 0.12, pow: 0.16, skl: 0.3, sta: 0.12, iq: 0.2, agi: 0.1 },
    lineupSize: 11,
    formation: [
      { x: 0.5, y: 0.42, pos: 'BOWL' },
      { x: 0.5, y: 0.62, pos: 'WK' },
      { x: 0.68, y: 0.6, pos: 'AR' },
      { x: 0.32, y: 0.56, pos: 'AR' },
      { x: 0.2, y: 0.42, pos: 'BOWL' },
      { x: 0.8, y: 0.42, pos: 'BOWL' },
      { x: 0.14, y: 0.2, pos: 'BAT' },
      { x: 0.5, y: 0.12, pos: 'BAT' },
      { x: 0.86, y: 0.2, pos: 'BAT' },
      { x: 0.18, y: 0.8, pos: 'BAT' },
      { x: 0.82, y: 0.8, pos: 'BAT' },
    ],
    field: 'oval',
    videoWord: 'cricket',
  },
  {
    id: 'icehockey',
    name: 'Ice hockey',
    emoji: '🏒',
    color: '#1D4ED8',
    ink: '#FFFFFF',
    positions: [
      { id: 'G', name: 'Goaltender' },
      { id: 'D', name: 'Defense' },
      { id: 'C', name: 'Centre' },
      { id: 'W', name: 'Wing' },
    ],
    stats: [
      { key: 'goals', short: 'G', name: 'Goals' },
      { key: 'assists', short: 'A', name: 'Assists' },
      { key: 'shots', short: 'SOG', name: 'Shots on goal' },
      { key: 'hits', short: 'HIT', name: 'Hits' },
      { key: 'saves', short: 'SV', name: 'Saves' },
    ],
    weights: { spd: 0.2, pow: 0.16, skl: 0.22, sta: 0.14, iq: 0.14, agi: 0.14 },
    lineupSize: 6,
    formation: [
      { x: 0.5, y: 0.9, pos: 'G' },
      { x: 0.3, y: 0.7, pos: 'D' },
      { x: 0.7, y: 0.7, pos: 'D' },
      { x: 0.5, y: 0.42, pos: 'C' },
      { x: 0.2, y: 0.36, pos: 'W' },
      { x: 0.8, y: 0.36, pos: 'W' },
    ],
    field: 'rink',
    videoWord: 'ice hockey',
  },
  {
    id: 'handball',
    name: 'Handball',
    emoji: '🤾',
    color: '#F59E0B',
    ink: '#14102E',
    positions: [
      { id: 'GK', name: 'Goalkeeper' },
      { id: 'LW', name: 'Left wing' },
      { id: 'LB', name: 'Left back' },
      { id: 'CB', name: 'Centre back' },
      { id: 'RB', name: 'Right back' },
      { id: 'RW', name: 'Right wing' },
      { id: 'PV', name: 'Pivot' },
    ],
    stats: [
      { key: 'goals', short: 'G', name: 'Goals' },
      { key: 'assists', short: 'A', name: 'Assists' },
      { key: 'shots', short: 'SH', name: 'Shots' },
      { key: 'steals', short: 'STL', name: 'Steals' },
      { key: 'saves', short: 'SV', name: 'Saves' },
    ],
    weights: { spd: 0.18, pow: 0.18, skl: 0.22, sta: 0.14, iq: 0.14, agi: 0.14 },
    lineupSize: 7,
    formation: [
      { x: 0.5, y: 0.92, pos: 'GK' },
      { x: 0.1, y: 0.4, pos: 'LW' },
      { x: 0.28, y: 0.6, pos: 'LB' },
      { x: 0.5, y: 0.66, pos: 'CB' },
      { x: 0.72, y: 0.6, pos: 'RB' },
      { x: 0.9, y: 0.4, pos: 'RW' },
      { x: 0.5, y: 0.36, pos: 'PV' },
    ],
    field: 'court',
    videoWord: 'handball',
  },
  {
    id: 'tabletennis',
    name: 'Table tennis',
    emoji: '🏓',
    color: '#DB2777',
    ink: '#FFFFFF',
    positions: [
      { id: 'SGL', name: 'Singles' },
      { id: 'DBL', name: 'Doubles' },
    ],
    stats: [
      { key: 'gameswon', short: 'GW', name: 'Games won' },
      { key: 'points', short: 'PTS', name: 'Points won' },
      { key: 'aces', short: 'ACE', name: 'Service aces' },
      { key: 'smashes', short: 'SM', name: 'Smash winners' },
      { key: 'errors', short: 'ERR', name: 'Unforced errors' },
    ],
    weights: { spd: 0.18, pow: 0.08, skl: 0.3, sta: 0.08, iq: 0.18, agi: 0.18 },
    lineupSize: 2,
    formation: [
      { x: 0.35, y: 0.82, pos: 'SGL' },
      { x: 0.65, y: 0.82, pos: 'DBL' },
    ],
    field: 'table',
    videoWord: 'table tennis',
  },
];

export const SPORT_BY_ID: Record<SportId, Sport> = Object.fromEntries(SPORTS.map((s) => [s.id, s])) as Record<
  SportId,
  Sport
>;

export function sport(id: SportId): Sport {
  return SPORT_BY_ID[id];
}

export function positionName(sportId: SportId, pos: string): string {
  return SPORT_BY_ID[sportId].positions.find((p) => p.id === pos)?.name ?? pos;
}

export interface Country {
  code: string;
  name: string;
  flag: string;
  cities: string[];
  currency: string;
}

export const COUNTRIES: Country[] = [
  { code: 'KE', name: 'Kenya', flag: '🇰🇪', cities: ['Nairobi', 'Mombasa', 'Kisumu', 'Eldoret'], currency: 'KES' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', cities: ['Lagos', 'Abuja', 'Ibadan', 'Enugu'], currency: 'NGN' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', cities: ['Accra', 'Kumasi', 'Tamale'], currency: 'GHS' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦', cities: ['Johannesburg', 'Cape Town', 'Durban'], currency: 'ZAR' },
  { code: 'UG', name: 'Uganda', flag: '🇺🇬', cities: ['Kampala', 'Entebbe', 'Gulu'], currency: 'UGX' },
  { code: 'TZ', name: 'Tanzania', flag: '🇹🇿', cities: ['Dar es Salaam', 'Arusha', 'Dodoma'], currency: 'TZS' },
  { code: 'RW', name: 'Rwanda', flag: '🇷🇼', cities: ['Kigali', 'Huye'], currency: 'RWF' },
  { code: 'EG', name: 'Egypt', flag: '🇪🇬', cities: ['Cairo', 'Alexandria'], currency: 'EGP' },
  { code: 'MA', name: 'Morocco', flag: '🇲🇦', cities: ['Casablanca', 'Rabat', 'Marrakesh'], currency: 'MAD' },
  { code: 'SN', name: 'Senegal', flag: '🇸🇳', cities: ['Dakar', 'Thiès'], currency: 'XOF' },
  { code: 'US', name: 'United States', flag: '🇺🇸', cities: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Atlanta'], currency: 'USD' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', cities: ['Toronto', 'Vancouver', 'Montreal'], currency: 'CAD' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽', cities: ['Mexico City', 'Guadalajara', 'Monterrey'], currency: 'MXN' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷', cities: ['São Paulo', 'Rio de Janeiro', 'Salvador'], currency: 'BRL' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷', cities: ['Buenos Aires', 'Rosario', 'Córdoba'], currency: 'ARS' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', cities: ['London', 'Manchester', 'Birmingham', 'Glasgow'], currency: 'GBP' },
  { code: 'FR', name: 'France', flag: '🇫🇷', cities: ['Paris', 'Lyon', 'Marseille'], currency: 'EUR' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸', cities: ['Madrid', 'Barcelona', 'Valencia'], currency: 'EUR' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', cities: ['Berlin', 'Munich', 'Hamburg'], currency: 'EUR' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹', cities: ['Rome', 'Milan', 'Naples'], currency: 'EUR' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹', cities: ['Lisbon', 'Porto'], currency: 'EUR' },
  { code: 'IN', name: 'India', flag: '🇮🇳', cities: ['Mumbai', 'Delhi', 'Bengaluru'], currency: 'INR' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵', cities: ['Tokyo', 'Osaka'], currency: 'JPY' },
  { code: 'PH', name: 'Philippines', flag: '🇵🇭', cities: ['Manila', 'Cebu'], currency: 'PHP' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', cities: ['Sydney', 'Melbourne', 'Brisbane'], currency: 'AUD' },
  { code: 'NZ', name: 'New Zealand', flag: '🇳🇿', cities: ['Auckland', 'Wellington', 'Christchurch'], currency: 'NZD' },
  { code: 'FJ', name: 'Fiji', flag: '🇫🇯', cities: ['Suva', 'Nadi'], currency: 'FJD' },
];

export function country(code: string): Country {
  return COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
}
