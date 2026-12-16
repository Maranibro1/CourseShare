/**
 * The sample community: players, coaches, clubs, leagues, games, opportunities, stores and
 * sponsors. It is generated from a fixed seed, so it is the same on every phone and needs no
 * internet. Everything the user creates is kept separately, in the store.
 */
import { ATTRS, COUNTRIES, SPORTS, type Attributes, type SportId, SPORT_BY_ID } from './sports';
import { hash, int, pick, rng, shuffle } from '../lib/rng';
import type {
  Game,
  League,
  Opportunity,
  OpportunityKind,
  Person,
  Post,
  Product,
  ProductKind,
  Sponsor,
  Store,
  Team,
} from '../lib/types';

type Region = 'east' | 'west' | 'south' | 'north' | 'na' | 'latam' | 'eu' | 'asia' | 'oce';

const REGION_OF: Record<string, Region> = {
  KE: 'east', UG: 'east', TZ: 'east', RW: 'east',
  NG: 'west', GH: 'west', SN: 'west',
  ZA: 'south',
  EG: 'north', MA: 'north',
  US: 'na', CA: 'na',
  MX: 'latam', BR: 'latam', AR: 'latam', ES: 'latam', PT: 'latam',
  GB: 'eu', FR: 'eu', DE: 'eu', IT: 'eu',
  IN: 'asia', JP: 'asia', PH: 'asia',
  AU: 'oce', NZ: 'oce', FJ: 'oce',
};

const NAMES: Record<Region, { first: string[]; last: string[] }> = {
  east: {
    first: ['Brian', 'Kevin', 'Faith', 'Mercy', 'Wanjiku', 'Achieng', 'Dennis', 'Grace', 'Collins', 'Joy', 'Ivan', 'Aline', 'Baraka', 'Neema'],
    last: ['Otieno', 'Kamau', 'Mwangi', 'Odhiambo', 'Kiprop', 'Njoroge', 'Mutua', 'Nakato', 'Okello', 'Mugisha', 'Uwase', 'Mushi'],
  },
  west: {
    first: ['Chinedu', 'Tunde', 'Amaka', 'Kwame', 'Ama', 'Kofi', 'Ngozi', 'Femi', 'Aisha', 'Moussa', 'Fatou', 'Emeka', 'Yaw', 'Zainab'],
    last: ['Okafor', 'Adeyemi', 'Mensah', 'Boateng', 'Diallo', 'Ndiaye', 'Eze', 'Owusu', 'Balogun', 'Sarr', 'Nwosu', 'Asante'],
  },
  south: {
    first: ['Thabo', 'Lerato', 'Sipho', 'Naledi', 'Pieter', 'Zanele', 'Kagiso', 'Lindiwe', 'Johan', 'Ayanda'],
    last: ['Nkosi', 'Dlamini', 'van der Merwe', 'Botha', 'Mokoena', 'Khumalo', 'Ndlovu', 'Pretorius', 'Zulu'],
  },
  north: {
    first: ['Omar', 'Youssef', 'Salma', 'Nour', 'Karim', 'Amina', 'Hamza', 'Yasmine', 'Ali', 'Leila'],
    last: ['Hassan', 'El Amrani', 'Mansour', 'Benali', 'Fathy', 'Haddad', 'Saleh', 'Bennani', 'Farouk'],
  },
  na: {
    first: ['Jordan', 'Tyler', 'Mia', 'Ava', 'Marcus', 'Jaylen', 'Emma', 'Ethan', 'Chloe', 'Malik', 'Aaliyah', 'Devin', 'Riley', 'Nia'],
    last: ['Johnson', 'Williams', 'Brown', 'Davis', 'Miller', 'Thompson', 'Carter', 'Robinson', 'Lee', 'Walker', 'Harris', 'Young'],
  },
  latam: {
    first: ['Mateo', 'Santiago', 'Valentina', 'Camila', 'Lucas', 'Gabriel', 'Sofía', 'Diego', 'João', 'Inês', 'Thiago', 'Lucía', 'Rafael', 'Ana'],
    last: ['García', 'Rodríguez', 'Silva', 'Santos', 'Fernández', 'López', 'Oliveira', 'Martínez', 'Costa', 'Pereira', 'Gómez', 'Ramos'],
  },
  eu: {
    first: ['Oliver', 'Harry', 'Amelia', 'Lucie', 'Hugo', 'Léa', 'Jonas', 'Lena', 'Luca', 'Giulia', 'Finn', 'Chiara', 'Max', 'Isla'],
    last: ['Smith', 'Taylor', 'Martin', 'Dubois', 'Müller', 'Schmidt', 'Rossi', 'Bianchi', 'Evans', 'Bernard', 'Fischer', 'Ricci'],
  },
  asia: {
    first: ['Arjun', 'Priya', 'Rohan', 'Ananya', 'Haruto', 'Yui', 'Sota', 'Miguel', 'Angel', 'Ren', 'Kavya', 'Aiko', 'Paolo'],
    last: ['Sharma', 'Patel', 'Singh', 'Tanaka', 'Sato', 'Suzuki', 'Reyes', 'Cruz', 'Nair', 'Watanabe', 'Bautista', 'Iyer'],
  },
  oce: {
    first: ['Jack', 'Charlotte', 'Noah', 'Isla', 'Tane', 'Aroha', 'Josaia', 'Mere', 'Liam', 'Ruby', 'Semi', 'Ana'],
    last: ['Wilson', 'Kelly', 'Ngata', 'Parata', 'Naivalu', 'Ratu', "O'Brien", 'Walker', 'Tuilagi', 'Vunipola', 'Henare'],
  },
};

const MASCOTS = ['Falcons', 'Lions', 'Rhinos', 'Storm', 'Thunder', 'Waves', 'Comets', 'Wolves', 'Eagles', 'Panthers', 'Rockets', 'Titans', 'Hawks', 'Strikers', 'Leopards', 'Bulls'];

const TEAM_COLORS: [string, string][] = [
  ['#FF4F5E', '#FFFFFF'],
  ['#2F80FF', '#FFD23F'],
  ['#12C26B', '#14102E'],
  ['#8B3DFF', '#C6FF3D'],
  ['#FF7A1A', '#14102E'],
  ['#14102E', '#FFD23F'],
  ['#00B8D9', '#FFFFFF'],
  ['#FF4FA3', '#14102E'],
  ['#FFD23F', '#14102E'],
  ['#0E9F6E', '#FFFFFF'],
];

const BIOS = [
  'Work hard in silence, let the game speak.',
  'Chasing the dream one session at a time.',
  'Team first. Always.',
  'Training every day. Open to tryouts.',
  'Student-athlete. Looking for my next club.',
  'Ball is life.',
  'Small town, big goals.',
  'Defence wins championships.',
  'Coach says I never stop running.',
  'Learning something new every game.',
];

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

function roundAttr(v: number) {
  return Math.max(30, Math.min(97, Math.round(v)));
}

function makeAttrs(r: () => number, base: number, sportId: SportId): Attributes {
  const w = SPORT_BY_ID[sportId].weights;
  const out = {} as Attributes;
  for (const a of ATTRS) {
    // Players are stronger in what their sport values.
    const bias = (w[a.key] - 1 / 6) * 60;
    out[a.key] = roundAttr(base + bias + (r() - 0.5) * 18);
  }
  return out;
}

function totalsFor(r: () => number, sportId: SportId, games: number, rating: number): Record<string, number> {
  const s = SPORT_BY_ID[sportId];
  const f = (rating - 40) / 50;
  const per: Record<string, [number, number]> = {
    pts: [4, 26], reb: [1, 10], ast: [1, 8], stl: [0, 2.5], blk: [0, 2],
    goals: [0, 0.9], assists: [0, 0.7], shots: [0.3, 2.5], tackles: [0.5, 4], saves: [0, 1.2],
    passyds: [0, 180], rushyds: [0, 60], recyds: [0, 55], td: [0, 1.2],
    aces: [0, 6], winners: [3, 22], setswon: [0.3, 1.8], breaks: [0.2, 3], dfaults: [5, 1.5],
    kills: [1, 12], blocks: [0, 3], digs: [1, 9],
    tries: [0, 0.8], carries: [2, 12], metres: [5, 70], conversions: [0, 2],
  };
  const out: Record<string, number> = {};
  for (const st of s.stats) {
    const [lo, hi] = per[st.key] ?? [0, 5];
    const avg = lo + (hi - lo) * f * (0.6 + r() * 0.6);
    out[st.key] = Math.max(0, Math.round(avg * games));
  }
  return out;
}

export interface World {
  people: Person[];
  teams: Team[];
  leagues: League[];
  games: Game[];
  opportunities: Opportunity[];
  stores: Store[];
  products: Product[];
  sponsors: Sponsor[];
  posts: Post[];
}

let cache: { key: string; world: World } | null = null;

/**
 * The sample world. `homeCountry` puts some of the community near the user, so
 * local rankings and opportunities aren't empty.
 */
export function getWorld(homeCountry: string, now = Date.now()): World {
  const ws = weekStart(now);
  const hourNow = Math.floor(now / HOUR) * HOUR;
  const key = `${homeCountry}|${ws}|${hourNow}`;
  if (cache && cache.key === key) return cache.world;
  const world = buildWorld(homeCountry, ws, hourNow);
  cache = { key, world };
  return world;
}

function buildWorld(homeCountry: string, ws: number, hourNow: number): World {
  const r = rng(hash('sports-app-world-v1|' + homeCountry));
  const people: Person[] = [];
  const teams: Team[] = [];
  const leagues: League[] = [];
  const games: Game[] = [];
  const opportunities: Opportunity[] = [];
  const stores: Store[] = [];
  const products: Product[] = [];
  const usedUsernames = new Set<string>();

  const home = COUNTRIES.find((c) => c.code === homeCountry) ?? COUNTRIES[0];
  const pickCountry = () => (r() < 0.25 ? home : pick(r, COUNTRIES));

  const makePerson = (sportId: SportId, roles: Person['roles'], base: number, countryCode?: string): Person => {
    const c = countryCode ? COUNTRIES.find((x) => x.code === countryCode)! : pickCountry();
    const names = NAMES[REGION_OF[c.code] ?? 'eu'];
    const first = pick(r, names.first);
    const last = pick(r, names.last);
    let username = (first + last).toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').slice(0, 14);
    while (usedUsernames.has(username)) username = username.slice(0, 12) + int(r, 1, 99);
    usedUsernames.add(username);
    const s = SPORT_BY_ID[sportId];
    const attrs = makeAttrs(r, base, sportId);
    const rating = Math.round(ATTRS.reduce((sum, a) => sum + s.weights[a.key] * attrs[a.key], 0));
    const games = roles.includes('athlete') ? int(r, 4, 30) : 0;
    const xp = Math.max(0, Math.round((rating - 40) * 90 + r() * 600));
    const id = 'p' + people.length.toString(36);
    const p: Person = {
      id,
      name: `${first} ${last}`,
      username,
      country: c.code,
      city: pick(r, c.cities),
      roles,
      sport: sportId,
      position: pick(r, s.positions).id,
      age: roles.includes('athlete') ? int(r, 15, 29) : int(r, 28, 58),
      heightCm: int(r, 160, sportId === 'basketball' || sportId === 'volleyball' ? 212 : 196),
      weightKg: int(r, 55, sportId === 'rugby' || sportId === 'football' ? 118 : 95),
      attrs,
      xp,
      verified: roles.includes('coach') || roles.includes('club') || roles.includes('league') || r() < 0.18,
      followers: Math.round(Math.pow(r(), 2.2) * 40000 * ((rating - 30) / 60)) + int(r, 12, 300),
      bio: roles.includes('coach')
        ? `${s.name} coach. Always looking for hungry players.`
        : roles.includes('league')
          ? `Running ${s.name.toLowerCase()} leagues in ${c.name}.`
          : pick(r, BIOS),
      avatar: { skin: int(r, 0, 5), hair: int(r, 0, 5), jersey: pick(r, TEAM_COLORS)[0], number: int(r, 1, 99) },
      totals: games ? totalsFor(r, sportId, games, rating) : {},
      games,
    };
    people.push(p);
    return p;
  };

  for (const s of SPORTS) {
    // Coaches and organisers for this sport.
    const coaches = [0, 1, 2, 3].map((i) => makePerson(s.id, ['coach'], 70, i === 0 ? home.code : undefined));
    const leagueOwner = makePerson(s.id, ['league'], 65, home.code);

    // Teams.
    const teamCount = 8;
    const sportTeams: Team[] = [];
    const cityUsed = new Set<string>();
    for (let t = 0; t < teamCount; t++) {
      const c = t < 4 ? home : pick(r, COUNTRIES);
      let city = pick(r, c.cities);
      if (cityUsed.has(city + s.id)) city = pick(r, c.cities);
      cityUsed.add(city + s.id);
      const mascot = MASCOTS[(t * 3 + s.id.length) % MASCOTS.length];
      const colors = TEAM_COLORS[(t + s.id.length) % TEAM_COLORS.length];
      const team: Team = {
        id: `t-${s.id}-${t}`,
        name: `${city} ${mascot}`,
        short: (city.slice(0, 2) + mascot.slice(0, 1)).toUpperCase(),
        sport: s.id,
        city,
        country: c.code,
        colors,
        roster: [],
        lineup: [],
        coachId: coaches[t % coaches.length].id,
        updates: [],
      };
      const teamBase = 52 + r() * 24;
      const rosterSize = s.lineupSize + 3;
      for (let i = 0; i < rosterSize; i++) {
        const formationPos = s.formation[i % s.formation.length].pos;
        const p = makePerson(s.id, ['athlete'], teamBase + (r() - 0.5) * 10, c.code);
        p.position = formationPos;
        p.teamId = team.id;
        p.avatar.jersey = colors[0];
        team.roster.push(p.id);
      }
      team.lineup = s.formation.map((_, i) => team.roster[i] ?? null);
      team.updates.push({
        id: `${team.id}-u0`,
        text: pick(r, [
          'Great energy at training tonight. Keep it up! 💪',
          'Lineup for the weekend is posted. Be there 30 minutes early.',
          'New kit arrives next week. Thank you to our sponsors!',
          'Tryouts open for two spots. Share with your friends.',
        ]),
        at: hourNow - int(r, 2, 60) * HOUR,
      });
      sportTeams.push(team);
      teams.push(team);

      stores.push({
        id: `st-${team.id}`,
        name: `${team.name} Store`,
        kind: 'team',
        ownerId: team.id,
        sport: s.id,
        colors,
      });
    }

    // Free agents: players without a team, many of them looking for one.
    for (let i = 0; i < 24; i++) makePerson(s.id, ['athlete'], 44 + r() * 40);

    // Two leagues of four teams.
    for (let l = 0; l < 2; l++) {
      const lt = sportTeams.slice(l * 4, l * 4 + 4);
      const league: League = {
        id: `l-${s.id}-${l}`,
        name: l === 0 ? `${home.name} ${s.name} League` : `World ${s.name} Open`,
        sport: s.id,
        region: l === 0 ? home.name : 'International',
        country: l === 0 ? home.code : '',
        level: l === 0 ? 'Amateur' : 'Semi-pro',
        teamIds: lt.map((t) => t.id),
        season: String(new Date(ws).getFullYear()),
      };
      for (const t of lt) t.leagueId = league.id;
      leagues.push(league);
      stores.push({
        id: `st-${league.id}`,
        name: `${league.name} Shop`,
        kind: 'league',
        ownerId: league.id,
        sport: s.id,
        colors: [s.color, '#14102E'],
      });

      // Round robin: each pair meets once; spread over last week and the next three.
      const pairs: [Team, Team][] = [];
      for (let a = 0; a < lt.length; a++) for (let b = a + 1; b < lt.length; b++) pairs.push([lt[a], lt[b]]);
      const extra = shuffle(r, pairs).map(([a, b]) => [b, a] as [Team, Team]);
      [...pairs, ...extra].forEach(([homeT, awayT], gi) => {
        const dayOffset = -6 + gi * 2 + l;
        const hour = 14 + int(r, 0, 5);
        const at = ws + dayOffset * DAY + hour * HOUR;
        const played = at + 2 * HOUR < hourNow;
        const g: Game = {
          id: `g-${league.id}-${gi}`,
          sport: s.id,
          leagueId: league.id,
          homeId: homeT.id,
          awayId: awayT.id,
          at,
          venue: `${homeT.city} ${pick(r, ['Arena', 'Stadium', 'Park', 'Sports Centre', 'Grounds'])}`,
          city: homeT.city,
          price: pick(r, [3, 5, 8, 10, 12, 15]),
          vipPrice: pick(r, [20, 25, 30, 40]),
          streamed: r() < 0.6,
        };
        if (played) {
          // A separate generator, so whether a game has been played never changes the rest of the world.
          const sc = scoreFor(s.id, rng(hash(g.id)));
          g.homeScore = sc[0];
          g.awayScore = sc[1];
        }
        games.push(g);
      });
    }

    // Opportunities.
    const kinds: OpportunityKind[] = ['tryout', 'club', 'game', 'draft', 'camp', 'tryout', 'game'];
    kinds.forEach((kind, i) => {
      const team = sportTeams[i % sportTeams.length];
      const coach = people.find((p) => p.id === team.coachId)!;
      const minRating = kind === 'camp' ? 0 : kind === 'draft' ? int(r, 66, 76) : int(r, 45, 70);
      const positions = shuffle(r, s.positions.map((p) => p.id)).slice(0, int(r, 1, Math.min(3, s.positions.length)));
      const at = ws + int(r, 8, 34) * DAY + int(r, 9, 17) * HOUR;
      const opp: Opportunity = {
        id: `o-${s.id}-${i}`,
        kind,
        sport: s.id,
        title: oppTitle(kind, team.name, s.name),
        org: kind === 'draft' ? leagues[leagues.length - 1].name : team.name,
        teamId: team.id,
        city: team.city,
        country: team.country,
        at,
        minRating,
        ageMin: kind === 'camp' ? 10 : 15,
        ageMax: kind === 'draft' ? 23 : kind === 'camp' ? 18 : 35,
        positions: kind === 'camp' ? [] : positions,
        spots: kind === 'draft' ? 12 : int(r, 1, 6),
        description: oppDescription(kind, team.name, s.name),
        coachId: coach.id,
      };
      opportunities.push(opp);
    });
    void leagueOwner;
  }

  // Player stores for the most-followed athletes.
  const stars = people
    .filter((p) => p.roles.includes('athlete'))
    .sort((a, b) => b.followers - a.followers)
    .slice(0, 8);
  for (const p of stars) {
    stores.push({
      id: `st-${p.id}`,
      name: `${p.name.split(' ')[0]}'s Locker`,
      kind: 'player',
      ownerId: p.id,
      sport: p.sport,
      colors: [p.avatar.jersey, '#14102E'],
    });
  }

  // Products for every store.
  const kindsList: { kind: ProductKind; name: string; price: [number, number]; sizes?: string[] }[] = [
    { kind: 'jersey', name: 'Home jersey', price: [25, 45], sizes: ['XS', 'S', 'M', 'L', 'XL'] },
    { kind: 'jersey', name: 'Away jersey', price: [25, 45], sizes: ['XS', 'S', 'M', 'L', 'XL'] },
    { kind: 'cap', name: 'Snapback cap', price: [12, 20] },
    { kind: 'hoodie', name: 'Team hoodie', price: [30, 50], sizes: ['S', 'M', 'L', 'XL'] },
    { kind: 'scarf', name: 'Supporter scarf', price: [8, 15] },
    { kind: 'ball', name: 'Signed ball', price: [20, 60] },
    { kind: 'bottle', name: 'Water bottle', price: [6, 12] },
    { kind: 'shorts', name: 'Training shorts', price: [15, 25], sizes: ['S', 'M', 'L', 'XL'] },
  ];
  for (const st of stores) {
    const chosen = shuffle(r, kindsList).slice(0, st.kind === 'player' ? 3 : 5);
    chosen.forEach((k, i) => {
      products.push({
        id: `${st.id}-pr${i}`,
        storeId: st.id,
        name: st.kind === 'player' ? `${k.name.replace('Team ', '').replace('Supporter ', '')} #${(people.find((p) => p.id === st.ownerId)?.avatar.number ?? 10)}` : k.name,
        kind: k.kind,
        price: int(r, k.price[0], k.price[1]),
        colors: st.colors,
        stock: int(r, 5, 80),
        sizes: k.sizes,
      });
    });
  }

  const sponsors: Sponsor[] = [
    { id: 'sp-volt', brand: 'Volt Energy', category: 'Sports drink', emoji: '⚡', color: '#C6FF3D', sport: 'all', minLevel: 3, minFollowers: 50, value: 150, deliverables: ['2 posts a month with the drink', 'Logo on your highlights'], description: 'Fuel for players who never stop. We back hungry young athletes with product and cash.' },
    { id: 'sp-stride', brand: 'Stride Footwear', category: 'Boots and shoes', emoji: '👟', color: '#FF7A1A', sport: 'all', minLevel: 6, minFollowers: 200, value: 400, deliverables: ['Wear Stride in games', '1 training video a month'], description: 'Free boots or shoes every season, plus a monthly payment.' },
    { id: 'sp-hoopcity', brand: 'HoopCity Courts', category: 'Basketball gear', emoji: '🏀', color: '#FF4F5E', sport: 'basketball', minLevel: 4, minFollowers: 100, value: 250, deliverables: ['Tag @hoopcity in 2 highlights a month'], description: 'Basketball gear for players who live on the court.' },
    { id: 'sp-pitchpro', brand: 'PitchPro', category: 'Football boots', emoji: '⚽', color: '#12C26B', sport: 'soccer', minLevel: 4, minFollowers: 100, value: 250, deliverables: ['Wear PitchPro boots', '1 post a month'], description: 'Boots and balls for the next generation of footballers.' },
    { id: 'sp-gridiron', brand: 'Gridiron Gear', category: 'Football equipment', emoji: '🏈', color: '#E8453C', sport: 'football', minLevel: 4, minFollowers: 100, value: 300, deliverables: ['Use Gridiron gloves in games'], description: 'Gloves, pads and cleats for every position.' },
    { id: 'sp-acezone', brand: 'AceZone', category: 'Rackets', emoji: '🎾', color: '#B5E61D', sport: 'tennis', minLevel: 4, minFollowers: 80, value: 220, deliverables: ['Play with an AceZone racket', '1 post a month'], description: 'Rackets and strings tuned for the modern game.' },
    { id: 'sp-spikeit', brand: 'SpikeIt', category: 'Volleyball', emoji: '🏐', color: '#2F80FF', sport: 'volleyball', minLevel: 4, minFollowers: 80, value: 200, deliverables: ['Wear SpikeIt knee pads', '1 highlight a month'], description: 'Pads, balls and shoes for the court and the sand.' },
    { id: 'sp-scrum', brand: 'Scrum Strong', category: 'Rugby kit', emoji: '🏉', color: '#8B3DFF', sport: 'rugby', minLevel: 4, minFollowers: 100, value: 280, deliverables: ['Wear Scrum Strong in training'], description: 'Tough kit for tough players.' },
    { id: 'sp-flexfit', brand: 'FlexFit Gym', category: 'Fitness', emoji: '🏋️', color: '#FF4FA3', sport: 'all', minLevel: 8, minFollowers: 500, value: 600, deliverables: ['Train at FlexFit 2× a week', 'Monthly progress post'], description: 'Free gym membership and coaching, plus monthly pay.' },
    { id: 'sp-mobipay', brand: 'MobiPay', category: 'Mobile money', emoji: '📱', color: '#00B8D9', sport: 'all', minLevel: 12, minFollowers: 2000, value: 1500, deliverables: ['Brand ambassador', '4 posts a month', 'Appear at 1 event'], description: 'Our yearly ambassador deal for top-ranked athletes.' },
  ];

  // Feed posts from the community.
  const posters = shuffle(r, people.filter((p) => p.roles.includes('athlete') || p.roles.includes('coach'))).slice(0, 36);
  const postTexts = [
    'New personal best in the sprint ladder today 🔥',
    'Game day! Who is coming out to watch?',
    'Two hours of shooting. The work doesn’t stop.',
    'Proud of the team tonight. Big win! 🏆',
    'Tryouts next week. Wish me luck 🙏',
    'Recovery day. Stretch, sleep, eat. Repeat.',
    'Coach had us running until sunset. Worth it.',
    'Just levelled up my card to Silver! ⬆️',
    'Working on my weaker side every single day.',
    'Shout-out to everyone who came to the game ❤️',
    'Looking for a team for next season. DMs open.',
    'Film study before the big one. Know your opponent.',
  ];
  const posts: Post[] = posters.map((p, i) => {
    const s = SPORT_BY_ID[p.sport];
    const coachPost = p.roles.includes('coach');
    return {
      id: `post-${i}`,
      authorId: p.id,
      at: hourNow - (i * 2 + int(r, 0, 2)) * HOUR - int(r, 0, 59) * 60_000,
      text: coachPost
        ? pick(r, [
            `Open training this Saturday for ${s.name.toLowerCase()} players. Bring your card.`,
            'Watched some great players this week. Keep posting your highlights!',
            `We have 2 spots open on the ${s.name.toLowerCase()} team. Apply through the app.`,
          ])
        : pick(r, postTexts),
      sport: p.sport,
      media: r() < 0.65 ? { kind: 'art', ref: `${s.id}|${int(r, 0, 3)}` } : undefined,
      likes: int(r, 3, 900),
      comments: [],
    };
  });

  return { people, teams, leagues, games, opportunities, stores, products, sponsors, posts };
}

function oppTitle(kind: OpportunityKind, team: string, sportName: string): string {
  switch (kind) {
    case 'tryout':
      return `${team} open tryout`;
    case 'club':
      return `Join ${team}`;
    case 'game':
      return `${team} need a player for Saturday`;
    case 'draft':
      return `${sportName} youth draft`;
    case 'camp':
      return `${sportName} skills camp`;
  }
}

function oppDescription(kind: OpportunityKind, team: string, sportName: string): string {
  switch (kind) {
    case 'tryout':
      return `${team} are holding open tryouts for the new season. Show us your skills in drills and a scrimmage. Bring water and your boots or shoes.`;
    case 'club':
      return `${team} are recruiting players for the season. Weekly training, league games and a coach who will help you grow.`;
    case 'game':
      return `We are one player short for this weekend's game. If you're free and in shape, apply and the coach will get back to you.`;
    case 'draft':
      return `The best young ${sportName.toLowerCase()} players, picked by league teams. Your card, stats and highlights are your application. Ages 23 and under.`;
    case 'camp':
      return `Three days of coaching for players of every level: skills, fitness and game sense. Open to beginners.`;
  }
}

export function scoreFor(sportId: SportId, r: () => number): [number, number] {
  switch (sportId) {
    case 'basketball': {
      // Basketball games can't end level: overtime decides them.
      const a = int(r, 58, 104);
      let b = int(r, 58, 104);
      if (a === b) b += int(r, 1, 6) * (r() < 0.5 ? 1 : -1);
      return [a, b];
    }
    case 'soccer':
      return [int(r, 0, 4), int(r, 0, 3)];
    case 'football':
      return [int(r, 0, 5) * 7 + int(r, 0, 2) * 3, int(r, 0, 5) * 7 + int(r, 0, 2) * 3];
    case 'tennis': {
      // Sets in a best-of-three match.
      const homeWins = r() < 0.5;
      const loser = int(r, 0, 1);
      return homeWins ? [2, loser] : [loser, 2];
    }
    case 'volleyball': {
      const homeWins = r() < 0.5;
      const loser = int(r, 0, 2);
      return homeWins ? [3, loser] : [loser, 3];
    }
    case 'rugby': {
      const side = () => {
        const tries = int(r, 0, 5);
        const conversions = int(r, 0, tries);
        const penalties = int(r, 0, 4);
        return tries * 5 + conversions * 2 + penalties * 3;
      };
      return [side(), side()];
    }
  }
}

/** Game length in minutes, for "live now". */
export function gameLength(sportId: SportId): number {
  return { basketball: 100, soccer: 105, football: 180, tennis: 120, volleyball: 100, rugby: 100 }[sportId];
}
