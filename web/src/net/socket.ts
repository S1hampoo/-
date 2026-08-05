import { io, type Socket } from 'socket.io-client';
import { useUiStore, type Deco, type GalleryEntry, type ResultData, type Rgb, type SessionPhase } from '../store';
import { isCueName, playCue, playSfx, setAmbient } from '../audio/sound';

let socket: Socket | null = null;
let unlockTimer: ReturnType<typeof setTimeout> | undefined;
let flashTimer: ReturnType<typeof setTimeout> | undefined;

function flash(color: string): void {
  useUiStore.getState().setFlash(color);
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => useUiStore.getState().clearFlash(), 900);
}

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
  socket.on('full', ({ capacity }: { count: number; capacity: number }) => {
    useUiStore.getState().setCapacity(capacity);
    useUiStore.getState().setPhase('full');
  });
  socket.on('players', ({ count, capacity }: { count: number; capacity: number }) => {
    useUiStore.getState().setWaitingCount(count);
    useUiStore.getState().setCapacity(capacity);
  });
  socket.on('dropped', ({ cooldown }: { cooldown: number }) => {
    useUiStore.getState().setLocked(true);
    clearTimeout(unlockTimer);
    unlockTimer = setTimeout(() => useUiStore.getState().setLocked(false), cooldown);
  });
  socket.on('cooldown', () => {
    /* server rejected: stay locked visual */
  });

  // --- generation cycle ---
  socket.on(
    'phase',
    ({ phase, gen, endsAt, duration, seeds }: { phase: SessionPhase; gen: number; endsAt: number; duration: number; seeds: number }) => {
      const prev = useUiStore.getState().sessionPhase;
      useUiStore.getState().setSession(phase, gen, endsAt, duration || 60000, seeds);
      if (phase !== prev) {
        if (phase === 'result') {
          playSfx('reveal');
          setAmbient(false);
        } else {
          playSfx('reveal', { rate: 1.4, gain: 0.6 });
          setAmbient(true);
        }
      }
    },
  );
  socket.on('result', (result: ResultData) => {
    useUiStore.getState().setResult(result);
  });
  socket.on('gallery', (gallery: GalleryEntry[]) => {
    useUiStore.getState().setGallery(gallery);
  });
  socket.on('seeds', ({ count }: { count: number }) => {
    useUiStore.getState().setSeedsCount(count);
  });

  // --- sound cues relayed from Unreal (collision / season / background) ---
  socket.on('cue', ({ name }: { name: string }) => {
    if (isCueName(name)) playCue(name);
  });

  // --- crowd feedback ---
  socket.on('peerDrop', ({ x, color }: { x: number; color: string }) => {
    rippleBus.fire?.(x, color);
  });
  socket.on('pairHit', ({ color }: { color: string }) => {
    flash(color);
    playSfx('pair');
    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
  });
  socket.on('reacted', () => {
    flash('#ffffff');
    playSfx('seed', { rate: 1.2 });
    if (navigator.vibrate) navigator.vibrate(20);
  });

  socket.on('disconnect', () => {
    useUiStore.getState().setPhase('disconnected');
  });

  // free the slot immediately when the tab is closed/left (slots are finite — don't hold one hostage),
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

export function sendCard(deco: Deco[]): void {
  socket?.emit('saveCard', { deco });
}

export function sendReact(gen: number, card: number): void {
  socket?.emit('react', { gen, card });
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
