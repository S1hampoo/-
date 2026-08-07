import { io, type Socket } from 'socket.io-client';
import { useUiStore, type Phase, type Rank, type Rgb, type TeamTally } from '../store';
import type { SeasonId } from '../seasons';
import { isCueName, playCue, playSfx, setAmbient } from '../audio/sound';

let socket: Socket | null = null;
let unlockTimer: ReturnType<typeof setTimeout> | undefined;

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

// tap → scene channel: the Burst component registers a handler here so DOM input
// can trigger particles without touching React state (no re-render per tap)
export const burstBus: {
  fire: ((clientX: number, clientY: number, force: number) => void) | null;
} = { fire: null };

// peer drop → edge ripple channel (x is the server's -10..10 spawn coordinate)
export const rippleBus: {
  fire: ((x: number, color: string) => void) | null;
} = { fire: null };
