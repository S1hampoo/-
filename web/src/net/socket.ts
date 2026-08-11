import { io, type Socket } from 'socket.io-client';
import { useUiStore, type Phase, type Rank, type Rgb, type TeamTally } from '../store';
import type { SeasonId } from '../seasons';
import { isCueName, playCue, playSfx, setAmbient } from '../audio/sound';
import { arriveBus } from '../ui/Launch';

let socket: Socket | null = null;
let unlockTimer: ReturnType<typeof setTimeout> | undefined;
let sentenceTimer: ReturnType<typeof setTimeout> | undefined;
let missTimer: ReturnType<typeof setTimeout> | undefined;
let onAirTimer: ReturnType<typeof setTimeout> | undefined;
// 방금 보낸 내 문장. 이게 사이니지에 뜨면 도착 링을 친다 (잠금 해제와는 무관)
let awaitingSentence: string | null = null;
// 회전이 멈춰 다음 'SentenceShown'이 안 오면 표식을 언제까지 붙여둘지
const ON_AIR_MAX_MS = 20000;

export function initSocket(): void {
  if (socket) return;
  socket = io();

  socket.on('connect', () => {
    useUiStore.getState().setConn('ready');
    // reconnect: the team survives on the phone, so re-take it without another opening screen
    const team = useUiStore.getState().team;
    if (team) socket!.emit('join', { team });
  });

  socket.on('joined', ({ team, color, rgb }: { team: SeasonId; color: string; rgb: Rgb }) => {
    useUiStore.getState().joined(team, color, rgb);
  });

  socket.on(
    'state',
    (s: { phase: Phase; round: number; endsAt: number; duration: number; stage: number; stages: string[] }) => {
      const prev = useUiStore.getState().phase;
      useUiStore.getState().setState(s);
      if (s.phase !== prev) {
        playSfx('reveal', s.phase === 'play' ? { rate: 1.4, gain: 0.6 } : undefined);
        setAmbient(s.phase === 'play');
      }
    },
  );

  socket.on('teams', ({ scores, players }: { scores: TeamTally; players: TeamTally }) => {
    useUiStore.getState().setTeams(scores, players);
  });

  socket.on('rank', (rank: Rank) => {
    useUiStore.getState().setRank(rank);
  });

  socket.on('dropped', ({ cooldown }: { cooldown: number }) => {
    useUiStore.getState().setLocked(true);
    clearTimeout(unlockTimer);
    unlockTimer = setTimeout(() => useUiStore.getState().setLocked(false), cooldown);
  });
  socket.on('cooldown', () => {
    /* server rejected: stay locked visual */
  });

  socket.on('sentenceSent', ({ id, cooldown }: { id: string; cooldown: number }) => {
    useUiStore.getState().setSentenceLocked(true);
    clearTimeout(sentenceTimer);
    // 잠금은 쿨다운이 푼다. 사이니지의 문장은 퇴장 없이 회전해서 "내려갔다"는 사건이
    // 없으므로 (준혁 2026-08-11), 거기에 잠금을 걸면 영영 안 풀린다.
    // 내 문장 id는 "떴다"를 알아보기 위해서만 들고 있는다.
    awaitingSentence = id;
    sentenceTimer = setTimeout(() => useUiStore.getState().setSentenceLocked(false), cooldown);
  });
  socket.on('sentenceCooldown', () => {
    /* server rejected: stay locked visual */
  });

  // --- 사이니지 에코: 여기서부터가 위조가 아닌 진짜 왕복 ---

  socket.on('spawned', () => {
    arriveBus.fire?.(); // 공이 실제로 소환된 그 순간의 링
    useUiStore.getState().setSignageMiss(false);
    // 내 공이 저기 떴다는 걸 손끝으로 — 던질 때의 단발 진동과 다른 리듬
    if (navigator.vibrate) navigator.vibrate([0, 14, 46, 20]);
  });

  socket.on('spawnTimeout', () => {
    useUiStore.getState().setSignageMiss(true);
    clearTimeout(missTimer);
    missTimer = setTimeout(() => useUiStore.getState().setSignageMiss(false), 2600);
  });

  // 회전이므로 교체가 곧 퇴장이다 — 다음 문장이 뜨면 앞의 표시가 자연히 꺼진다.
  // 엔진이 멈춰서 다음 것이 안 오면 표식이 영영 붙어 있으므로 상한을 하나 둔다.
  socket.on('sentenceShown', ({ id }: { id: string }) => {
    useUiStore.getState().setSignageSentence(id);
    if (awaitingSentence === id) {
      awaitingSentence = null;
      arriveBus.fire?.(); // 내 문장이 저기 실제로 떴다
    }
    clearTimeout(onAirTimer);
    onAirTimer = setTimeout(() => useUiStore.getState().setSignageSentence(null), ON_AIR_MAX_MS);
  });

  // 준혁 BP엔 아직 없다(문장이 퇴장 없이 회전). 나중에 생기면 그대로 받도록 열어만 둔다.
  socket.on('sentenceCleared', ({ id }: { id: string | null }) => {
    const cur = useUiStore.getState().signageSentence;
    if (id === null || cur === id) {
      clearTimeout(onAirTimer);
      useUiStore.getState().setSignageSentence(null);
    }
  });

  // --- sound cues relayed from Unreal (collision / season / background) ---
  socket.on('cue', ({ name }: { name: string }) => {
    if (isCueName(name)) playCue(name);
  });

  // --- crowd feedback: another phone's drop, in that team's color ---
  socket.on('peerDrop', ({ x, color }: { x: number; color: string }) => {
    rippleBus.fire?.(x, color);
  });

  socket.on('disconnect', () => {
    useUiStore.getState().setConn('disconnected');
  });

  // reconnect when the page is restored from bfcache
  window.addEventListener('pagehide', () => socket?.disconnect());
  window.addEventListener('pageshow', () => {
    if (socket && !socket.connected) socket.connect();
  });
}

export function sendJoin(team: SeasonId): void {
  socket?.emit('join', { team });
}

// volatile: a drop is realtime input — discard instead of buffering while
// disconnected, so a cellular blip doesn't replay a burst of stale drops
export function sendDrop(x: number, force: number): void {
  socket?.volatile.emit('drop', { x, force });
}

// 문장은 드롭과 달리 버퍼링도 volatile도 쓰지 않는다. 버퍼링하면 끊긴 사이 눌린 문장이
// 재접속 순간 광장 사이니지에 뒤늦게 떠버리고, 그건 놓친 것보다 나쁘다.
export function sendSentence(id: string): void {
  if (!socket?.connected) return;
  socket.emit('sentence', { id });
}

// tap → scene channel: the Burst component registers a handler here so DOM input
// can trigger particles without touching React state (no re-render per tap)
export const burstBus: {
  fire: ((clientX: number, clientY: number, force: number) => void) | null;
} = { fire: null };

// peer drop → edge ripple channel (x is the server's -10..10 spawn coordinate)
export const rippleBus: {
  fire: ((x: number, color: string) => void) | null;
} = { fire: null };
