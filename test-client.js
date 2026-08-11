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
  const states = [];
  phones.forEach((p, i) => {
    if (i === 0) p.on('state', (s) => states.push(s));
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

  // 절대값으로 재면 밖에서 붙어 있는 진짜 관객 한 명에 판정이 뒤집힌다(실측: 브라우저 탭 하나가
  // 봄에 앉아 있어 spring=2). 재야 하는 건 서버의 인원 계수이므로 접속 시점 대비 증분으로 본다.
  const base = teamsMsgs[0][0] ? { ...teamsMsgs[0][0].players } : Object.fromEntries(TEAMS.map((t) => [t, 0]));
  const seated = () => {
    const m = teamsMsgs[0][teamsMsgs[0].length - 1];
    return m && TEAMS.every((t) => m.players[t] - base[t] === 1);
  };
  await until(seated);
  const lastTeams = teamsMsgs[0][teamsMsgs[0].length - 1];
  check(seated(), `teams players 증분 +1 (기준 ${JSON.stringify(base)} → ${lastTeams && JSON.stringify(lastTeams.players)})`);

  // 드롭도 문장도 play 페이즈에서만 받아들여진다. 접속 순간이 result면 서버가 전부 거절하고
  // 그게 "UE 미수신"으로 보여서 코드 결함처럼 읽힌다 — 아래 구간이 통째로 들어갈 만큼
  // 남은 play를 먼저 확보한다. 이미 돌고 있는 서버에 붙는 경우가 정상이므로 기다림이 맞다.
  const NEED_MS = 16000;
  const window = () => {
    const s = states[states.length - 1];
    return !!s && s.phase === 'play' && s.endsAt - Date.now() > NEED_MS;
  };
  await until(window, 100000, 200);
  const cur = states[states.length - 1];
  check(window(), `play 윈도 확보 (phase=${cur && cur.phase}, 남은 ${cur && Math.round((cur.endsAt - Date.now()) / 1000)}s)`);

  // 점수도 인원과 같은 이유로 증분으로 잰다: 같은 라운드에 다른 클라이언트(진짜 관객이든
  // 내가 방금 돌린 다른 하니스든)가 던진 공이 이미 들어 있을 수 있다. 절대값으로 재면
  // 남의 드롭이 내 기대치를 깨고, 그게 서버 결함처럼 보인다.
  const zero = Object.fromEntries(TEAMS.map((t) => [t, 0]));
  const snapScores = () => {
    const m = teamsMsgs[0][teamsMsgs[0].length - 1];
    return m ? { ...m.scores } : { ...zero };
  };
  const deltaFrom = (base, now) => Object.fromEntries(TEAMS.map((t) => [t, now[t] - base[t]]));
  const scoreBase = snapScores();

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

  // --- 문장 버튼: 폰 -> 서버 -> UE 변수. 봄 폰은 S_*만 쏠 수 있다
  const sentGot = [];
  for (const id of ['S_1', 'S_2', 'W_1']) ue.on(id, (p) => sentGot.push({ ev: id, ...p }));
  const sentGeneric = [];
  ue.on('Sentence', (p) => sentGeneric.push(p));
  const acks = [];
  const denials = [];
  phones[0].on('sentenceSent', (m) => acks.push(m));
  phones[0].on('sentenceCooldown', (m) => denials.push(m));

  phones[0].emit('sentence', { id: 'S_1' });
  await until(() => sentGot.length >= 1);
  check(sentGot.length === 1 && sentGot[0].ev === 'S_1' && sentGot[0].team === 'spring' && sentGot[0].value === true,
    `UE S_1 수신 ${JSON.stringify(sentGot[0])}`);
  check(sentGeneric.length === 1 && sentGeneric[0].id === 'S_1', `UE 'Sentence' 동시 수신 ${JSON.stringify(sentGeneric[0])}`);
  check(acks.length === 1 && acks[0].id === 'S_1' && acks[0].cooldown > 0, `발신 폰 ack ${JSON.stringify(acks[0])}`);

  // 쿨다운 안의 두 번째 문장은 거절되고 UE로 안 나간다
  phones[0].emit('sentence', { id: 'S_2' });
  await until(() => denials.length >= 1);
  check(denials.length === 1 && sentGot.length === 1, `쿨다운 중 S_2 차단 (거절 ${denials.length}건, UE 수신 총 ${sentGot.length}건)`);

  // 봄 폰이 겨울 문장을 실어 보내면 조용히 무시 — 남의 계절 변수를 못 쏜다
  phones[0].emit('sentence', { id: 'W_1' });
  await sleep(250);
  check(sentGot.every((g) => g.ev !== 'W_1'), `봄 폰의 W_1 차단 (UE 수신 ${sentGot.map((g) => g.ev).join(',')})`);

  // --- 에코 채널: UE가 소환을 되쏘면 던진 폰 '한 대'만 받는다
  // 이 시점엔 UE가 이미 큐/문장을 통해 엔진으로 승격돼 있어야 한다
  const spawned = TEAMS.map(() => []);
  const timeouts = TEAMS.map(() => []);
  phones.forEach((p, i) => {
    p.on('spawned', (m) => spawned[i].push(m));
    p.on('spawnTimeout', (m) => timeouts[i].push(m));
  });
  const dropAcks = [];
  phones[1].on('dropped', (m) => dropAcks.push(m));

  // 엔진 승격부터. 짝 없는 Spawned는 승격만 하고 버려지므로 큐 카운트를 안 건드린다
  // (엔진 판별은 "join을 안 보냈다"가 아니라 "엔진 전용 이벤트를 실제로 쐈다"이다)
  ue.emit('Spawned', {});
  await until(() => { const s = states[states.length - 1]; return s && s.engine === true; });
  check(states[states.length - 1].engine === true, 'state.engine=true (엔진 승격)');

  ueGot.length = 0;
  phones[1].emit('drop', { x: -3.5, force: 0.4 }); // summer
  await until(() => ueGot.length >= 1);
  const echoTarget = ueGot[ueGot.length - 1];
  check(!!echoTarget.dropId, `엔진 켜짐이라 dropId 동봉됨 (${echoTarget.dropId})`);
  check(dropAcks.length === 1 && dropAcks[0].awaitEcho === true, `발신 폰에 awaitEcho=true (${JSON.stringify(dropAcks[0])})`);

  ue.emit('Spawned', { dropId: echoTarget.dropId, team: 'summer', x: echoTarget.x });
  await until(() => spawned[1].length >= 1);
  check(spawned[1].length === 1 && typeof spawned[1][0].rtt === 'number', `던진 폰이 spawned 수신 rtt=${spawned[1][0] && spawned[1][0].rtt}ms`);
  check(spawned.filter((_, i) => i !== 1).every((s) => s.length === 0), `다른 폰엔 안 감 (${spawned.map((s) => s.length).join(',')})`);

  // dropId 없이 team+x만 되쏘는 BP도 맞아야 한다
  ueGot.length = 0;
  phones[2].emit('drop', { x: 7.25, force: 0.9 }); // fall
  await until(() => ueGot.length >= 1);
  ue.emit('Spawned', { team: 'fall', x: 7.25 });
  await until(() => spawned[2].length >= 1);
  check(spawned[2].length === 1, `dropId 없는 에코도 team+x로 매칭 (${JSON.stringify(spawned[2][0])})`);

  // 폰이 남의 도착을 위조하려 하면 무시
  const before = spawned.map((s) => s.length);
  phones[0].emit('drop', { x: 0, force: 0.5 }); // spring
  await until(() => ueGot.length >= 2);
  phones[3].emit('Spawned', { team: 'spring', x: 0 });
  await sleep(250);
  check(spawned.every((s, i) => s.length === before[i]), `폰 발신 Spawned 차단 (${spawned.map((s) => s.length).join(',')})`);

  // 에코가 안 오면 성공을 위조하지 않고 타임아웃을 알린다 (위 spring 드롭이 그대로 대기 중)
  await until(() => timeouts[0].length >= 1, 4000);
  check(timeouts[0].length === 1, `에코 없으면 spawnTimeout (${JSON.stringify(timeouts[0][0])})`);

  // 문장 에코: 사이니지가 내리는 순간이 잠금 해제다
  const shown = [];
  const cleared = [];
  phones.forEach((p) => { p.on('sentenceShown', (m) => shown.push(m)); p.on('sentenceCleared', (m) => cleared.push(m)); });
  ue.emit('SentenceShown', { id: 'SS_3' });
  await until(() => shown.length >= TEAMS.length);
  check(shown.length === TEAMS.length && shown[0].id === 'SS_3', `sentenceShown 전 폰 브로드캐스트 (${shown.length}건)`);
  ue.emit('SentenceCleared');
  await until(() => cleared.length >= TEAMS.length);
  check(cleared.length === TEAMS.length && cleared[0].id === 'SS_3', `인자 없는 SentenceCleared가 떠 있던 문장을 내린다 (${cleared[0] && cleared[0].id})`);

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
  const firstDelta = first && deltaFrom(scoreBase, first.scores);
  check(
    first && first.source === 'server' && firstDelta.fall === Math.max(...Object.values(firstDelta)),
    `결과 직후 폴백: 이번 라운드 증분 최다=fall (증분 ${JSON.stringify(firstDelta)})`,
  );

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
  // 에코 구간에서 spring·summer·fall이 한 번씩 더 떨어졌다 — 기대치를 손으로 적지 말고 합산한다
  const expTotals = { ...plan, spring: plan.spring + 1, summer: plan.summer + 1, fall: plan.fall + 1 };
  const lastDelta = last && deltaFrom(scoreBase, last.scores);
  check(
    last && TEAMS.every((t) => lastDelta[t] === expTotals[t]),
    `rank 증분=${JSON.stringify(lastDelta)} (기대 ${JSON.stringify(expTotals)})`,
  );

  // 다음 라운드는 엔진 순위 없이 → 드롭 수 폴백
  await new Promise((r) => {
    const p = phones[0];
    const h = (s) => { if (s.phase === 'play') { p.off('state', h); r(); } };
    p.on('state', h);
  });
  // startPlay는 'state'를 먼저, 점수를 0으로 되돌린 'teams'를 그 다음에 쏜다. play 전환
  // 직후에 재면 직전 라운드의 누계를 기준선으로 잡아 증분이 음수로 나온다(실측 -4).
  const beforeTeams = teamsMsgs[0].length;
  await until(() => teamsMsgs[0].length > beforeTeams);
  const base2 = snapScores();
  phones[2].emit('drop', { x: 0, force: 1 }); // fall만 1점
  await new Promise((r) => {
    const p = phones[0];
    const h = (s) => { if (s.phase === 'result') { p.off('state', h); r(); } };
    p.on('state', h);
  });
  await sleep(300);
  const fb = ranks[0][ranks[0].length - 1];
  check(fb && fb.source === 'server', `폴백 source=${fb && fb.source}`);
  const fbDelta = fb && deltaFrom(base2, fb.scores);
  check(fb && fbDelta.fall === 1 && Object.values(fbDelta).every((v) => v <= fbDelta.fall),
    `폴백: fall 증분 1이 최다 (증분 ${JSON.stringify(fbDelta)})`);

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
