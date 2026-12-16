// QuizHive server: serves the web app, keeps games in memory, and pushes
// each screen's state live over Server-Sent Events.

import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { Game, validateTrivia } from './game.js';
import { LIBRARY } from './library.js';

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const IDLE_LIMIT_MS = 3 * 60 * 60 * 1000; // forget games nobody has touched for 3 hours
const REVEAL_PAUSE_MS = 600; // short beat after the last answer before the reveal

const games = new Map(); // pin -> { game, clients: Set, timer }

const makeId = () => randomBytes(12).toString('base64url');

function newPin() {
  for (;;) {
    const pin = String(randomInt(100000, 1000000));
    if (!games.has(pin)) return pin;
  }
}

// ---- live updates -------------------------------------------------------

function connectedPlayers(entry) {
  const ids = new Set();
  for (const c of entry.clients) if (c.playerId) ids.add(c.playerId);
  return ids;
}

function viewFor(entry, client) {
  return client.role === 'host'
    ? entry.game.hostView(connectedPlayers(entry))
    : entry.game.playerView(client.playerId);
}

function send(client, view) {
  client.res.write(`data: ${JSON.stringify(view)}\n\n`);
}

function broadcast(entry) {
  for (const client of entry.clients) send(client, viewFor(entry, client));
}

function clearTimer(entry) {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
}

/** While a question is open, close it at the buzzer. */
function scheduleReveal(entry) {
  clearTimer(entry);
  const { game } = entry;
  if (game.phase !== 'question') return;
  entry.timer = setTimeout(() => {
    entry.timer = null;
    if (game.phase === 'question') {
      game.reveal();
      broadcast(entry);
    }
  }, Math.max(game.endsAt - Date.now(), 0) + 150);
}

function revealSoonIfAllAnswered(entry) {
  if (!entry.game.allAnswered()) return;
  clearTimer(entry);
  entry.timer = setTimeout(() => {
    entry.timer = null;
    if (entry.game.phase === 'question') {
      entry.game.reveal();
      broadcast(entry);
    }
  }, REVEAL_PAUSE_MS);
}

// ---- http helpers -------------------------------------------------------

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req, limit = 256 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('That is too much to send at once.'), { status: 413 });
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('That request was not valid JSON.'), { status: 400 });
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

async function serveStatic(req, res, pathname) {
  let file = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC_DIR)) return json(res, 400, { error: 'Bad path.' });
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    file = path.join(PUBLIC_DIR, 'index.html'); // the app handles its own screens
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    json(res, 404, { error: 'Not found.' });
  }
}

/** Addresses other devices on the same Wi-Fi can use to reach this server. */
function lanUrls() {
  const urls = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) urls.push(`http://${net.address}:${PORT}`);
    }
  }
  return urls;
}

// ---- routes -------------------------------------------------------------

function findGame(res, pin) {
  const entry = games.get(pin);
  if (!entry) json(res, 404, { error: 'No game with that PIN. Check the number and try again.' });
  return entry;
}

function requireHost(res, entry, token) {
  if (token && token === entry.game.hostToken) return true;
  json(res, 403, { error: 'Only the host can do that.' });
  return false;
}

function openStream(req, res, entry, url) {
  const token = url.searchParams.get('token');
  const { game } = entry;
  let client;
  if (token && token === game.hostToken) {
    client = { res, role: 'host' };
  } else {
    const player = game.playerByToken(token);
    if (!player) return json(res, 403, { error: 'Join the game first.' });
    client = { res, role: 'player', playerId: player.id };
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  entry.clients.add(client);
  game.touch();
  broadcast(entry); // shows the host who is online
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(ping);
    entry.clients.delete(client);
    broadcast(entry);
  });
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const method = req.method;

  if (method === 'GET' && parts[1] === 'health') return json(res, 200, { ok: true });
  if (method === 'GET' && parts[1] === 'library') return json(res, 200, { trivias: LIBRARY });
  if (method === 'GET' && parts[1] === 'info') {
    // Only for hosting from your own computer: online, visitors get nothing.
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    return json(res, 200, { lanUrls: local ? lanUrls() : [] });
  }

  if (method === 'GET' && parts[1] === 'qr') {
    const data = String(url.searchParams.get('data') ?? '').slice(0, 500);
    if (!data) return json(res, 400, { error: 'Nothing to encode.' });
    const svg = await QRCode.toString(data, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111111', light: '#ffffff' },
    });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' });
    return res.end(svg);
  }

  if (parts[1] !== 'games') return json(res, 404, { error: 'Not found.' });

  // POST /api/games  -> host a new game
  if (method === 'POST' && parts.length === 2) {
    const { trivia, error } = validateTrivia(await readJson(req));
    if (error) return json(res, 400, { error });
    const pin = newPin();
    const game = new Game({ pin, hostToken: makeId(), trivia, makeId });
    games.set(pin, { game, clients: new Set(), timer: null });
    return json(res, 201, { pin, hostToken: game.hostToken });
  }

  const pin = parts[2];
  const action = parts[3];
  const entry = findGame(res, pin);
  if (!entry) return;
  const { game } = entry;

  if (method === 'GET' && !action) {
    return json(res, 200, { pin, title: game.title, topic: game.topic, phase: game.phase });
  }
  if (method === 'GET' && action === 'stream') return openStream(req, res, entry, url);
  if (method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });

  const body = await readJson(req);
  let result;
  switch (action) {
    case 'join': {
      const joined = game.join(body.name);
      if (joined.error) return json(res, 400, { error: joined.error });
      broadcast(entry);
      return json(res, 201, { playerId: joined.player.id, token: joined.player.token, name: joined.player.name });
    }
    case 'answer': {
      const player = game.playerByToken(body.token);
      if (!player) return json(res, 403, { error: 'You are not in this game.' });
      result = game.answer(player.id, body.choice);
      if (!result.error) revealSoonIfAllAnswered(entry);
      break;
    }
    case 'start':
    case 'reveal':
    case 'next':
    case 'end':
    case 'kick': {
      if (!requireHost(res, entry, body.token)) return;
      if (action === 'start') result = game.start();
      if (action === 'reveal') result = game.reveal();
      if (action === 'next') result = game.next();
      if (action === 'end') result = game.finish();
      if (action === 'kick') result = game.kick(body.playerId) ? { ok: true } : { error: 'No such player.' };
      if (result.error) break;
      if (game.phase === 'question') {
        scheduleReveal(entry);
        revealSoonIfAllAnswered(entry); // e.g. the one player still thinking was removed
      } else clearTimer(entry);
      break;
    }
    default:
      return json(res, 404, { error: 'Not found.' });
  }
  if (result.error) return json(res, 400, { error: result.error });
  broadcast(entry);
  return json(res, 200, { ok: true });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
    return await serveStatic(req, res, url.pathname);
  } catch (err) {
    if (!res.headersSent) json(res, err.status ?? 500, { error: err.status ? err.message : 'Something went wrong.' });
    if (!err.status) console.error(err);
  }
});

// Forget games that have sat idle for a long time.
setInterval(() => {
  const cutoff = Date.now() - IDLE_LIMIT_MS;
  for (const [pin, entry] of games) {
    if (entry.game.lastActive < cutoff) {
      clearTimer(entry);
      for (const c of entry.clients) c.res.end();
      games.delete(pin);
    }
  }
}, 10 * 60 * 1000).unref();

server.listen(PORT, () => {
  console.log(`QuizHive is running at http://localhost:${PORT}`);
  for (const u of lanUrls()) console.log(`  on your Wi-Fi: ${u}`);
});
