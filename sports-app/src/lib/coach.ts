import Anthropic from '@anthropic-ai/sdk';
import { DRILLS, drillsFor } from '../data/drills';
import { ATTRS, SPORTS, SPORT_BY_ID, positionName } from '../data/sports';
import { GOALS, dayKey } from './plan';
import { levelFromXp, overall, ageFrom } from './progress';
import type { Data } from './store';

export interface CoachContext {
  data: Data;
}

function weakest(d: Data) {
  return [...ATTRS].sort((a, b) => d.attrs[a.key] - d.attrs[b.key])[0];
}

function profileSummary(d: Data): string {
  const p = d.profile!;
  const s = SPORT_BY_ID[p.sport];
  const attrs = ATTRS.map((a) => `${a.name} ${Math.floor(d.attrs[a.key])}`).join(', ');
  const today = d.plan?.days.find((x) => x.date === dayKey(new Date()));
  return [
    `Name: ${p.name}`,
    `Age: ${ageFrom(p.birthDate)}`,
    `Sport: ${s.name}, position ${positionName(p.sport, p.position)}`,
    `Experience: ${p.experience}`,
    `Goal: ${GOALS.find((g) => g.id === p.goal)?.name}`,
    `Trains ${p.daysPerWeek} days a week`,
    `Overall rating ${overall(d.attrs, p.sport)}, level ${levelFromXp(d.xp)}`,
    `Attributes: ${attrs}`,
    `Height ${p.heightCm} cm, weight ${p.weightKg} kg, dominant side ${p.dominant}`,
    `Games logged: ${d.gameLogs.length}. Workouts done: ${d.workouts.length}. Streak: ${d.streak.count} days.`,
    today ? `Today's plan: ${today.rest ? 'rest day' : today.drills.map((id) => DRILLS.find((x) => x.id === id)?.name).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const SYSTEM = `You are the AI coach inside Sports App, a training app for young and beginner athletes in ${SPORTS.map((s) => s.name.toLowerCase()).join(', ')}.
Talk like an encouraging, practical coach. Keep answers short: 2 to 6 sentences or a short list, in plain words a teenager understands.
Give specific drills, sets, reps and cues. When it helps, suggest drills from the app's library by their exact name.
Safety: you are not a doctor. For pain, injury, dizziness, chest pain or eating problems, tell them to stop and see a medical professional or a trusted adult. Never recommend supplements, weight-cutting or anything risky for under-18s.
Stay on sport, training, recovery, nutrition basics, mindset and getting scouted. Politely steer other topics back to sport.`;

/** Answers with Claude when the athlete has added their own API key in Settings. */
export async function askClaude(d: Data, question: string, onText: (t: string) => void): Promise<string> {
  const client = new Anthropic({ apiKey: d.settings.claudeKey, dangerouslyAllowBrowser: true });
  const library = drillsFor(d.profile!.sport)
    .map((x) => x.name)
    .join(', ');
  const history = d.coachChat.slice(-12).map((m) => ({ role: m.role, content: m.text }) as Anthropic.MessageParam);
  // The API needs the conversation to start with the athlete.
  while (history.length && history[0].role !== 'user') history.shift();
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 2048,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: `${SYSTEM}\n\nDrill library: ${library}\n\nAthlete profile:\n${profileSummary(d)}`,
    messages: [...history, { role: 'user', content: question }],
  });
  let text = '';
  stream.on('text', (delta) => {
    text += delta;
    onText(text);
  });
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') {
    return "I can't help with that one. Ask me about training, games or recovery!";
  }
  return text.trim() || 'Sorry, I had nothing to say there. Try asking another way.';
}

/**
 * One request that should come back as JSON (assessments, game set-up). Returns the raw text;
 * callers parse and validate it. Uses the account's own key from Settings.
 */
export async function askClaudeText(apiKey: string, system: string, prompt: string): Promise<string> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 2048,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: prompt }],
  });
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') throw new Error('refused');
  return final.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
}

export function claudeErrorText(e: unknown): string {
  if (e instanceof Error && e.message === 'refused') return 'Claude declined that request. Try rewording it.';
  if (e instanceof Anthropic.AuthenticationError) return 'Your Claude API key was not accepted. Check it in Settings.';
  if (e instanceof Anthropic.RateLimitError) return 'Claude is busy right now. Try again in a minute.';
  if (e instanceof Anthropic.APIConnectionError) return 'No connection to Claude. I answered with the built-in coach instead.';
  if (e instanceof Anthropic.APIError) return `Claude returned an error (${e.status ?? 'unknown'}).`;
  return 'Something went wrong reaching Claude.';
}

interface Topic {
  test: RegExp;
  answer: (d: Data) => string;
}

const TOPICS: Topic[] = [
  {
    test: /injur|pain|hurt|sprain|ache|sore knee|ankle|concussion|dizzy|chest/,
    answer: () =>
      'If something hurts, stop training that area today. Sharp pain, swelling, dizziness or a knock to the head mean you should see a doctor or physio and tell a coach or parent. For normal muscle soreness: easy movement, the Recovery stretch, water and sleep usually help within a couple of days.',
  },
  {
    test: /fast|speed|quick|sprint|explosive/,
    answer: (d) =>
      `Speed comes from power and good mechanics. Twice a week do the Sprint ladder and Plyometric power (fully rested, quality over quantity). Cues: drive your arms hip to chin, stay on the balls of your feet, push the ground back. Your Speed is ${Math.floor(d.attrs.spd)}, and every session moves it up.`,
  },
  {
    test: /strong|strength|muscle|power|gym|weights/,
    answer: () =>
      'Build strength with Bodyweight strength 2–3 times a week and the Core circuit on other days. Master push-ups, squats and lunges with perfect form before adding weight. Eat enough protein (eggs, beans, milk, chicken, fish) and sleep 8–10 hours: that’s when muscle is built.',
  },
  {
    test: /stamina|tired|endurance|fitness|cardio|breath|conditioning|run/,
    answer: () =>
      'For stamina, do the Interval run twice a week: 6 rounds of 1 minute fast, 90 seconds easy. Add one longer easy jog of 20–30 minutes where you can still talk. Fitness builds in about 3–4 weeks, so stay consistent.',
  },
  {
    test: /eat|food|diet|nutrition|meal|protein|drink|water|hydrat/,
    answer: () =>
      'Eat real meals: a carb (rice, ugali, pasta, bread, potatoes), a protein (eggs, beans, meat, fish) and fruit or vegetables. Eat 2–3 hours before training, and a snack plus water within an hour after. Drink water through the day; your pee should be pale yellow. No supplements needed at your stage.',
  },
  {
    test: /sleep|rest|recover|day off/,
    answer: () =>
      'Recovery is training too. Teens should aim for 8–10 hours of sleep. On rest days do the Recovery stretch and some light movement. If you feel worn out for several days, take an extra rest day: you get stronger while you recover, not while you train.',
  },
  {
    test: /nervous|anxious|pressure|confiden|mindset|scared|motivat/,
    answer: () =>
      'Nerves mean you care. Before games: a routine (same warm-up, same music), slow breathing (in 4, hold 4, out 6) and one simple focus, like "first touch clean" or "talk on defence". After mistakes, use a reset word and go to the next play. Confidence comes from preparation, so trust your training.',
  },
  {
    test: /tryout|scout|discover|recruit|get noticed|college|draft|club/,
    answer: (d) =>
      `To get noticed: 1) keep your card up to date with a clear photo, 2) post 2–3 short highlights of your best skills, 3) log your games so your stats grow, 4) apply to tryouts in the Play tab. Coaches look at your rating (${overall(d.attrs, d.profile!.sport)} now), your level and how often you train.`,
  },
  {
    test: /plan|schedule|week|today|what should i do|workout/,
    answer: (d) => {
      const today = d.plan?.days.find((x) => x.date === dayKey(new Date()));
      if (!today) return 'Open the Train tab: your 7-day plan is there. Tap a day to see its drills.';
      if (today.rest) return 'Today is a recovery day. Do the Recovery stretch and get good sleep. Tomorrow you go again!';
      const names = today.drills.map((id) => DRILLS.find((x) => x.id === id)?.name).filter(Boolean);
      return `Today: ${names.join(', ')}. Start with the warm-up, give full effort on the main drill, and finish strong. Each drill you complete earns XP and boosts your card.`;
    },
  },
  {
    test: /weak|improve|better|get good|level up/,
    answer: (d) => {
      const w = weakest(d);
      const drill = drillsFor(d.profile!.sport).sort((a, b) => (b.gains[w.key] ?? 0) - (a.gains[w.key] ?? 0))[0];
      return `Your lowest attribute is ${w.name} (${Math.floor(d.attrs[w.key])}). Add ${drill.name} to your week: it trains ${w.name} the most. Improving your weakest area raises your overall rating fastest.`;
    },
  },
];

const SPORT_TIPS: Record<string, { test: RegExp; tip: string }[]> = {
  basketball: [
    { test: /shoot|shot|three|jumper|free throw/, tip: 'Shooting: start close (Form shooting), elbow under the ball, follow through and hold it. Make 10 from each spot before you move back. Track your free throws out of 10 every day.' },
    { test: /dribbl|handl|crossover/, tip: 'Ball handling: 10 minutes of the Ball-handling series daily, eyes up. Dribble hard and low. Use your weak hand twice as much as your strong hand.' },
    { test: /defen|guard/, tip: 'Defence: stay low, never cross your feet, and keep a hand up. Do the Defensive slides drill and watch the opponent’s hips, not the ball.' },
  ],
  soccer: [
    { test: /shoot|finish|goal|strike/, tip: 'Finishing: lock your ankle, strike through the middle of the ball, and pick a corner early. Do Finishing practice with both feet; placement beats power.' },
    { test: /dribbl|skill|touch|control/, tip: 'Close control: First-touch wall passes and Dribble gates. Use small touches near defenders and both feet. Juggling builds touch too.' },
    { test: /pass/, tip: 'Passing: plant foot next to the ball, pointing at your target, and strike with the inside of the foot. Scan before you receive so you already know your next pass.' },
  ],
  football: [
    { test: /throw|qb|quarterback|pass/, tip: 'Throwing: quick drops, eyes downfield, step toward the target and release high. Quarterback drops and throws builds footwork and accuracy.' },
    { test: /catch|route|receiver/, tip: 'Receiving: sell the vertical stem, drop your hips into the cut, catch with your hands (diamond for high balls), tuck it away. Practice Route running.' },
    { test: /tackl/, tip: 'Tackling: head up and to the side, shoot your hips, wrap and drive with your legs. Never lead with your head. Practise Tackling form without contact first.' },
  ],
  tennis: [
    { test: /serve/, tip: 'Serve: the same toss every time, slightly in front. Reach up and hit at full extension. Practise Serve targets and track your hits out of 40.' },
    { test: /forehand|backhand|stroke|swing/, tip: 'Groundstrokes: turn your shoulders early, contact in front, finish over the shoulder. Shadow swings with a split step build good habits fast.' },
    { test: /move|footwork/, tip: 'Footwork: split step as the opponent hits, small steps near the ball. Court movement drills twice a week.' },
  ],
  volleyball: [
    { test: /pass|dig|receive/, tip: 'Passing: flat platform, thumbs together, arms straight. Move your feet so the ball comes to your midline. Forearm passing against a wall builds consistency.' },
    { test: /spike|hit|attack|jump/, tip: 'Attacking: a 4-step approach with the last two steps quick, a big double-arm swing, and contact at the top of your reach. Spike approach drills plus Plyometric power raise your jump.' },
    { test: /serve/, tip: 'Serving: consistent toss, firm hand, hit the centre of the ball. Aim at zones 1 and 5 in Serving practice.' },
  ],
  rugby: [
    { test: /pass/, tip: 'Passing: hands up as a target, pass backwards or flat with a spin, follow through to the receiver. Passing on the run, both sides.' },
    { test: /tackl/, tip: 'Tackling: aim at the waist, cheek to cheek, ring-of-steel wrap and drive with your legs. Stay below the shoulders: high tackles are penalised.' },
    { test: /fit|condition|stamina/, tip: 'Rugby fitness: Rugby conditioning with up-downs and sprints, twice a week. Getting off the ground quickly is a game skill.' },
  ],
};

/** The built-in coach: works offline, with sport-specific advice from the athlete's profile. */
export function localCoach(d: Data, question: string): string {
  const q = question.toLowerCase();
  const p = d.profile!;
  const sportTips = SPORT_TIPS[p.sport] ?? [];
  for (const t of sportTips) if (t.test.test(q)) return t.tip;
  for (const t of TOPICS) if (t.test.test(q)) return t.answer(d);
  if (/\b(hi|hello|hey|yo|jambo|habari)\b/.test(q)) {
    return `Hey ${p.name.split(' ')[0]}! Ask me about drills, getting faster, shooting, nutrition, sleep, nerves, tryouts or today’s plan.`;
  }
  const w = weakest(d);
  return `Good question. A simple rule: train your weakest area, master the basics, and stay consistent. Right now your lowest attribute is ${w.name} (${Math.floor(d.attrs[w.key])}). Try asking me “how do I get faster?”, “how do I improve my ${SPORT_BY_ID[p.sport].name.toLowerCase()} skills?” or “what should I eat before a game?”.`;
}

export const SUGGESTIONS = [
  'What should I do today?',
  'How do I get faster?',
  'How do I get noticed by scouts?',
  'What should I eat before a game?',
  'How do I deal with nerves?',
  'What is my weakest area?',
];
