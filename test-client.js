// season-cook 프로토콜 스모크: 폰 4대(계절 1팀씩) + UE 1대
const { io } = require('socket.io-client');

const URL = process.env.URL || 'http://localhost:3000';
const TEAMS = ['spring', 'summer', 'fall', 'winter'];
const fail = [];
const ok = [];
const check = (cond, msg) => (cond ? ok : fail).push(msg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 조건이 참이 될 때까지 폴링. 배포 서버(WAN)에선 왕복이 수백 ms라 고정 대기가 자주 못 미친다
async function until(fn, timeout = 8000, step = 100) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (fn()) return true;
    await sleep(step);
  }
  return false;
}

(async () => {
  // --- UE: never emits 'join', so it may drive cues + rank
  const ue = io(URL);
  const ueGot = [];
  for (const t of TEAMS) {
    ue.on(`${t[0].toUpperCase()}${t.slice(1)}_BallDrop`, (p) => ueGot.push({ ev: t, ...p }));
  }
  await new Promise((r) => ue.on('connect', r));

  // --- 4 phones
  const phones = TEAMS.map(() => io(URL));
  const cues = TEAMS.map(() => []);
  const ranks = TEAMS.map(() => []);
  const joins = TEAMS.map(() => []);
  const teamsMsgs = TEAMS.map(() => []);
  phones.forEach((p, i) => {
    p.on('cue', (m) => cues[i].push(m.name));
    p.on('rank', (m) => ranks[i].push(m));
    p.on('joined', (m) => joins[i].push(m));
    p.on('teams', (m) => teamsMsgs[i].push(m));
  });
  await Promise.all(phones.map((p) => new Promise((r) => p.on('connect', r))));

  phones.forEach((p, i) => p.emit('join', { team: TEAMS[i] }));
  // 고정 sleep으로 재면 WAN 왕복에서 흔들린다 — 조건이 참이 될 때까지 기다렸다 판정한다
  await until(() => joins.every((j, i) => j[0] && j[0].team === TEAMS[i]));
  check(joins.every((j, i) => j[0] && j[0].team === TEAMS[i]), `joined: 4팀 배정 (${joins.map((j) => j[0] && j[0].team).join(',')})`);

  const seated = () => {
    const m = teamsMsgs[0][teamsMsgs[0].length - 1];
    return m && TEAMS.every((t) => m.players[t] === 1);
  };
  await until(seated);
  const lastTeams = teamsMsgs[0][teamsMsgs[0].length - 1];
  check(seated(), `teams players: ${lastTeams && JSON.stringify(lastTeams.players)}`);

  // --- drops: 팀마다 서로 다른 개수 (fall 3 > summer 2 > spring 1 > winter 0)
  const plan = { spring: 1, summer: 2, fall: 3, winter: 0 };
  for (let round = 0; round < 3; round++) {
    phones.forEach((p, i) => {
      if (plan[TEAMS[i]] > round) p.emit('drop', { x: (i - 1.5) * 4, force: 0.5 + i * 0.1 });
    });
    await sleep(1100); // > COOLDOWN_MS + WAN 왕복
  }
  const expected = Object.values(plan).reduce((a, b) => a + b, 0);
  await until(() => ueGot.length >= expected);

  for (const t of TEAMS) {
    const n = ueGot.filter((g) => g.ev === t).length;
    check(n === plan[t], `UE ${t}_BallDrop 수신 ${n}건 (기대 ${plan[t]})`);
  }
  const sample = ueGot.find((g) => g.ev === 'fall');
  check(sample && sample.value === true && sample.team === 'fall' && typeof sample.x === 'number' && typeof sample.force === 'number',
    `UE 페이로드 형태 ${JSON.stringify(sample)}`);

  // 폰이 큐를 발신하면 무시돼야 한다 (관객이 스피커를 못 잡게)
  phones[0].emit('Collision');
  await sleep(250);
  check(cues.every((c) => c.length === 0), `폰 발신 Collision 차단 (수신 ${cues.map((c) => c.length).join(',')})`);

  // UE 큐는 전 폰에 릴레이
  ue.emit('Collision');
  await sleep(120); // CUE_MIN_GAP_MS(60) 이상 — 붙여 쏘면 두 번째가 레이트리밋에 막히는 게 정상
  ue.emit('Sound', 'Winter');
  await sleep(350);
  check(cues.every((c) => c.length === 2), `UE 큐 릴레이 전 폰 2건 (${cues.map((c) => c.join('/')).join(' | ')})`);

  // 라운드 종료 대기 → result. 폴백(드롭 수)이 먼저 뜬다
  await new Promise((r) => {
    const p = phones[0];
    const h = (s) => { if (s.phase === 'result') { p.off('state', h); r(); } };
    p.on('state', h);
  });
  await sleep(250);
  const first = ranks[0][ranks[0].length - 1];
  check(first && first.source === 'server' && first.order[0] === 'fall', `결과 직후 폴백 1위=${first && first.order[0]}`);

  // 폰이 순위를 조작하려 하면 무시
  phones[0].emit('Rank', { rank1: 'winter', rank2: 'winter', rank3: 'winter', rank4: 'winter' });
  // UE가 뒤늦게 보내는 진짜 순위 (드롭 수 순서와 일부러 다르게) → 채택되고 다시 방송돼야
  ue.emit('rank1', 'winter');
  ue.emit('rank2', 'fall');
  ue.emit('rank3', 'spring');
  ue.emit('rank4', 'summer');
  await sleep(300);

  const last = ranks[0][ranks[0].length - 1];
  check(last && last.source === 'engine', `rank source=${last && last.source} (엔진 순위 채택)`);
  check(last && last.order.join(',') === 'winter,fall,spring,summer', `rank order=${last && last.order.join(',')}`);
  check(last && last.scores.fall === 3 && last.scores.winter === 0, `rank scores=${last && JSON.stringify(last.scores)}`);

  // 다음 라운드는 엔진 순위 없이 → 드롭 수 폴백
  await new Promise((r) => {
    const p = phones[0];
    const h = (s) => { if (s.phase === 'play') { p.off('state', h); r(); } };
    p.on('state', h);
  });
  phones[2].emit('drop', { x: 0, force: 1 }); // fall만 1점
  await new Promise((r) => {
    const p = phones[0];
    const h = (s) => { if (s.phase === 'result') { p.off('state', h); r(); } };
    p.on('state', h);
  });
  await sleep(300);
  const fb = ranks[0][ranks[0].length - 1];
  check(fb && fb.source === 'server', `폴백 source=${fb && fb.source}`);
  check(fb && fb.order[0] === 'fall', `폴백 1위=${fb && fb.order[0]} (드롭 수 순)`);

  console.log('\n--- PASS ---');
  ok.forEach((m) => console.log('  ✓', m));
  if (fail.length) {
    console.log('--- FAIL ---');
    fail.forEach((m) => console.log('  ✗', m));
  }
  console.log(`\n${ok.length} passed, ${fail.length} failed`);
  [ue, ...phones].forEach((s) => s.close());
  process.exit(fail.length ? 1 : 0);
})();
