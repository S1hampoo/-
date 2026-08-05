import { useEffect, useRef } from 'react';
import { useUiStore } from '../store';

// drop -> "the ball is on its way to the signage". Replaces the freeze+RELOAD veil:
// the flight itself is the cooldown, so waiting reads as transit instead of a lockout.
// DOM nodes appended imperatively — a tap must not re-render the React tree.
export const launchBus: {
  fire: ((clientX: number, clientY: number, force: number) => void) | null;
} = { fire: null };

export function Launch() {
  const layer = useRef<HTMLDivElement>(null!);
  const accent = useUiStore((s) => s.accent);
  const accentRef = useRef(accent);
  accentRef.current = accent;

  useEffect(() => {
    launchBus.fire = (clientX, clientY, force) => {
      const host = layer.current;
      if (!host) return;

      const ball = document.createElement('div');
      ball.className = 'launchball';
      // converge toward the top center as it recedes — the screen is "over there", not overhead
      ball.style.setProperty('--dx', `${((window.innerWidth / 2 - clientX) * 0.7).toFixed(0)}px`);
      ball.style.setProperty('--dy', `${(-(clientY + 120)).toFixed(0)}px`);
      ball.style.setProperty('--size', `${(20 + force * 16).toFixed(0)}px`);
      ball.style.setProperty('--c', accentRef.current);
      ball.style.left = `${clientX}px`;
      ball.style.top = `${clientY}px`;
      ball.addEventListener('animationend', () => ball.remove());
      host.appendChild(ball);

      // ring at the top edge, timed to when the ball gets there — the "received" beat
      const arrive = document.createElement('div');
      arrive.className = 'launcharrive';
      arrive.style.setProperty('--c', accentRef.current);
      arrive.addEventListener('animationend', () => arrive.remove());
      host.appendChild(arrive);
    };
    return () => {
      launchBus.fire = null;
    };
  }, []);

  return <div ref={layer} className="launchlayer" />;
}
