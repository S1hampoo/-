import { useEffect } from 'react';
import { useUiStore, type Phase } from '../store';

function statusText(phase: Phase, waitingCount: number): string {
  switch (phase) {
    case 'connecting':
      return '연결 중…';
    case 'waiting':
      return waitingCount > 0 ? `대기 (${waitingCount}/3)` : '대기 중…';
    case 'playing':
      return '접속됨';
    case 'full':
      return '만석';
    case 'disconnected':
      return '연결 끊김';
    default: {
      const _exhaustive: never = phase;
      return _exhaustive;
    }
  }
}

export function Hud() {
  const phase = useUiStore((s) => s.phase);
  const playerId = useUiStore((s) => s.playerId);
  const accent = useUiStore((s) => s.accent);
  const waitingCount = useUiStore((s) => s.waitingCount);
  const locked = useUiStore((s) => s.locked);

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent);
  }, [accent]);

  return (
    <div className="hud">
      <div className="topbar">
        <div className="sticker badge">
          <span className="dot" />
          {playerId}
        </div>
        <div className={`sticker status ${phase}`}>{statusText(phase, waitingCount)}</div>
      </div>

      <div className="sticker hint">터치한 위치 = 낙하 지점 · 아래로 튕기면 세게 ✦</div>

      {locked && (
        <div className="cooldown">
          <div className="sticker big">RELOAD ✦</div>
        </div>
      )}

      {phase === 'full' && (
        <div className="overlay">
          <div className="sticker title">자리 없음</div>
          <div className="sticker desc">
            지금은 3명이 플레이 중입니다.
            <br />한 명이 나가면 자동으로 참여됩니다.
          </div>
        </div>
      )}
      {phase === 'disconnected' && (
        <div className="overlay">
          <div className="sticker title">연결 끊김</div>
          <div className="sticker desc">
            네트워크를 확인하세요.
            <br />자동으로 다시 연결합니다.
          </div>
        </div>
      )}
    </div>
  );
}
