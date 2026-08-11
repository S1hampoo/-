import { useEffect, useRef, useState } from 'react';
import { useUiStore } from '../store';
import { season } from '../seasons';
import { sendSentence } from '../net/socket';
import { playSfx } from '../audio/sound';
import { launchTextBus } from './Launch';

// 내 계절 다섯 문장 (준혁 「문장 변수」 2026-08-07). 0807 피드백 3 "계절에 대한 참여가
// 더 깊숙한 커뮤니케이션"의 자리이고, 고정 세트라 §갤러리 안전장치의 자유 텍스트 금지와
// 같은 방어선 안에 있다.
//
// 배치는 하단 고정 바가 아니라 **공 발사 영역 안에 떠 있는 것**이다 (해민 2026-08-11 정정).
// 그래서 컨테이너는 반드시 pointer-events: none이어야 한다 — 컨테이너가 이벤트를 먹으면
// 칩 사이 빈 자리를 눌러도 공이 안 나가서, 발사 영역 위에 뚜껑을 덮은 꼴이 된다.
// 칩만 auto로 되살려 "칩을 누르면 문장, 그 외엔 공"이 성립한다.
export function SentenceBar() {
  const team = useUiStore((s) => s.team);
  const locked = useUiStore((s) => s.sentenceLocked);
  const phase = useUiStore((s) => s.phase);
  const onAir = useUiStore((s) => s.signageSentence);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [sent, setSent] = useState<string | null>(null);
  const disabled = locked || phase !== 'play';

  useEffect(() => () => clearTimeout(flashTimer.current), []);

  function press(id: string, text: string, chip: HTMLElement): void {
    if (disabled) return;
    sendSentence(id);

    // 손가락 위치가 아니라 칩의 중심에서 뜬다 — 눌린 칩이 그대로 떨어져 나가는 것으로 읽히게
    const r = chip.getBoundingClientRect();
    launchTextBus.fire?.(text, r.left + r.width / 2, r.top + r.height / 2);

    setSent(id);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSent(null), 700);
    playSfx('seed', { rate: 1.1 });
    if (navigator.vibrate) navigator.vibrate(18);
  }

  return (
    <div className="sentfloat">
      {season(team).sentences.map((s) => (
        <button
          key={s.id}
          // onair = 지금 사이니지에 실제로 떠 있는 문장 (엔진이 알려준 것)
          className={`sentchip${sent === s.id ? ' sent' : ''}${onAir === s.id ? ' onair' : ''}`}
          disabled={disabled}
          onPointerDown={(e) => press(s.id, s.text, e.currentTarget)}
        >
          {s.text}
        </button>
      ))}
    </div>
  );
}
