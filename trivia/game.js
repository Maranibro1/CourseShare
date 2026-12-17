// The rules of a QuizHive game, with no networking in it: who has joined,
// which question is showing, who answered what, and how points and XP add up.

export const LIMITS = {
  title: 60,
  topic: 40,
  name: 20,
  question: 200,
  option: 80,
  minOptions: 2,
  maxOptions: 4,
  maxQuestions: 100,
  minTime: 5,
  maxTime: 120,
  maxPlayers: 200,
};

/** Points for a correct answer: 1000 if instant, sliding to 500 at the buzzer. */
export function answerPoints(elapsedMs, limitMs) {
  const fraction = Math.min(Math.max(elapsedMs / limitMs, 0), 1);
  return Math.round(1000 * (1 - fraction / 2));
}

/** Bonus for answering several questions right in a row: +100 per extra, up to +500. */
export function streakBonus(streak) {
  return streak >= 2 ? Math.min((streak - 1) * 100, 500) : 0;
}

const PLACEMENT_XP = { 1: 150, 2: 100, 3: 50 };

/** XP for one finished game: turning up, each right answer, points, and a podium bonus. */
export function gameXp({ score, correct, rank }) {
  return 25 + correct * 10 + Math.floor(score / 20) + (PLACEMENT_XP[rank] ?? 0);
}

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Checks and tidies a trivia sent by a host. Returns { trivia } or { error }.
 */
export function validateTrivia(input) {
  if (!input || typeof input !== 'object') return { error: 'Send a trivia.' };
  const title = clean(input.title, LIMITS.title);
  const topic = clean(input.topic, LIMITS.topic);
  if (!title) return { error: 'Give your trivia a name.' };
  if (!topic) return { error: 'Give your trivia a topic.' };
  if (!Array.isArray(input.questions) || input.questions.length === 0) {
    return { error: 'Add at least one question.' };
  }
  if (input.questions.length > LIMITS.maxQuestions) {
    return { error: `A trivia can have up to ${LIMITS.maxQuestions} questions.` };
  }
  const questions = [];
  for (const [i, q] of input.questions.entries()) {
    const n = i + 1;
    const text = clean(q?.text, LIMITS.question);
    if (!text) return { error: `Question ${n} has no question.` };
    if (!Array.isArray(q.options)) return { error: `Question ${n} has no options.` };
    const options = q.options.map((o) => clean(o, LIMITS.option));
    if (options.length < LIMITS.minOptions || options.length > LIMITS.maxOptions) {
      return { error: `Question ${n} needs ${LIMITS.minOptions} to ${LIMITS.maxOptions} options.` };
    }
    if (options.some((o) => !o)) return { error: `Question ${n} has an empty option.` };
    const correct = Number(q.correct);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) {
      return { error: `Pick the right answer for question ${n}.` };
    }
    const time = Math.round(Number(q.time ?? 20));
    if (!Number.isFinite(time) || time < LIMITS.minTime || time > LIMITS.maxTime) {
      return { error: `Question ${n} needs a time between ${LIMITS.minTime} and ${LIMITS.maxTime} seconds.` };
    }
    questions.push({ text, options, correct, time });
  }
  return { trivia: { title, topic, questions } };
}

export class Game {
  constructor({ pin, hostToken, trivia, now = () => Date.now(), makeId }) {
    this.pin = pin;
    this.hostToken = hostToken;
    this.title = trivia.title;
    this.topic = trivia.topic;
    this.questions = trivia.questions;
    this.now = now;
    this.makeId = makeId;
    this.players = new Map(); // id -> player
    this.phase = 'lobby'; // lobby | question | reveal | final
    this.qIndex = -1;
    this.startedAt = 0;
    this.endsAt = 0;
    this.answers = new Map(); // playerId -> { choice, points, bonus, correct }
    this.lastActive = now();
  }

  touch() {
    this.lastActive = this.now();
  }

  get question() {
    return this.questions[this.qIndex];
  }

  get isLastQuestion() {
    return this.qIndex >= this.questions.length - 1;
  }

  join(rawName) {
    if (this.phase === 'final') return { error: 'This game has finished.' };
    const name = clean(rawName, LIMITS.name);
    if (!name) return { error: 'Type a nickname.' };
    if (this.players.size >= LIMITS.maxPlayers) return { error: 'This game is full.' };
    const taken = [...this.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase());
    if (taken) return { error: 'Someone already has that nickname. Try another.' };
    const player = {
      id: this.makeId(),
      token: this.makeId(),
      name,
      score: 0,
      streak: 0,
      correct: 0,
      xp: 0,
      joinedAt: this.now(),
    };
    this.players.set(player.id, player);
    this.touch();
    return { player };
  }

  playerByToken(token) {
    if (!token) return undefined;
    for (const p of this.players.values()) if (p.token === token) return p;
    return undefined;
  }

  kick(playerId) {
    const removed = this.players.delete(playerId);
    this.answers.delete(playerId);
    if (removed) this.touch();
    return removed;
  }

  start() {
    if (this.phase !== 'lobby') return { error: 'The game has already started.' };
    if (this.players.size === 0) return { error: 'Wait for at least one player to join.' };
    this.showQuestion(0);
    return { ok: true };
  }

  showQuestion(index) {
    this.qIndex = index;
    this.phase = 'question';
    this.answers = new Map();
    this.startedAt = this.now();
    this.endsAt = this.startedAt + this.question.time * 1000;
    this.touch();
  }

  answer(playerId, choice) {
    if (this.phase !== 'question') return { error: 'Answers are closed.' };
    const player = this.players.get(playerId);
    if (!player) return { error: 'You are not in this game.' };
    if (this.answers.has(playerId)) return { error: 'You have already answered.' };
    const c = Number(choice);
    if (!Number.isInteger(c) || c < 0 || c >= this.question.options.length) {
      return { error: 'Pick one of the options.' };
    }
    const at = this.now();
    if (at > this.endsAt) return { error: 'Time is up.' };
    const correct = c === this.question.correct;
    const points = correct ? answerPoints(at - this.startedAt, this.question.time * 1000) : 0;
    this.answers.set(playerId, { choice: c, correct, points, bonus: 0 });
    this.touch();
    return { ok: true };
  }

  allAnswered() {
    return this.players.size > 0 && [...this.players.keys()].every((id) => this.answers.has(id));
  }

  /** Closes the question and adds up the scores. */
  reveal() {
    if (this.phase !== 'question') return { error: 'There is no question to reveal.' };
    for (const player of this.players.values()) {
      const a = this.answers.get(player.id);
      if (a?.correct) {
        player.streak += 1;
        player.correct += 1;
        a.bonus = streakBonus(player.streak);
        player.score += a.points + a.bonus;
      } else {
        player.streak = 0;
      }
    }
    this.phase = 'reveal';
    this.touch();
    return { ok: true };
  }

  next() {
    if (this.phase !== 'reveal') return { error: 'Reveal the answer first.' };
    if (this.isLastQuestion) return this.finish();
    this.showQuestion(this.qIndex + 1);
    return { ok: true };
  }

  finish() {
    if (this.phase === 'question') this.reveal();
    for (const entry of this.leaderboard()) {
      const player = this.players.get(entry.id);
      player.xp = gameXp({ score: player.score, correct: player.correct, rank: entry.rank });
    }
    this.phase = 'final';
    this.touch();
    return { ok: true };
  }

  /** Everyone, best first. Players on the same score share a rank. */
  leaderboard() {
    const sorted = [...this.players.values()].sort(
      (a, b) => b.score - a.score || a.joinedAt - b.joinedAt,
    );
    let rank = 0;
    let lastScore = null;
    return sorted.map((p, i) => {
      if (p.score !== lastScore) {
        rank = i + 1;
        lastScore = p.score;
      }
      return { id: p.id, name: p.name, score: p.score, correct: p.correct, streak: p.streak, xp: p.xp, rank };
    });
  }

  answerCounts() {
    const counts = this.question.options.map(() => 0);
    for (const a of this.answers.values()) counts[a.choice] += 1;
    return counts;
  }

  /** What the host's screen shows. */
  hostView(connected) {
    const view = {
      role: 'host',
      pin: this.pin,
      title: this.title,
      topic: this.topic,
      phase: this.phase,
      qIndex: this.qIndex,
      total: this.questions.length,
      serverNow: this.now(),
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        connected: connected.has(p.id),
      })),
    };
    if (this.phase === 'question' || this.phase === 'reveal') {
      const q = this.question;
      view.question = { text: q.text, options: q.options, time: q.time };
      view.endsAt = this.endsAt;
      view.answered = this.answers.size;
    }
    if (this.phase === 'reveal') {
      view.question.correct = this.question.correct;
      view.counts = this.answerCounts();
      view.leaderboard = this.leaderboard().slice(0, 5);
      view.isLast = this.isLastQuestion;
    }
    if (this.phase === 'final') view.leaderboard = this.leaderboard();
    return view;
  }

  /** What one player's phone shows. */
  playerView(playerId) {
    const player = this.players.get(playerId);
    if (!player) return { role: 'player', phase: 'kicked' };
    const board = this.leaderboard();
    const mine = board.find((e) => e.id === playerId);
    const view = {
      role: 'player',
      pin: this.pin,
      title: this.title,
      topic: this.topic,
      phase: this.phase,
      qIndex: this.qIndex,
      total: this.questions.length,
      serverNow: this.now(),
      playerCount: this.players.size,
      me: { id: player.id, name: player.name, score: player.score, streak: player.streak, rank: mine.rank },
    };
    if (this.phase === 'question' || this.phase === 'reveal') {
      const q = this.question;
      view.question = { text: q.text, options: q.options, time: q.time };
      view.endsAt = this.endsAt;
      const a = this.answers.get(playerId);
      view.myAnswer = a ? a.choice : null;
    }
    if (this.phase === 'reveal') {
      const a = this.answers.get(playerId);
      view.question.correct = this.question.correct;
      view.result = {
        answered: Boolean(a),
        correct: Boolean(a?.correct),
        points: a?.points ?? 0,
        bonus: a?.bonus ?? 0,
      };
    }
    if (this.phase === 'final') {
      view.leaderboard = board;
      view.me.xp = player.xp;
      view.me.correct = player.correct;
    }
    return view;
  }
}
