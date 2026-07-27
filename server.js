// Ball-drop signage server
// Web players (mobile) -> emit 'drop' -> server assigns slot/color, enforces cooldown
// -> emit 'BallDrop' -> Unreal (SocketIOClient-Unreal) spawns the ball.

const path = require('path');
const os = require('os');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const COOLDOWN_MS = Number(process.env.COOLDOWN_MS || 800); // per-player anti-spam
const SPAWN_X_RANGE = 10; // x maps to [-SPAWN_X_RANGE, +SPAWN_X_RANGE] (matches BP Random Float)

// Up to 3 player slots, each bound to one Unreal event (Player{n}_BallDrop).
// Color is baked per-event on the Unreal side; `color` here just themes the phone UI,
// so it MUST match the ball color Unreal already assigns to that event.
// ⚠️ Confirm 준혁's Player1/2/3 -> color binding and edit `color` to match.
const SLOTS = [
  { id: 'P1', color: '#E71CA7', event: 'Player1_BallDrop' }, // magenta
  { id: 'P2', color: '#4BE87F', event: 'Player2_BallDrop' }, // green
  { id: 'P3', color: '#FFDE3D', event: 'Player3_BallDrop' }, // yellow
];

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
  // (only 3 slots; socket.io defaults would keep a dead connection ~45s).
  pingInterval: 10000,
  pingTimeout: 8000,
});

// FIFO of socket.ids waiting for a slot while all 3 are taken.
const waiting = [];

function assignSlot(socket) {
  const slot = takeSlot(socket.id);
  if (!slot) return false;
  socket.data.slot = slot;
  socket.emit('assigned', { ...slot, rgb: hexToRgb(slot.color) });
  io.emit('players', { count: playerCount() });
  return true;
}

io.on('connection', (socket) => {
  // A connection becomes a "player" only after it sends 'join'.
  // Unreal just listens for 'BallDrop' and never joins, so it holds no slot.
  socket.data.slot = null;
  console.log(`Connected '${socket.id}', sockets: ${io.engine.clientsCount}`);

  socket.on('join', () => {
    if (socket.data.slot) return; // already assigned
    if (assignSlot(socket)) {
      console.log(`Joined ${socket.data.slot.id} '${socket.id}', players: ${playerCount()}`);
      return;
    }
    if (!waiting.includes(socket.id)) waiting.push(socket.id);
    socket.emit('full', { count: playerCount() });
    console.log(`Join queued (full) '${socket.id}', waiting: ${waiting.length}`);
  });

  socket.on('drop', (payload = {}) => {
    // default param only covers undefined — a null payload must not crash a public server
    if (!payload || typeof payload !== 'object') payload = {};
    const slot = socket.data.slot;
    if (!slot) return; // spectator / not joined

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
    io.emit('players', { count: playerCount() });
  });
});

server.listen(PORT, () => {
  console.log(`listening on *:${PORT}`);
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
