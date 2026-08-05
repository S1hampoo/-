// Smoke test: simulates one more player than there are slots + 1 Unreal listener
// against the running server.
// URL=https://<host> node test-client.js  to run against a deployed instance.
const { io } = require('socket.io-client');
const URL = process.env.URL || 'http://localhost:3000';
const results = { balldrops: [], assigned: [], full: 0, cues: [], phoneCues: [] };

const SLOTS = 10; // must match server.js SLOTS.length
const EVENTS = Array.from({ length: SLOTS }, (_, i) => `Player${i}_BallDrop`);

// Unreal-style listener: never joins, just binds the per-player events.
const unreal = io(URL);
EVENTS.forEach((ev) => unreal.on(ev, (p) => results.balldrops.push({ ev, ...p })));

unreal.on('cue', (c) => results.cues.push(c.name));

function player(n) {
  const s = io(URL);
  s.on('connect', () => s.emit('join'));
  s.on('assigned', (a) => { s.slotId = a.id; results.assigned.push(a.id); s.emit('drop', { x: n * 2 - SLOTS, force: 0.5 }); });
  s.on('full', () => { s.wasFull = true; results.full++; });
  s.on('cue', (c) => results.phoneCues.push(c.name));
  return s;
}

setTimeout(() => {
  // one more phone than there are slots joins near-simultaneously -> all slots taken, 1 queued (full)
  const players = Array.from({ length: SLOTS + 1 }, (_, i) => player(i));

  // one player double-fires quickly to test cooldown (2nd should be dropped)
  setTimeout(() => players[0].emit('drop', { x: 9, force: 1 }), 100);

  // an assigned player leaves -> the queued one must be promoted (+1 assigned, +1 drop)
  setTimeout(() => {
    const p = players.find((s) => s.slotId && s.connected);
    if (p) p.disconnect();
  }, 1000);

  // null payload must not crash the server; sent after cooldown, lands as x=0 force=0 (+1 drop)
  // (generous delay: over WAN the initial drops arrive late, shifting the cooldown window)
  setTimeout(() => {
    const p = players.find((s) => s.slotId && s.connected && !s.wasFull);
    if (p) p.emit('drop', null);
  }, 2600);

  // Unreal-side sound cues: both call shapes land, junk is dropped, a phone can't fire them.
  // (spaced past CUE_MIN_GAP_MS so the rate limiter isn't what's under test here)
  setTimeout(() => unreal.emit('Sound', { name: 'Effect_3' }), 1500);
  setTimeout(() => unreal.emit('Winter'), 1700);
  setTimeout(() => unreal.emit('Sound', { name: 'Effect_99' }), 1900); // unknown -> ignored
  setTimeout(() => {
    const p = players.find((s) => s.slotId && s.connected);
    if (p) p.emit('Sound', { name: 'Effect_1' }); // a joined phone -> ignored
  }, 2100);

  // 'Collision' -> server picks one of Effect_1..7, never the same twice running
  for (let i = 0; i < 5; i++) setTimeout(() => unreal.emit('Collision'), 2300 + i * 150);

  setTimeout(() => {
    console.log('assigned slots:', results.assigned.sort().join(', '));
    console.log('full refusals:', results.full);
    console.log('per-player events received by Unreal:', results.balldrops.length);
    results.balldrops.forEach((b) => console.log('  ', b.ev, 'x=' + b.x, 'force=' + b.force));
    console.log('cues relayed to phones:', results.cues.join(', ') || '(none)');
    const named = results.cues.slice(0, 2).join(',');
    const rolled = results.cues.slice(2);
    const cuesOk =
      named === 'Effect_3,Winter' &&
      results.phoneCues.length > 0 &&
      rolled.length === 5 &&
      rolled.every((n) => /^Effect_[1-7]$/.test(n)) &&
      rolled.every((n, i) => i === 0 || n !== rolled[i - 1]);
    // SLOTS initial + 1 promoted (a leaver frees a slot) assignments;
    // drops: one per assignment, plus the null-payload one, minus none (the double-fire is on cooldown)
    const ok =
      results.assigned.length === SLOTS + 1 &&
      results.full === 1 &&
      results.balldrops.length === SLOTS + 2 &&
      cuesOk;
    console.log(ok ? '\nPASS' : '\nFAIL');
    process.exit(ok ? 0 : 1);
  }, 4200);
}, 300);
