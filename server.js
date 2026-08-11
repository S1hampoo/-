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
// 문장은 사이니지 한 자리를 오래 차지하므로 드롭보다 훨씬 길게 잡는다. 경합(여러 명이 동시에
// 누름)은 서버가 거르지 않고 전부 UE로 넘긴다 — 동시 표시·스택·필터는 엔진 쪽 연출 판단이다.
const SENTENCE_COOLDOWN_MS = Number(process.env.SENTENCE_COOLDOWN_MS || 4000);
const SPAWN_X_RANGE = 10; // x maps to [-SPAWN_X_RANGE, +SPAWN_X_RANGE] (matches BP Random Float)

// 에코 채널 (2026-08-11 회의 — "서버 콘텐츠와 모바일 UI의 즉각 피드백").
// 지금까지 폰의 도착 연출은 전부 로컬 타이머였다: 엔진이 꺼져 있어도 "도착했다"고 말했다.
// UE가 공을 실제로 소환하면 'Spawned'로 되쏘고, 서버가 그걸 던진 그 폰에게만 돌려준다.
// 이 안에 에코가 없으면 폰에 성공을 위조하지 않고 응답 없음을 알린다.
const ECHO_TIMEOUT_MS = Number(process.env.ECHO_TIMEOUT_MS || 1500);
const RTT_KEEP = 50; // 왕복 표본 보관 수 — 연출 길이를 감이 아니라 이 숫자로 정한다

// Round cycle: PLAY (four teams cook) -> RESULT (dish + ranking) -> next round.
const PLAY_MS = Number(process.env.PLAY_MS || 60000);
const RESULT_MS = Number(process.env.RESULT_MS || 20000);
const TEAMS_BROADCAST_MS = 250; // scoreboard tick — don't emit once per drop at crowd scale

// 조리의 단계 (준혁 0807 §디벨롭): 밥 -> 고기 -> 야채 -> 소스, 물리적으로 쌓이기 좋게.
// UE가 단계를 진행시키므로 서버는 라운드 경과로 같은 4등분을 계산해 폰에 표시만 한다.
// UE가 실제 단계를 알려주기 시작하면 'Stage' 이벤트가 이 계산을 덮어쓴다.
const STAGES = ['밥', '고기', '야채', '소스'];

// The four season teams. `event` is 준혁's UE binding name; `color` themes the phone UI and
// must match the ball color UE assigns to that event.
// 색은 준혁 「색깔」 시트의 계절별 키컬러다 (2026-08-11, 큰 네모). 앞선 Player0~9 스와치
// 리맵(벚꽃 핑크·청록·금빛·백청)을 대체한다 — §7.11이 "확인이 필요하다"고 열어둔 항목의 답.
// 겨울 키컬러는 시트에 FFFFFF00으로 적혀 알파가 0이다. 공은 흰색으로 읽었고 확인이 필요하다.
// `sentences`는 준혁 「문장 변수」 표(2026-08-07)의 변수명이고, 서버는 이름만 안다 — 문구는
// UE가 사이니지에 그리므로 여기 사본을 두면 두 곳이 갈린다("변수 수정 1~2번 예정"이라 특히).
// 폰이 버튼에 찍는 문구의 정본은 web/src/seasons.ts 한 곳이다.
const TEAMS = [
  { id: 'spring', ko: '봄', color: '#00FF0A', event: 'Spring_BallDrop', cue: 'Spring', sentences: ['S_1', 'S_2', 'S_3', 'S_4', 'S_5'] },
  { id: 'summer', ko: '여름', color: '#0073FF', event: 'Summer_BallDrop', cue: 'Summer', sentences: ['SS_1', 'SS_2', 'SS_3', 'SS_4', 'SS_5'] },
  { id: 'fall', ko: '가을', color: '#FF3800', event: 'Fall_BallDrop', cue: 'Fall', sentences: ['F_1', 'F_2', 'F_3', 'F_4', 'F_5'] },
  { id: 'winter', ko: '겨울', color: '#FFFFFF', event: 'Winter_BallDrop', cue: 'Winter', sentences: ['W_1', 'W_2', 'W_3', 'W_4', 'W_5'] },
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

// --- 에코 상태 ---
// 엔진 판별을 "join을 안 보냈다"로 하면 오프닝 화면에 머문 폰까지 엔진으로 읽힌다. 그래서
// 엔진 전용 이벤트를 실제로 한 번 쏜 소켓만 엔진으로 승격한다 — 발신이 곧 신원이다.
const engineSockets = new Set();
const pending = new Map(); // dropId -> { socketId, team, x, at, timer }
const rtt = []; // 최근 왕복 ms
let dropSeq = 0;
let signageSentence = null; // 사이니지에 지금 떠 있는 문장 { id, at }

const engineOnline = () => engineSockets.size > 0;

function markEngine(socket) {
  if (socket.data.engine) return;
  socket.data.engine = true;
  engineSockets.add(socket.id);
  console.log(`engine online '${socket.id}'`);
  io.emit('state', statePayload()); // 폰이 로컬 타이머 연출에서 에코 연출로 갈아탄다
}

function rttStats() {
  if (!rtt.length) return { n: 0 };
  const sorted = [...rtt].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return { n: sorted.length, p50: at(0.5), p95: at(0.95), last: rtt[rtt.length - 1] };
}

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
    // 폰은 이 값으로 연출 방식을 고른다: 켜져 있으면 에코를 기다리고, 꺼져 있으면
    // 지금까지처럼 로컬 타이머로 스스로 완결한다 (리허설·촬영이 도는 상태가 그것이다)
    engine: engineOnline(),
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
  res.json({
    ok: true,
    players: total,
    byTeam: players,
    clients: io.engine.clientsCount,
    phase,
    round,
    // 엔진 붙음 여부와 폰->사이니지 왕복. 연출 길이를 감이 아니라 이 숫자로 정한다.
    engine: engineOnline(),
    rtt: rttStats(),
    pending: pending.size,
    signageSentence: signageSentence && signageSentence.id,
  });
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
  socket.data.lastSentence = 0;
  socket.data.engine = false;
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

    // 엔진이 붙어 있을 때만 에코를 기다린다. 안 붙어 있으면 모든 드롭이 타임아웃 나면서
    // 리허설 내내 "응답 없음"이 뜬다 — 그건 고장이 아니라 정상 상태다.
    let dropId = null;
    if (engineOnline()) {
      dropId = `d${++dropSeq}`;
      out.dropId = dropId; // UE가 그대로 되돌려주면 정확 매칭, 안 돌려줘도 team+x로 맞춘다
      const rec = { socketId: socket.id, team: team.id, x: out.x, at: Date.now() };
      rec.timer = setTimeout(() => {
        pending.delete(dropId);
        io.to(rec.socketId).emit('spawnTimeout', { dropId });
        console.log(`echo miss ${dropId} (${team.id})`);
      }, ECHO_TIMEOUT_MS);
      pending.set(dropId, rec);
    }

    io.emit(team.event, out); // Unreal binds {Season}_BallDrop; web clients ignore it
    socket.emit('dropped', { cooldown: COOLDOWN_MS, dropId, awaitEcho: !!dropId });

    scores[team.id] += 1;
    teamsDirty = true;

    // crowd ripple on everyone else's phone in that team's color (Unreal ignores unknown events)
    socket.volatile.broadcast.emit('peerDrop', { x: out.x, color: team.color, team: team.id });
  });

  // 문장 버튼 (준혁 0807 피드백 3 "계절에 대한 참여가 더 깊숙한 커뮤니케이션").
  // 공을 던지는 것과 같은 경로를 쓰되 이름만 다르다: 폰 -> 서버 -> UE 변수 -> 사이니지.
  socket.on('sentence', (payload = {}) => {
    if (!payload || typeof payload !== 'object') payload = {};
    const team = socket.data.team;
    if (!team) return; // 계절을 안 고른 소켓 — UE도 여기로 문장을 못 쏜다
    if (phase !== 'play') return;

    // 자기 계절의 다섯 문장만. 남의 계절 변수를 실어 보내는 폰은 조용히 무시된다
    const id = String(payload.id || '').trim().toUpperCase();
    if (!team.sentences.includes(id)) return;

    const now = Date.now();
    if (now - socket.data.lastSentence < SENTENCE_COOLDOWN_MS) {
      socket.emit('sentenceCooldown', { remaining: SENTENCE_COOLDOWN_MS - (now - socket.data.lastSentence) });
      return;
    }
    socket.data.lastSentence = now;

    // 큐 채널과 같은 "두 형태로 나간다" 규칙: BP가 변수명을 직접 바인딩하든 `Sentence` 하나로
    // 받아 분기하든 노드 수가 적은 쪽을 고를 수 있게. 폰은 둘 다 모르는 이벤트라 무시한다.
    const out = { value: true, team: team.id, id };
    io.emit(id, out);
    io.emit('Sentence', out);
    // 잠금 해제는 쿨다운이 쥔다. 한때 "사이니지가 문장을 내리는 순간"으로 설계했는데,
    // 준혁 회신(2026-08-11)으로 폐기했다 — 문장은 퇴장 없이 회전하므로 내려가는 사건이
    // 아예 없고, 그 위에 잠금을 걸면 폰이 안전 상한까지 잠긴 채로 남는다.
    // 'SentenceShown'은 "떴다"는 확인으로만 쓴다(폰의 도착 링·onair 표시).
    socket.emit('sentenceSent', { id, cooldown: SENTENCE_COOLDOWN_MS });
    console.log(`sentence ${id} (${team.id}) '${socket.id}'`);
  });

  // --- Unreal -> phones ---------------------------------------------------
  // Every channel below is gated on `joined === false`: a phone must not be able to
  // drive the audience's speakers, fake the ranking, or forge someone else's arrival.

  // 공이 사이니지에 실제로 소환됐다. 던진 폰 한 대에게만 돌려준다.
  function spawned(payload) {
    if (socket.data.joined) return;
    markEngine(socket);
    const p = payload && typeof payload === 'object' ? payload : {};
    let key = null;

    const echoed = String(p.dropId || p.id || '').trim();
    if (echoed && pending.has(echoed)) {
      key = echoed;
    } else {
      // dropId를 안 돌려주는 BP도 받는다: 같은 팀의 대기 목록에서 x가 가장 가까운 것,
      // x도 없으면 가장 오래된 것. 팀당 큐라 서로 다른 계절이 섞여 뒤바뀌지 않는다.
      const team = String(p.team || '').trim().toLowerCase();
      const x = Number(p.x);
      let best = null;
      for (const [k, r] of pending) {
        if (team && r.team !== team) continue;
        const d = Number.isFinite(x) ? Math.abs(r.x - x) : 0;
        if (!best || d < best.d || (d === best.d && r.at < best.at)) best = { k, d, at: r.at };
      }
      key = best && best.k;
    }
    if (!key) return; // 짝이 없는 에코 — 이미 타임아웃 났거나 서버가 안 보낸 공이다

    const rec = pending.get(key);
    pending.delete(key);
    clearTimeout(rec.timer);

    const ms = Date.now() - rec.at;
    rtt.push(ms);
    if (rtt.length > RTT_KEEP) rtt.shift();
    io.to(rec.socketId).emit('spawned', { dropId: key, rtt: ms });
  }
  socket.on('Spawned', spawned);
  socket.on('spawned', spawned);

  // 문장이 사이니지에 떴다. 발신자만이 아니라 전 폰에 뿌린다 — "지금 저기 저 문장이
  // 떠 있다"는 것 자체가 광장이 공유하는 상태다.
  // 퇴장 이벤트는 없다(준혁 2026-08-11: 문장은 회전한다). 다음 'SentenceShown'이 앞의
  // 것을 밀어내는 것이 곧 교체이고, 'SentenceCleared'는 나중에 생기면 받도록만 열어둔다.
  function sentenceId(payload) {
    const raw = typeof payload === 'string' ? payload : payload && (payload.id || payload.value || payload.name);
    return String(raw || '').trim().toUpperCase();
  }
  socket.on('SentenceShown', (payload) => {
    if (socket.data.joined) return;
    markEngine(socket);
    const id = sentenceId(payload);
    if (!id) return;
    signageSentence = { id, at: Date.now() };
    io.emit('sentenceShown', { id });
    console.log(`signage shows ${id}`);
  });
  socket.on('SentenceCleared', (payload) => {
    if (socket.data.joined) return;
    markEngine(socket);
    // id 없이 와도 "지금 떠 있던 것이 내려갔다"로 읽는다 (BP에서 인자 없는 호출이 더 싸다)
    const id = sentenceId(payload) || (signageSentence && signageSentence.id);
    if (!id) return;
    if (signageSentence && signageSentence.id === id) signageSentence = null;
    io.emit('sentenceCleared', { id });
  });

  // sound cue. Two ways in, so the BP side can use whichever is fewer nodes:
  //   emit 'Sound' with the variable as payload, or emit an event named after the cue itself.
  function cue(raw) {
    if (socket.data.joined) return;
    const key = typeof raw === 'string' ? raw : raw && (raw.name || raw.cue || raw.value);
    const matched = CUE_BY_LOWER.get(String(key || '').trim().toLowerCase());
    if (!matched) return;
    markEngine(socket);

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
    markEngine(socket);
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
    markEngine(socket);
    stageOverride = n;
    io.emit('state', statePayload());
  });

  socket.on('disconnect', () => {
    if (socket.data.team) {
      console.log(`Left ${socket.data.team.id} '${socket.id}'`);
      teamsDirty = true;
    }
    if (socket.data.engine) {
      engineSockets.delete(socket.id);
      console.log(`engine offline '${socket.id}'`);
      if (!engineOnline()) {
        // 엔진이 빠지면 대기 중이던 에코는 영영 안 온다. 타임아웃을 기다리게 두면
        // 그 폰들만 "응답 없음"을 보고 나머지는 정상으로 보인다 — 지금 정리한다.
        for (const [key, rec] of pending) {
          clearTimeout(rec.timer);
          io.to(rec.socketId).emit('spawnTimeout', { dropId: key, reason: 'engineLeft' });
        }
        pending.clear();
        signageSentence = null;
        io.emit('sentenceCleared', { id: null });
      }
      io.emit('state', statePayload());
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
