import { useUiStore } from '../store';

// Placeholder sfx carved from the UE project's StarterContent — swap the files in
// /public/sfx (same names) when 준혁's real sounds arrive; the mapping stays.
const SFX_NAMES = ['tap', 'pair', 'reveal', 'seed', 'ambient'] as const;
export type SfxName = (typeof SFX_NAMES)[number];

const AMBIENT_GAIN = 0.22;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
const buffers = new Map<SfxName, AudioBuffer>();
let ambientSrc: AudioBufferSourceNode | null = null;
let ambientGain: GainNode | null = null;

async function loadAll(c: AudioContext): Promise<void> {
  await Promise.all(
    SFX_NAMES.map(async (name) => {
      try {
        const res = await fetch(`/sfx/${name}.mp3`);
        if (!res.ok) throw new Error(`sfx ${name}: ${res.status}`);
        buffers.set(name, await c.decodeAudioData(await res.arrayBuffer()));
      } catch (err) {
        console.warn('sfx load failed', name, err);
      }
    }),
  );
  // ambience may have been requested before the buffers arrived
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

export function setAmbient(on: boolean): void {
  if (!ctx || !master) return;
  if (on) {
    if (ambientSrc) return;
    const buffer = buffers.get('ambient');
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
