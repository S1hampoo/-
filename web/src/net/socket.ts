import { io, type Socket } from 'socket.io-client';
import { useUiStore, type Rgb } from '../store';

let socket: Socket | null = null;
let unlockTimer: ReturnType<typeof setTimeout> | undefined;

export function initSocket(): void {
  if (socket) return;
  socket = io();

  socket.on('connect', () => {
    useUiStore.getState().setPhase('waiting');
    socket!.emit('join');
  });
  socket.on('assigned', ({ id, color, rgb }: { id: string; color: string; rgb: Rgb }) => {
    useUiStore.getState().assigned(id, color, rgb);
  });
  socket.on('full', () => {
    useUiStore.getState().setPhase('full');
  });
  socket.on('players', ({ count }: { count: number }) => {
    useUiStore.getState().setWaitingCount(count);
  });
  socket.on('dropped', ({ cooldown }: { cooldown: number }) => {
    useUiStore.getState().setLocked(true);
    clearTimeout(unlockTimer);
    unlockTimer = setTimeout(() => useUiStore.getState().setLocked(false), cooldown);
  });
  socket.on('cooldown', () => {
    /* server rejected: stay locked visual */
  });
  socket.on('disconnect', () => {
    useUiStore.getState().setPhase('disconnected');
  });

  // free the slot immediately when the tab is closed/left (3 slots — don't hold one hostage),
  // and reconnect when the page is restored from bfcache
  window.addEventListener('pagehide', () => socket?.disconnect());
  window.addEventListener('pageshow', () => {
    if (socket && !socket.connected) socket.connect();
  });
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
