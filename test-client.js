// Smoke test: simulates 4 players + 1 Unreal listener against the running server.
const { io } = require('socket.io-client');
const URL = 'http://localhost:3000';
const results = { balldrops: [], assigned: [], full: 0 };

const EVENTS = ['Player1_BallDrop', 'Player2_BallDrop', 'Player3_BallDrop'];

// Unreal-style listener: never joins, just binds the three per-player events.
const unreal = io(URL);
EVENTS.forEach((ev) => unreal.on(ev, (p) => results.balldrops.push({ ev, ...p })));

function player(n) {
  const s = io(URL);
  s.on('connect', () => s.emit('join'));
  s.on('assigned', (a) => { results.assigned.push(a.id); s.emit('drop', { x: n * 3 - 6, force: 0.5 }); });
  s.on('full', () => { results.full++; });
  return s;
}

setTimeout(() => {
  // 4 players join near-simultaneously -> 3 assigned, 1 full
  const players = [player(0), player(1), player(2), player(3)];

  // one player double-fires quickly to test cooldown (2nd should be dropped)
  setTimeout(() => players[0].emit('drop', { x: 9, force: 1 }), 100);

  setTimeout(() => {
    console.log('assigned slots:', results.assigned.sort().join(', '));
    console.log('full refusals:', results.full);
    console.log('per-player events received by Unreal:', results.balldrops.length);
    results.balldrops.forEach((b) => console.log('  ', b.ev, 'x=' + b.x, 'force=' + b.force));
    const ok = results.assigned.length === 3 && results.full === 1 && results.balldrops.length === 3;
    console.log(ok ? '\nPASS' : '\nFAIL');
    process.exit(ok ? 0 : 1);
  }, 1200);
}, 300);
