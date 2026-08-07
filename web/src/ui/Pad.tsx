import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { useUiStore } from '../store';
import { burstBus, sendDrop } from '../net/socket';
import { playSfx } from '../audio/sound';
import { launchBus } from './Launch';

const SPAWN_X_RANGE = 10;
const MAX_FLICK_V = 3.0; // px/ms considered "max force"
const TAP_FORCE = 0.2; // gentle drop when barely moved

interface Pt {
  x: number;
  y: number;
  t: number;
}

export function Pad() {
  const phase = useUiStore((s) => s.phase);
  const team = useUiStore((s) => s.team);
  const locked = useUiStore((s) => s.locked);
  const playable = !!team && phase === 'play' && !locked;

  const padRef = useRef<HTMLDivElement>(null!);
  const guideRef = useRef<HTMLDivElement>(null!);
  const xreadRef = useRef<HTMLDivElement>(null!);
  const meterRef = useRef<HTMLElement>(null!);
  const touch = useRef({
    active: false,
    start: null as Pt | null,
    last: null as Pt | null,
    samples: [] as Array<{ y: number; t: number }>,
  });

  function padX(clientX: number): number {
    const r = padRef.current.getBoundingClientRect();
    const p = (clientX - r.left) / r.width; // 0..1
    return Math.max(-SPAWN_X_RANGE, Math.min(SPAWN_X_RANGE, (p * 2 - 1) * SPAWN_X_RANGE));
  }
  function moveGuide(clientX: number): void {
    const r = padRef.current.getBoundingClientRect();
    guideRef.current.style.left = `${clientX - r.left}px`;
    guideRef.current.style.opacity = '1';
    xreadRef.current.style.opacity = '1';
    xreadRef.current.textContent = `x ${padX(clientX).toFixed(1)}`;
  }
  function instantForce(): number {
    const { samples } = touch.current;
    if (samples.length < 2) return 0;
    const a = samples[Math.max(0, samples.length - 4)];
    const b = samples[samples.length - 1];
    const dt = b.t - a.t;
    const dy = b.y - a.y; // downward positive
    const v = dt > 0 ? dy / dt : 0;
    return Math.max(0, Math.min(1, v / MAX_FLICK_V));
  }
  function resetVisuals(): void {
    guideRef.current.style.opacity = '0';
    xreadRef.current.style.opacity = '0';
    meterRef.current.style.width = '0%';
  }

  function onDown(e: PointerEvent<HTMLDivElement>): void {
    if (!playable) return;
    const t = touch.current;
    t.active = true;
    padRef.current.setPointerCapture(e.pointerId);
    t.start = t.last = { x: e.clientX, y: e.clientY, t: performance.now() };
    t.samples = [{ y: e.clientY, t: t.start.t }];
    moveGuide(e.clientX);
  }
  function onMove(e: PointerEvent<HTMLDivElement>): void {
    const t = touch.current;
    if (!t.active) return;
    t.last = { x: e.clientX, y: e.clientY, t: performance.now() };
    t.samples.push({ y: e.clientY, t: t.last.t });
    if (t.samples.length > 8) t.samples.shift();
    moveGuide(e.clientX);
    meterRef.current.style.width = `${(instantForce() * 100).toFixed(0)}%`;
  }
  function onUp(): void {
    const t = touch.current;
    if (!t.active || !t.start || !t.last) return;
    t.active = false;
    resetVisuals();

    const moved = Math.abs(t.last.y - t.start.y) + Math.abs(t.last.x - t.start.x);
    const force = moved < 12 ? TAP_FORCE : instantForce();
    const x = padX(t.last.x);

    sendDrop(x, force);
    burstBus.fire?.(t.last.x, t.last.y, force);
    launchBus.fire?.(t.last.x, t.last.y, force);
    playSfx('tap', { rate: 0.85 + force * 0.6 });
    if (navigator.vibrate) navigator.vibrate(30);
  }
  function onCancel(): void {
    touch.current.active = false;
    resetVisuals();
  }

  return (
    <div
      ref={padRef}
      className="pad"
      style={{ opacity: locked ? 0.5 : 1 }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
    >
      <div ref={guideRef} className="guide" />
      <div ref={xreadRef} className="xread">
        x 0.0
      </div>
      <div className="meter">
        <i ref={meterRef} />
      </div>
    </div>
  );
}
