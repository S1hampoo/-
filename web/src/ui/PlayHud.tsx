import { useEffect, useRef, useState } from 'react';
import { useUiStore } from '../store';
import { isMuted, toggleMute } from '../audio/sound';
import { SEASONS, quoteFor, season } from '../seasons';

function MuteButton() {
  const [muted, setMuted] = useState(isMuted());
  return (
    <button className="sticker mutebtn" onPointerDown={() => setMuted(toggleMute())}>
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

// round progress bar pinned to the very top — drains as the round runs out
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

// <플레이 화면> — 계절 명언 · 팀 점수 · 조리의 단계. 터치 입력은 <Pad/>가 받는다.
export function PlayHud() {
  const team = useUiStore((s) => s.team);
  const accent = useUiStore((s) => s.accent);
  const conn = useUiStore((s) => s.conn);
  const round = useUiStore((s) => s.round);
  const endsAt = useUiStore((s) => s.endsAt);
  const duration = useUiStore((s) => s.duration);
  const stage = useUiStore((s) => s.stage);
  const stages = useUiStore((s) => s.stages);
  const scores = useUiStore((s) => s.scores);
  const mine = season(team);

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent);
  }, [accent]);

  return (
    <div className="hud">
      <TimeBar endsAt={endsAt} duration={duration} />

      <div className="topbar">
        <div className="sticker badge">
          <span className="dot" />
          {mine.ko} 팀
        </div>
        <div className="sticker status round">
          R{round} · <Countdown endsAt={endsAt} />
        </div>
      </div>
      <MuteButton />

      {/* 계절 관련 명언 */}
      <div className="quote">{quoteFor(mine, round)}</div>

      {/* 팀 점수 — 내 계절이 굵게 */}
      <div className="scoreboard">
        {SEASONS.map((s) => (
          <div key={s.id} className={`scorerow${s.id === team ? ' me' : ''}`} style={{ '--c': s.color } as React.CSSProperties}>
            <span className="scoreko">{s.ko}</span>
            <span className="scorebar">
              <i style={{ width: `${pct(scores[s.id], scores)}%` }} />
            </span>
            <span className="scoren">{scores[s.id]}</span>
          </div>
        ))}
      </div>

      {/* 조리의 단계 — 밥 → 고기 → 야채 → 소스 */}
      <div className="stages">
        {stages.map((label, i) => (
          <span key={label} className={`stagechip${i === stage ? ' on' : ''}${i < stage ? ' done' : ''}`}>
            {label}
          </span>
        ))}
      </div>

      <div className="sticker hint">터치한 위치로 떨어져요 · 아래로 튕기면 세게 ✦</div>

      {conn === 'disconnected' && (
        <div className="overlay">
          <div className="sticker title">연결 끊김</div>
          <div className="sticker desc">
            네트워크를 확인하세요.
            <br />
            자동으로 다시 연결합니다.
          </div>
        </div>
      )}
    </div>
  );
}

// 막대는 1등 대비 비율이다 — 절대값이면 초반 0~2점 구간에서 아무것도 안 움직인다
function pct(n: number, all: Record<string, number>): number {
  const max = Math.max(1, ...Object.values(all));
  return Math.round((n / max) * 100);
}
