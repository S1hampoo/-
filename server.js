// Ball-drop signage server
// Web players (mobile) -> emit 'drop' -> server assigns slot/color, enforces cooldown
// -> emit 'BallDrop' -> Unreal (SocketIOClient-Unreal) spawns the ball.
// Back the other way: Unreal -> emit a sound cue -> server -> 'cue' -> every phone plays it.

const path = require('path');
const os = require('os');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const COOLDOWN_MS = Number(process.env.COOLDOWN_MS || 800); // per-player anti-spam
const SPAWN_X_RANGE = 10; // x maps to [-SPAWN_X_RANGE, +SPAWN_X_RANGE] (matches BP Random Float)

// Generation cycle: LIVE (crowd builds the creature) -> RESULT (cards + gallery) -> next gen.
const GEN_LIVE_MS = Number(process.env.GEN_LIVE_MS || 60000);
const GEN_RESULT_MS = Number(process.env.GEN_RESULT_MS || 25000);
const PAIR_WINDOW_MS = 3000; // drops this close in time and x count as a "pair hit"
const PAIR_DX = 2.0;
const GALLERY_MAX = 12; // generations kept in the in-memory gallery

// Up to 10 player slots, each bound to one Unreal event (Player{n}_BallDrop).
// Color is baked per-event on the Unreal side; `color` here just themes the phone UI,
// so it MUST match the ball color Unreal already assigns to that event.
// Palette read off 준혁's Player0..Player9 swatch sheet — the ball and its reaction
// background carry the same color, so the phone can wear it as its accent.
const SLOTS = [
  { id: 'P0', color: '#7EDD00', event: 'Player0_BallDrop' }, // lime
  { id: 'P1', color: '#FEE002', event: 'Player1_BallDrop' }, // yellow
  { id: 'P2', color: '#FC016E', event: 'Player2_BallDrop' }, // pink
  { id: 'P3', color: '#1BB5FE', event: 'Player3_BallDrop' }, // sky
  { id: 'P4', color: '#FF8500', event: 'Player4_BallDrop' }, // orange
  { id: 'P5', color: '#00BEAD', event: 'Player5_BallDrop' }, // teal
  { id: 'P6', color: '#8421DF', event: 'Player6_BallDrop' }, // purple
  { id: 'P7', color: '#315F97', event: 'Player7_BallDrop' }, // slate
  { id: 'P8', color: '#FC0110', event: 'Player8_BallDrop' }, // red
  { id: 'P9', color: '#01B138', event: 'Player9_BallDrop' }, // green
];

// Sound cues Unreal fires at the phones — the names are 준혁's blueprint variables verbatim.
// Effect_n on collision, the four seasons on a season change, Background to (re)start the loop.
const EFFECT_CUES = ['Effect_1', 'Effect_2', 'Effect_3', 'Effect_4', 'Effect_5', 'Effect_6', 'Effect_7'];
const CUE_NAMES = ['Background', ...EFFECT_CUES, 'Spring', 'Summer', 'Fall', 'Winter'];
// 'Collision' isn't a file — it's the shorthand Unreal sends to get one of the seven at random,
// picked here so every phone plays the *same* one (picking per-phone would stack 7 sounds on one hit).
const CUE_BY_LOWER = new Map([...CUE_NAMES, 'Collision'].map((n) => [n.toLowerCase(), n]));
const CUE_MIN_GAP_MS = 60; // a stuck OnHit must not machine-gun every phone

let lastEffect = '';

function pickEffect() {
  // never the same one twice in a row — a repeat reads as a stuck sound, not as randomness
  let pick = lastEffect;
  while (pick === lastEffect) pick = EFFECT_CUES[Math.floor(Math.random() * EFFECT_CUES.length)];
  lastEffect = pick;
  return pick;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return {
    r: Number((((n >> 16) & 255) / 255).toFixed(3)),
    g: Number((((n >> 8) & 255) / 255).toFixed(3)),
    b: Number(((n & 255) / 255).toFixed(3)),
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Slot occupancy: slotId -> socket.id (or null). Unreal never takes a slot.
const occupancy = new Map(SLOTS.map((s) => [s.id, null]));
const lastDrop = new Map(); // slotId -> timestamp

function takeSlot(socketId) {
  for (const slot of SLOTS) {
    if (occupancy.get(slot.id) === null) {
      occupancy.set(slot.id, socketId);
      return slot;
    }
  }
  return null;
}

function freeSlot(socketId) {
  for (const [id, owner] of occupancy) {
    if (owner === socketId) occupancy.set(id, null);
  }
}

function playerCount() {
  return [...occupancy.values()].filter(Boolean).length;
}

// capacity travels with every count so the phone never hardcodes the slot total
function playersPayload() {
  return { count: playerCount(), capacity: SLOTS.length };
}

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

// Render health check + wake-up ping target (free tier sleeps when idle).
// `clients` counts every socket (players + Unreal): players 0 / clients 1 => Unreal is on.
app.get('/health', (req, res) => {
  res.json({ ok: true, players: playerCount(), clients: io.engine.clientsCount });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  // Tight heartbeat: locked/backgrounded phones must free their slot fast
  // (slots are finite; socket.io defaults would keep a dead connection ~45s).
  pingInterval: 10000,
  pingTimeout: 8000,
});

// FIFO of socket.ids waiting for a slot while all of them are taken.
const waiting = [];

// --- generation state ---
let gen = 1;
let phase = 'live'; // 'live' | 'result'
let phaseEndsAt = 0;
let genDrops = []; // {slotId, color, x, force, t} for the running generation
let seeds = []; // [{color}] carried into the current LIVE from gallery reactions
let nextSeeds = []; // reactions collected during RESULT, applied to the next LIVE
const gallery = []; // archived generations, newest first

function findSocketBySlot(slotId) {
  for (const [, s] of io.sockets.sockets) {
    if (s.data.slot && s.data.slot.id === slotId) return s;
  }
  return null;
}

function phasePayload() {
  return {
    phase,
    gen,
    endsAt: phaseEndsAt,
    duration: phase === 'live' ? GEN_LIVE_MS : GEN_RESULT_MS,
    seeds: seeds.length,
  };
}

function publicGallery() {
  return gallery.map((e) => ({
    gen: e.gen,
    total: e.total,
    players: e.players.length,
    dropsSample: e.drops.slice(0, 30).map((d) => ({ x: d.x, c: d.color })),
    cards: e.cards.map((c) => ({ slotId: c.slotId, color: c.color, deco: c.deco })),
  }));
}

function startLive() {
  phase = 'live';
  seeds = nextSeeds.splice(0);
  genDrops = [];
  phaseEndsAt = Date.now() + GEN_LIVE_MS;
  io.emit('phase', phasePayload());
  console.log(`GEN ${gen} live (seeds: ${seeds.length})`);
  setTimeout(startResult, GEN_LIVE_MS);
}

function startResult() {
  phase = 'result';
  phaseEndsAt = Date.now() + GEN_RESULT_MS;
  const entry = {
    gen,
    total: genDrops.length,
    players: [...new Set(genDrops.map((d) => d.slotId))],
    drops: genDrops.slice(0, 120),
    cards: [],
  };
  gallery.unshift(entry);
  if (gallery.length > GALLERY_MAX) gallery.length = GALLERY_MAX;

  io.emit('phase', phasePayload());
  for (const [, s] of io.sockets.sockets) {
    if (!s.data.slot) continue;
    const mine = genDrops.filter((d) => d.slotId === s.data.slot.id).slice(0, 60);
    s.emit('result', { gen, total: entry.total, players: entry.players.length, mine });
  }
  io.emit('gallery', publicGallery());
  console.log(`GEN ${gen} result: ${entry.total} drops by ${entry.players.length}`);
  gen += 1;
  setTimeout(startLive, GEN_RESULT_MS);
}

function assignSlot(socket) {
  const slot = takeSlot(socket.id);
  if (!slot) return false;
  socket.data.slot = slot;
  socket.emit('assigned', { ...slot, rgb: hexToRgb(slot.color) });
  io.emit('players', playersPayload());
  return true;
}

io.on('connection', (socket) => {
  // A connection becomes a "player" only after it sends 'join'.
  // Unreal just listens for 'BallDrop' and never joins, so it holds no slot.
  socket.data.slot = null;
  socket.data.joined = false; // stays false for Unreal — that's what lets it fire sound cues
  socket.data.lastCue = 0;
  console.log(`Connected '${socket.id}', sockets: ${io.engine.clientsCount}`);
  socket.emit('phase', phasePayload());
  socket.emit('players', playersPayload());
  socket.emit('gallery', publicGallery());

  socket.on('join', () => {
    socket.data.joined = true;
    if (socket.data.slot) return; // already assigned
    if (assignSlot(socket)) {
      console.log(`Joined ${socket.data.slot.id} '${socket.id}', players: ${playerCount()}`);
      return;
    }
    if (!waiting.includes(socket.id)) waiting.push(socket.id);
    socket.emit('full', playersPayload());
    console.log(`Join queued (full) '${socket.id}', waiting: ${waiting.length}`);
  });

  socket.on('drop', (payload = {}) => {
    // default param only covers undefined — a null payload must not crash a public server
    if (!payload || typeof payload !== 'object') payload = {};
    const slot = socket.data.slot;
    if (!slot) return; // spectator / not joined
    if (phase !== 'live') return; // drops only land while the creature is alive

    const now = Date.now();
    const last = lastDrop.get(slot.id) || 0;
    if (now - last < COOLDOWN_MS) {
      socket.emit('cooldown', { remaining: COOLDOWN_MS - (now - last) });
      return;
    }
    lastDrop.set(slot.id, now);

    const x = clamp(Number(payload.x) || 0, -SPAWN_X_RANGE, SPAWN_X_RANGE);
    const force = clamp(Number(payload.force) || 0, 0, 1);

    const out = {
      value: true,
      playerId: slot.id,
      x: Number(x.toFixed(2)),
      force: Number(force.toFixed(2)),
    };

    io.emit(slot.event, out); // Unreal binds Player{n}_BallDrop; web clients ignore it
    socket.emit('dropped', { cooldown: COOLDOWN_MS });
    console.log(`${slot.event} x=${out.x} force=${out.force}`);

    // crowd ripple on everyone else's phone (Unreal ignores unknown events)
    socket.volatile.broadcast.emit('peerDrop', { x: out.x, color: slot.color });

    // pair hit: someone else dropped nearby moments ago -> both phones feel it
    const partner = [...genDrops]
      .reverse()
      .find((d) => d.slotId !== slot.id && now - d.t < PAIR_WINDOW_MS && Math.abs(d.x - out.x) <= PAIR_DX);
    if (genDrops.length < 400) {
      genDrops.push({ slotId: slot.id, color: slot.color, x: out.x, force: out.force, t: now });
    }
    if (partner) {
      socket.emit('pairHit', { color: partner.color, playerId: partner.slotId });
      const ps = findSocketBySlot(partner.slotId);
      if (ps) ps.emit('pairHit', { color: slot.color, playerId: slot.id });
    }
  });

  // Unreal -> phones: sound cue. Two ways in, so the BP side can use whichever is fewer nodes:
  //   emit 'Sound' with the variable as payload, or emit an event named after the cue itself.
  function cue(raw) {
    // only a non-player socket may drive the audience's speakers; a phone must not
    if (socket.data.joined) return;
    const key = typeof raw === 'string' ? raw : raw && (raw.name || raw.cue || raw.value);
    const matched = CUE_BY_LOWER.get(String(key || '').trim().toLowerCase());
    if (!matched) return;

    const now = Date.now();
    if (now - socket.data.lastCue < CUE_MIN_GAP_MS) return;
    socket.data.lastCue = now;

    const name = matched === 'Collision' ? pickEffect() : matched;
    io.emit('cue', { name });
    console.log(`cue ${name}${matched === 'Collision' ? ' (random)' : ''}`);
  }
  socket.on('Sound', (payload) => cue(payload));
  socket.on('Collision', () => cue('Collision'));
  for (const name of CUE_NAMES) socket.on(name, () => cue(name));

  // decorated result card -> gallery (deco = sticker placements only, no free text)
  socket.on('saveCard', (payload = {}) => {
    if (!payload || typeof payload !== 'object') payload = {};
    const slot = socket.data.slot;
    if (!slot || phase !== 'result' || !gallery.length) return;
    const deco = Array.isArray(payload.deco)
      ? payload.deco.slice(0, 24).map((d) => ({
          k: clamp(Math.round(Number(d && d.k) || 0), 0, 4),
          x: clamp(Number(d && d.x) || 0, 0, 1),
          y: clamp(Number(d && d.y) || 0, 0, 1),
          s: clamp(Number(d && d.s) || 1, 0.4, 2.5),
        }))
      : [];
    const entry = gallery[0];
    const card = { slotId: slot.id, color: slot.color, deco };
    const existing = entry.cards.findIndex((c) => c.slotId === slot.id);
    if (existing !== -1) entry.cards[existing] = card;
    else entry.cards.push(card);
    io.emit('gallery', publicGallery());
  });

  // gallery reaction -> becomes a seed object in the next generation
  socket.on('react', (payload = {}) => {
    if (!payload || typeof payload !== 'object') payload = {};
    if (phase !== 'result') return;
    const entry = gallery.find((e) => e.gen === Number(payload.gen));
    const card = entry && entry.cards[Math.round(Number(payload.card))];
    if (!card) return;
    if (nextSeeds.length < 12) nextSeeds.push({ color: card.color });
    io.emit('seeds', { count: nextSeeds.length });
    const owner = findSocketBySlot(card.slotId);
    if (owner && owner !== socket) {
      owner.emit('reacted', { by: socket.data.slot ? socket.data.slot.id : '?' });
    }
  });

  socket.on('disconnect', () => {
    const qi = waiting.indexOf(socket.id);
    if (qi !== -1) waiting.splice(qi, 1);
    if (!socket.data.slot) return;

    const slotId = socket.data.slot.id;
    freeSlot(socket.id);
    lastDrop.delete(slotId); // don't hand the leaver's cooldown to the next occupant
    console.log(`Left ${slotId} '${socket.id}', players: ${playerCount()}`);

    // Promote the longest-waiting client, as promised by the "자리 없음" overlay.
    while (waiting.length) {
      const next = io.sockets.sockets.get(waiting.shift());
      if (next && assignSlot(next)) {
        console.log(`Promoted '${next.id}' to ${next.data.slot.id}, players: ${playerCount()}`);
        break;
      }
    }
    io.emit('players', playersPayload());
  });
});

server.listen(PORT, () => {
  console.log(`listening on *:${PORT}`);
  startLive();
  // Print LAN URLs so phones on the same Wi-Fi know where to connect.
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  player URL: http://${net.address}:${PORT}`);
      }
    }
  }
});
