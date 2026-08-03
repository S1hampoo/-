import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { useUiStore } from '../store';
import { playSfx } from '../audio/sound';

// result phase: every tap places a sticker on the card (kinds cycle, no free text)
export function DecoPad() {
  const addDeco = useUiStore((s) => s.addDeco);
  const count = useRef(0);

  function onDown(e: PointerEvent<HTMLDivElement>): void {
    const x = e.clientX / window.innerWidth;
    const y = e.clientY / window.innerHeight;
    addDeco({ k: count.current % 5, x, y, s: 0.8 + Math.random() * 0.6 });
    count.current += 1;
    playSfx('tap', { rate: 1.5, gain: 0.5 });
    if (navigator.vibrate) navigator.vibrate(12);
  }

  return <div className="pad" onPointerDown={onDown} />;
}
