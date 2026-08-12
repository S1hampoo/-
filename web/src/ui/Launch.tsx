import { useEffect, useRef } from 'react';
import { useUiStore } from '../store';

// drop -> "the ball is on its way to the signage". Replaces the freeze+RELOAD veil:
// the flight itself is the cooldown, so waiting reads as transit instead of a lockout.
// DOM nodes appended imperatively — a tap must not re-render the React tree.
export const launchBus: {
  fire: ((clientX: number, clientY: number, force: number) => void) | null;
} = { fire: null };

// 문장 버튼의 같은 동작. 공 대신 문장 자체가 날아가므로 "저 글자가 지금 사이니지로 간다"가
// 궤도로 읽힌다 — 공과 같은 소실점으로 수렴시켜 둘이 같은 곳으로 간다는 걸 맞춰둔다.
export const launchTextBus: {
  fire: ((text: string, clientX: number, clientY: number) => void) | null;
} = { fire: null };

// 도착 링. 엔진이 붙어 있으면 이걸 소켓의 'spawned' 에코가 친다 — 링이 연출이 아니라
// 악수가 된다. 엔진이 없을 때만 비행 길이에 맞춘 타이머가 대신 친다.
export const arriveBus: { fire: ((delaySec?: number) => void) | null } = { fire: null };

export function Launch() {
  const layer = useRef<HTMLDivElement>(null!);
  const accent = useUiStore((s) => s.accent);
  const accentRef = useRef(accent);
  accentRef.current = accent;

  useEffect(() => {
    const makeArrive = (delaySec = 0) => {
      const host = layer.current;
      if (!host) return;
      const arrive = document.createElement('div');
      arrive.className = 'launcharrive';
      arrive.style.setProperty('--c', accentRef.current);
      arrive.style.animationDelay = `${delaySec}s`;
      arrive.addEventListener('animationend', () => arrive.remove());
      host.appendChild(arrive);
    };
    arriveBus.fire = makeArrive;

    launchBus.fire = (clientX, clientY, force) => {
      const host = layer.current;
      if (!host) return;

      const ball = document.createElement('div');
      ball.className = 'launchball';
      // converge toward the top center as it recedes — the screen is "over there", not overhead
      ball.style.setProperty('--dx', `${((window.innerWidth / 2 - clientX) * 0.7).toFixed(0)}px`);
      // clientY는 실제 화면 좌표라 그대로, 120·크기는 설계 치수라 --u를 태운다 (해민 2026-08-12)
      ball.style.setProperty('--dy', `calc(${(-clientY).toFixed(0)}px - 120 * var(--u))`);
      ball.style.setProperty('--size', `calc(${(20 + force * 16).toFixed(0)} * var(--u))`);
      ball.style.setProperty('--c', accentRef.current);
      ball.style.left = `${clientX}px`;
      ball.style.top = `${clientY}px`;
      ball.addEventListener('animationend', () => ball.remove());
      host.appendChild(ball);

      // 엔진이 붙어 있으면 링은 안 친다 — 사이니지가 실제로 소환했다고 되쏠 때 친다.
      // 없을 때만 공이 도착할 시각에 맞춰 타이머로 (리허설·촬영이 도는 상태)
      if (!useUiStore.getState().engine) makeArrive(0.68);
    };
    launchTextBus.fire = (text, clientX, clientY) => {
      const host = layer.current;
      if (!host) return;

      const word = document.createElement('div');
      word.className = 'launchword';
      word.textContent = text;
      // 공과 같은 소실점 — 위쪽 중앙으로 모이며 작아진다
      word.style.setProperty('--dx', `${((window.innerWidth / 2 - clientX) * 0.7).toFixed(0)}px`);
      word.style.setProperty('--dy', `calc(${(-clientY).toFixed(0)}px - 120 * var(--u))`);
      word.style.setProperty('--c', accentRef.current);
      word.style.left = `${clientX}px`;
      word.style.top = `${clientY}px`;
      word.addEventListener('animationend', () => word.remove());
      host.appendChild(word);

      // 글자는 공(0.8s)보다 길게(0.9s) 더 먼 거리를 가므로 타이머 딜레이가 따로다.
      // 엔진이 있으면 'sentenceShown' 에코가 링을 친다.
      if (!useUiStore.getState().engine) makeArrive(0.76);
    };

    return () => {
      launchBus.fire = null;
      launchTextBus.fire = null;
      arriveBus.fire = null;
    };
  }, []);

  return <div ref={layer} className="launchlayer" />;
}
