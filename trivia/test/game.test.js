import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, answerPoints, streakBonus, gameXp, validateTrivia } from '../game.js';
import { LIBRARY } from '../library.js';

function setup(questions = 2) {
  let clock = 1_000_000;
  let n = 0;
  const trivia = {
    title: 'Test',
    topic: 'Testing',
    questions: Array.from({ length: questions }, (_, i) => ({ text: `Q${i}`, options: ['a', 'b', 'c'], correct: 1, time: 10 })),
  };
  const game = new Game({ pin: '123456', hostToken: 'host', trivia, now: () => clock, makeId: () => `id${n++}` });
  return { game, tick: (ms) => (clock += ms) };
}

test('fast right answers score more, down to 500 at the buzzer', () => {
  assert.equal(answerPoints(0, 10000), 1000);
  assert.equal(answerPoints(5000, 10000), 750);
  assert.equal(answerPoints(10000, 10000), 500);
  assert.equal(answerPoints(20000, 10000), 500);
});

test('streak bonus starts on the second right answer in a row and caps at 500', () => {
  assert.deepEqual([1, 2, 3, 6, 10].map(streakBonus), [0, 100, 200, 500, 500]);
});

test('XP rewards playing, right answers, points and the podium', () => {
  assert.equal(gameXp({ score: 0, correct: 0, rank: 5 }), 25);
  assert.equal(gameXp({ score: 2000, correct: 2, rank: 1 }), 25 + 20 + 100 + 150);
});

test('a full game: answers, streaks, ranks and XP', () => {
  const { game, tick } = setup(2);
  const ann = game.join('Ann').player;
  const bob = game.join('Bob').player;
  assert.equal(game.join('ann').error, 'Someone already has that nickname. Try another.');
  assert.ok(game.start().ok);

  game.answer(ann.id, 1); // instant, right
  tick(5000);
  game.answer(bob.id, 0); // wrong
  assert.equal(game.answer(bob.id, 1).error, 'You have already answered.');
  assert.ok(game.allAnswered());
  game.reveal();
  assert.equal(ann.score, 1000);
  assert.equal(bob.score, 0);
  assert.deepEqual(game.hostView(new Set()).counts, [1, 1, 0]);

  game.next();
  tick(5000);
  game.answer(ann.id, 1); // half time, right, streak 2
  game.answer(bob.id, 1);
  game.reveal();
  assert.equal(ann.score, 1000 + 750 + 100);
  assert.equal(bob.score, 750);

  game.next(); // last question -> final
  assert.equal(game.phase, 'final');
  const board = game.leaderboard();
  assert.deepEqual(board.map((e) => [e.name, e.rank]), [['Ann', 1], ['Bob', 2]]);
  assert.equal(ann.xp, gameXp({ score: 1850, correct: 2, rank: 1 }));
  assert.equal(game.playerView(bob.id).me.xp, bob.xp);
});

test('answers after the buzzer are refused', () => {
  const { game, tick } = setup(1);
  const ann = game.join('Ann').player;
  game.start();
  tick(10001);
  assert.equal(game.answer(ann.id, 1).error, 'Time is up.');
});

test('players never see the right answer before the reveal', () => {
  const { game } = setup(1);
  const ann = game.join('Ann').player;
  game.start();
  assert.equal(game.playerView(ann.id).question.correct, undefined);
  assert.equal(game.hostView(new Set()).question.correct, undefined);
  game.reveal();
  assert.equal(game.playerView(ann.id).question.correct, 1);
});

test('tied scores share a rank', () => {
  const { game } = setup(1);
  game.join('A');
  game.join('B');
  game.join('C');
  game.start();
  game.reveal();
  assert.deepEqual(game.leaderboard().map((e) => e.rank), [1, 1, 1]);
});

test('trivia checks catch missing parts', () => {
  assert.match(validateTrivia({ title: '', topic: 'x', questions: [] }).error, /name/);
  assert.match(validateTrivia({ title: 'x', topic: 'x', questions: [] }).error, /at least one/);
  const bad = { title: 'x', topic: 'x', questions: [{ text: 'q', options: ['a'], correct: 0 }] };
  assert.match(validateTrivia(bad).error, /2 to 4 options/);
  const noRight = { title: 'x', topic: 'x', questions: [{ text: 'q', options: ['a', 'b'], correct: 5 }] };
  assert.match(validateTrivia(noRight).error, /right answer/);
});

test('every ready-made trivia is valid', () => {
  for (const t of LIBRARY) assert.ok(validateTrivia(t).trivia, t.title);
});
