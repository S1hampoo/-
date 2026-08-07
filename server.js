// Ball-drop signage server — 0807 블루프린트 (계절을 요리하다)
// Web players (mobile) pick a season TEAM -> emit 'drop' -> server enforces a per-phone
// cooldown -> emit '{Season}_BallDrop' -> Unreal (SocketIOClient-Unreal) spawns the ball.
// Back the other way: Unreal -> sound cues + the round's ranking (rank1..rank4) -> every phone.
//
// This replaced the Player0..Player9 fixed-slot model: a slot was 1:1 with a UE event, so the
// slot count was the player cap. Teams are 4 events for any number of phones — the cap is gone.

const path = require('path');
const os = require('os');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const COOLDOWN_MS = Number(process.env.COOLDOWN_MS || 800); // per-phone anti-spam
const SPAWN_X_RANGE = 10; // x maps to [-SPAWN_X_RANGE, +SPAWN_X_RANGE] (matches BP Random Float)

// Round cycle: PLAY (four teams cook) -> RESULT (dish + ranking) -> next round.
const PLAY_MS = Number(process.env.PLAY_MS || 60000);
const RESULT_MS = Number(process.env.RESULT_MS || 20000);
const TEAMS_BROADCAST_MS = 250; // scoreboard tick — don't emit once per drop at crowd scale

// 조리의 단계 (준혁 0807 §디벨롭): 밥 -> 고기 -> 야채 -> 소스, 물리적으로 쌓이기 좋게.
// UE가 단계를 진행시키므로 서버는 라운드 경과로 같은 4등분을 계산해 폰에 표시만 한다.
// UE가 실제 단계를 알려주기 시작하면 'Stage' 이벤트가 이 계산을 덮어쓴다.
const STAGES = ['밥', '고기', '야채', '소스'];

// The four season teams. `event` is 준혁's UE binding name; `color` themes the phone UI and
// must match the ball color UE assigns to that event. Swatches are from 준혁's Player0~9 sheet
// (2026-08-05) remapped by season: 벚꽃 핑크 · 청록 발광 · 금빛 단풍 · 백청 성에 (기획서 §2).
const TEAMS = [
  { id: 'spring', ko: '봄', color: '#FC016E', event: 'Spring_BallDrop', cue: 'Spring' },
  { id: 'summer', ko: '여름', color: '#00BEAD', event: 'Summer_BallDrop', cue: 'Summer' },
  { id: 'fall', ko: '가을', color: '#FF8500', event: 'Fall_BallDrop', cue: 'Fall' },
  { id: 'winter', ko: '겨울', color: '#1BB5FE', event: 'Winter_BallDrop', cue: 'Winter' },
];
const TEAM_BY_ID = new Map(TEAMS.map((t) => [t.id, t]));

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

// --- round state ---
let round = 1;
let phase = 'play'; // 'play' | 'result'
let phaseEndsAt = 0;
let scores = Object.fromEntries(TEAMS.map((t) => [t.id, 0])); // drops per team, this round
let engineRank = null; // ['summer','spring',...] as sent by UE during the running round
let lastRank = null; // { order, source, scores, round } — what the RESULT screen shows
let stageOverride = null; // set by UE's 'Stage' event; null => derive from elapsed time
let teamsDirty = false;

function teamCounts() {
  const players = Object.fromEntries(TEAMS.map((t) => [t.id, 0]));
  for (const [, s] of io.sockets.sockets) {
    if (s.data.team) players[s.data.team.id] += 1;
  }
  return { scores: { ...scores }, players };
}

function currentStage() {
  if (stageOverride !== null) return stageOverride;
  if (phase !== 'play') return STAGES.length - 1;
  const elapsed = PLAY_MS - Math.max(0, phaseEndsAt - Date.now());
  return clamp(Math.floor((elapsed / PLAY_MS) * STAGES.length), 0, STAGES.length - 1);
}

function statePayload() {
  return {
    phase,
    round,
    endsAt: phaseEndsAt,
    duration: phase === 'play' ? PLAY_MS : RESULT_MS,
    stage: currentStage(),
    stages: STAGES,
  };
}

// Ranking the RESULT screen shows. UE owns the real one (the dish is built in the engine);
// the drop count is only the fallback so the phones still resolve a round with UE offline
// — which is exactly the state every rehearsal and every video capture runs in.
function resolveRank() {
  const byDrops = [...TEAMS].sort((a, b) => scores[b.id] - scores[a.id]).map((t) => t.id);
  const order =
    engineRank && engineRank.length === TEAMS.length ? engineRank : byDrops;
  return {
    round,
    order,
    source: engineRank ? 'engine' : 'server',
    scores: { ...scores },
  };
}

function startPlay() {
  phase = 'play';
  round += 1;
  scores = Object.fromEntries(TEAMS.map((t) => [t.id, 0]));
  engineRank = null;
  stageOverride = null;
  phaseEndsAt = Date.now() + PLAY_MS;
  io.emit('state', statePayload());
  io.emit('teams', teamCounts());
  console.log(`ROUND ${round} play`);
  setTimeout(startResult, PLAY_MS);
}

function startResult() {
  phase = 'result';
  phaseEndsAt = Date.now() + RESULT_MS;
  lastRank = resolveRank();
  io.emit('state', statePayload());
  io.emit('rank', lastRank);
  console.log(
    `ROUND ${round} result (${lastRank.source}): ${lastRank.order.join(' > ')} ` +
      `[${TEAMS.map((t) => `${t.id} ${scores[t.id]}`).join(', ')}]`,
  );
  setTimeout(startPlay, RESULT_MS);
}

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

// Render health check + wake-up ping target (free tier sleeps when idle).
// `clients` counts every socket (players + Unreal): players 0 / clients 1 => Unreal is on.
app.get('/health', (req, res) => {
  const { players } = teamCounts();
  const total = Object.values(players).reduce((a, b) => a + b, 0);
  res.json({ ok: true, players: total, byTeam: players, clients: io.engine.clientsCount, phase, round });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  // Tight heartbeat so a locked/backgrounded phone drops out of the team count fast.
  pingInterval: 10000,
  pingTimeout: 8000,
});

io.on('connection', (socket) => {
  // A connection becomes a "player" only after it sends 'join' with a team.
  // Unreal just listens for '{Season}_BallDrop' and never joins, so it holds no team —
  // and that is exactly what lets it drive sound cues and the ranking.
  socket.data.team = null;
  socket.data.joined = false;
  socket.data.lastCue = 0;
  socket.data.lastDrop = 0;
  console.log(`Connected '${socket.id}', sockets: ${io.engine.clientsCount}`);
  socket.emit('state', statePayload());
  socket.emit('teams', teamCounts());
  if (lastRank) socket.emit('rank', lastRank);

  socket.on('join', (payload = {}) => {
    if (!payload || typeof payload !== 'object') payload = {};
    const team = TEAM_BY_ID.get(String(payload.team || '').toLowerCase());
    if (!team) return; // an unknown team must not silently become a player
    socket.data.joined = true;
    socket.data.team = team;
    socket.emit('joined', { team: team.id, ko: team.ko, color: team.color, rgb: hexToRgb(team.color) });
    teamsDirty = true;
    console.log(`Joined ${team.id} '${socket.id}'`);
  });

  socket.on('drop', (payload = {}) => {
    // default param only covers undefined — a null payload must not crash a public server
    if (!payload || typeof payload !== 'object') payload = {};
    const team = socket.data.team;
    if (!team) return; // spectator / hasn't picked a season
    if (phase !== 'play') return; // drops only land while the dish is being cooked

    const now = Date.now();
    if (now - socket.data.lastDrop < COOLDOWN_MS) {
      socket.emit('cooldown', { remaining: COOLDOWN_MS - (now - socket.data.lastDrop) });
      return;
    }
    socket.data.lastDrop = now;

    const x = clamp(Number(payload.x) || 0, -SPAWN_X_RANGE, SPAWN_X_RANGE);
    const force = clamp(Number(payload.force) || 0, 0, 1);

    const out = {
      value: true,
      team: team.id,
      x: Number(x.toFixed(2)),
      force: Number(force.toFixed(2)),
    };

    io.emit(team.event, out); // Unreal binds {Season}_BallDrop; web clients ignore it
    socket.emit('dropped', { cooldown: COOLDOWN_MS });

    scores[team.id] += 1;
    teamsDirty = true;

    // crowd ripple on everyone else's phone in that team's color (Unreal ignores unknown events)
    socket.volatile.broadcast.emit('peerDrop', { x: out.x, color: team.color, team: team.id });
  });

  // --- Unreal -> phones ---------------------------------------------------
  // Both channels below are gated on `joined === false`: a phone must not be able to
  // drive the audience's speakers or fake the ranking.

  // sound cue. Two ways in, so the BP side can use whichever is fewer nodes:
  //   emit 'Sound' with the variable as payload, or emit an event named after the cue itself.
  function cue(raw) {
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

  // ranking (준혁 0807 <엔진에서 서버으로>: rank1 : spring … rank4 : winter).
  // Same two-shapes-in rule as the cues: one 'Rank' with the whole order, or four
  // separate rank{n} events. Partial orders are held until all four arrive.
  const rankBuf = new Map();
  function setRank(n, raw) {
    if (socket.data.joined) return;
    const team = TEAM_BY_ID.get(String(typeof raw === 'string' ? raw : (raw && (raw.value || raw.team || raw.name)) || '')
      .trim()
      .toLowerCase());
    if (!team || n < 1 || n > TEAMS.length) return;
    rankBuf.set(n, team.id);
    if (rankBuf.size < TEAMS.length) return;

    const order = [];
    for (let i = 1; i <= TEAMS.length; i++) order.push(rankBuf.get(i));
    rankBuf.clear();
    if (new Set(order).size !== TEAMS.length) return; // a season listed twice isn't a ranking
    engineRank = order;
    console.log(`rank from engine: ${order.join(' > ')}`);
    // UE finishes the dish *as* the round ends, so the ranking routinely lands a beat
    // after startResult(). Late is normal, not invalid — adopt it and re-emit, or the
    // phones sit on the drop-count fallback for a round the engine actually judged.
    if (phase === 'result') {
      lastRank = resolveRank();
      io.emit('rank', lastRank);
      console.log(`rank applied late: ${lastRank.order.join(' > ')}`);
    }
  }
  socket.on('Rank', (payload) => {
    if (socket.data.joined) return;
    // { rank1:'spring', … } | ['spring', …] | { order:[…] }
    const src = Array.isArray(payload) ? payload : payload && (Array.isArray(payload.order) ? payload.order : null);
    if (src) {
      src.slice(0, TEAMS.length).forEach((v, i) => setRank(i + 1, v));
      return;
    }
    if (!payload || typeof payload !== 'object') return;
    for (let i = 1; i <= TEAMS.length; i++) {
      if (payload[`rank${i}`] !== undefined) setRank(i, payload[`rank${i}`]);
    }
  });
  for (let i = 1; i <= TEAMS.length; i++) socket.on(`rank${i}`, (payload) => setRank(i, payload));

  // 조리 단계를 UE가 직접 알려줄 때 (선택). 없으면 서버가 라운드 경과로 계산한다.
  socket.on('Stage', (payload) => {
    if (socket.data.joined) return;
    const raw = typeof payload === 'object' && payload !== null ? payload.value ?? payload.stage : payload;
    const idx = STAGES.indexOf(String(raw || '').trim());
    const n = idx !== -1 ? idx : Math.round(Number(raw));
    if (!Number.isFinite(n) || n < 0 || n >= STAGES.length) return;
    stageOverride = n;
    io.emit('state', statePayload());
  });

  socket.on('disconnect', () => {
    if (socket.data.team) {
      console.log(`Left ${socket.data.team.id} '${socket.id}'`);
      teamsDirty = true;
    }
  });
});

// One scoreboard tick for everyone instead of a broadcast per drop — at crowd scale
// the per-drop version is O(players²) messages.
setInterval(() => {
  if (!teamsDirty) return;
  teamsDirty = false;
  io.emit('teams', teamCounts());
}, TEAMS_BROADCAST_MS);

server.listen(PORT, () => {
  console.log(`listening on *:${PORT}`);
  round = 0; // startPlay() increments — the first round is 1
  startPlay();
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
