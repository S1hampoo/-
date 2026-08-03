import { useEffect, useRef, useState } from 'react';
import { useUiStore, type Phase } from '../store';
import { isMuted, toggleMute } from '../audio/sound';

function MuteButton() {
  const [muted, setMuted] = useState(isMuted());
  return (
    <button className="sticker mutebtn" onPointerDown={() => setMuted(toggleMute())}>
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

// phase progress bar pinned to the very top — drains as the generation runs out
function TimeBar({ endsAt, duration }: { endsAt: number; duration: number }) {
  const fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      if (!fill.current) return;
      const frac = Math.max(0, Math.min(1, (endsAt - Date.now()) / Math.max(1, duration)));
      fill.current.style.width = `${(frac * 100).toFixed(1)}%`;
    }, 100);
    return () => clearInterval(id);
  }, [endsAt, duration]);
  return (
    <div className="timebar">
      <div ref={fill} className="timebarfill" />
    </div>
  );
}

function Countdown({ endsAt }: { endsAt: number }) {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 500);
    return () => clearInterval(id);
  }, [endsAt]);
  return <>{Math.ceil(left / 1000)}s</>;
}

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
  const sessionPhase = useUiStore((s) => s.sessionPhase);
  const gen = useUiStore((s) => s.gen);
  const endsAt = useUiStore((s) => s.endsAt);
  const seedsCount = useUiStore((s) => s.seedsCount);
  const flash = useUiStore((s) => s.flash);
  const live = sessionPhase === 'live';

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent);
  }, [accent]);

  const duration = useUiStore((s) => s.duration);

  return (
    <div className="hud">
      <TimeBar endsAt={endsAt} duration={duration} />
      <div className="topbar">
        <div className="sticker badge">
          <span className="dot" />
          {playerId}
        </div>
        <div className="sticker status gen">
          GEN {gen} · <Countdown endsAt={endsAt} />
        </div>
        <div className={`sticker status ${phase}`}>{statusText(phase, waitingCount)}</div>
      </div>
      <MuteButton />

      {live && <div className="dropsub">터치해서 물방울을 떨어뜨려 보세요!</div>}
      {live && <div className="droptitle">drop</div>}
      {live && seedsCount > 0 && <div className="sticker seeds">이월 씨앗 {seedsCount} ✦</div>}
      {live && <div className="sticker hint">터치한 위치 = 낙하 지점 · 아래로 튕기면 세게 ✦</div>}

      {flash && (
        <div
          className="pairflash"
          key={flash.t}
          style={{ background: `radial-gradient(circle at 50% 50%, ${flash.color}88, transparent 70%)` }}
        />
      )}

      {live && locked && (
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
