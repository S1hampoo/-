import { useUiStore } from '../store';

// 준혁's real sounds (사운드 블루프린트): background loops, effect_n fires on a collision
// in UE, the four seasons on a season change. All of them arrive as 'cue' over the socket.
// Short cues stay WAV so the attack lands sample-accurate — mp3 pads the head with silence.
const CUE_FILES = {
  Background: 'background.mp3',
  Effect_1: 'effect_1.wav',
  Effect_2: 'effect_2.wav',
  Effect_3: 'effect_3.wav',
  Effect_4: 'effect_4.wav',
  Effect_5: 'effect_5.wav',
  Effect_6: 'effect_6.wav',
  Effect_7: 'effect_7.wav',
  Spring: 'spring.wav',
  Summer: 'summer.wav',
  Fall: 'fall.wav',
  Winter: 'winter.wav',
} as const;
export type CueName = keyof typeof CUE_FILES;

// Phone-local UI feedback — no counterpart in the blueprint, still the carved placeholders.
const SFX_NAMES = ['tap', 'pair', 'reveal', 'seed'] as const;
export type SfxName = (typeof SFX_NAMES)[number];

const AMBIENT_GAIN = 0.22;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
const buffers = new Map<string, AudioBuffer>();
let ambientSrc: AudioBufferSourceNode | null = null;
let ambientGain: GainNode | null = null;

async function load(c: AudioContext, key: string, file: string): Promise<void> {
  try {
    const res = await fetch(`/sfx/${file}`);
    if (!res.ok) throw new Error(`sfx ${key}: ${res.status}`);
    buffers.set(key, await c.decodeAudioData(await res.arrayBuffer()));
  } catch (err) {
    console.warn('sfx load failed', key, err);
  }
}

async function loadAll(c: AudioContext): Promise<void> {
  // The short cues first: they're the ones that must answer a touch or a hit right away.
  // Background is ~1.3MB and only has to be there before the loop starts, so it trails.
  const short = Object.entries(CUE_FILES).filter(([key]) => key !== 'Background');
  await Promise.all([
    ...SFX_NAMES.map((name) => load(c, name, `${name}.mp3`)),
    ...short.map(([key, file]) => load(c, key, file)),
  ]);
  await load(c, 'Background', CUE_FILES.Background);
  // ambience may have been requested before the buffer arrived
  if (useUiStore.getState().sessionPhase === 'live') setAmbient(true);
}

// must be called from a user gesture — iOS keeps the context suspended until then.
// safe to call repeatedly; it only resumes while the context is suspended.
export function unlockAudio(): void {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    void loadAll(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function playSfx(name: SfxName, opts: { rate?: number; gain?: number } = {}): void {
  if (!ctx || !master) return;
  const buffer = buffers.get(name);
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = opts.rate ?? 1;
  const g = ctx.createGain();
  g.gain.value = opts.gain ?? 1;
  src.connect(g);
  g.connect(master);
  src.start();
}

// A cue from Unreal. Background means "start the loop"; everything else is a one-shot.
export function playCue(name: CueName): void {
  if (name === 'Background') {
    setAmbient(true);
    return;
  }
  if (!ctx || !master) return;
  const buffer = buffers.get(name);
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.value = 1;
  src.connect(g);
  g.connect(master);
  src.start();
}

export function isCueName(name: unknown): name is CueName {
  return typeof name === 'string' && name in CUE_FILES;
}

export function setAmbient(on: boolean): void {
  if (!ctx || !master) return;
  if (on) {
    if (ambientSrc) return;
    const buffer = buffers.get('Background');
    if (!buffer) return;
    ambientSrc = ctx.createBufferSource();
    ambientSrc.buffer = buffer;
    ambientSrc.loop = true;
    ambientGain = ctx.createGain();
    ambientGain.gain.setValueAtTime(0, ctx.currentTime);
    ambientGain.gain.linearRampToValueAtTime(AMBIENT_GAIN, ctx.currentTime + 1.2);
    ambientSrc.connect(ambientGain);
    ambientGain.connect(master);
    ambientSrc.start();
  } else if (ambientSrc && ambientGain) {
    const src = ambientSrc;
    const g = ambientGain;
    ambientSrc = null;
    ambientGain = null;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => src.stop(), 900);
  }
}

export function toggleMute(): boolean {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}

export function isMuted(): boolean {
  return muted;
}
