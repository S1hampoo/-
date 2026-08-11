import { useEffect, useState } from 'react';
import { useUiStore } from '../store';
import { isMuted, toggleMute } from '../audio/sound';
import { inkOn, quoteFor, season } from '../seasons';

function MuteButton() {
  const [muted, setMuted] = useState(isMuted());
  return (
    <button className="sticker mutebtn" onPointerDown={() => setMuted(toggleMute())}>
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

// <플레이 화면> — 계절 명언 · 사이니지 상태. 터치는 <Pad/>, 문장은 <SentenceBar/>가 받는다.
// 08-11 회의로 점수판·타임바·라운드 번호·조리 단계가 전부 빠졌다: 남은 시간을 세는 것이
// 곧 시간 압력이라, 지우라는 항목과 표시하는 자리가 같았다.
export function PlayHud() {
  const team = useUiStore((s) => s.team);
  const accent = useUiStore((s) => s.accent);
  const conn = useUiStore((s) => s.conn);
  const round = useUiStore((s) => s.round);
  const engine = useUiStore((s) => s.engine);
  const miss = useUiStore((s) => s.signageMiss);
  const mine = season(team);

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--accent', accent);
    root.setProperty('--onc', inkOn(accent));
  }, [accent]);

  return (
    <div className="hud">
      <div className="topbar">
        <div className="sticker badge">
          <span className="dot" />
          {mine.ko} 팀
        </div>
        {/* 라운드 칩이 있던 자리 — 남은 시간 대신 "저기와 이어져 있나"를 띄운다 */}
        <div className={`sticker status link${engine ? ' on' : ''}`}>
          {engine ? '사이니지 연결됨' : '사이니지 대기 중'}
        </div>
      </div>
      <MuteButton />

      {/* 계절 관련 명언 */}
      <div className="quote">{quoteFor(mine, round)}</div>

      <div className="sticker hint">터치한 자리로 떨어져요 ✦</div>

      {/* 에코가 안 왔다. 성공을 위조하는 대신 이걸 띄운다 */}
      {miss && <div className="sticker missnote">사이니지 응답 없음</div>}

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
