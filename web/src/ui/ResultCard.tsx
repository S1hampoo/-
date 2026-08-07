import { useEffect, useState } from 'react';
import { useUiStore } from '../store';
import { dishName, season } from '../seasons';

function useCountdown(endsAt: number): number {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 500);
    return () => clearInterval(id);
  }, [endsAt]);
  return Math.ceil(left / 1000);
}

// <결과 화면> — 완성된 요리(캔버스의 <DishScene/>)와 그 이름, 그리고 계절 순위 1~4위.
export function ResultCard() {
  const rank = useUiStore((s) => s.rank);
  const team = useUiStore((s) => s.team);
  const endsAt = useUiStore((s) => s.endsAt);
  const left = useCountdown(endsAt);

  if (!rank) {
    return (
      <div className="resultcard">
        <div className="sticker next">요리를 담는 중…</div>
      </div>
    );
  }

  return (
    <div className="resultcard">
      <div className="dishname">( {dishName(rank.order)}~ )</div>

      <ol className="ranklist">
        {rank.order.map((id, i) => {
          const s = season(id);
          return (
            <li
              key={id}
              className={`rankrow${id === team ? ' me' : ''}`}
              style={{ '--c': s.color } as React.CSSProperties}
            >
              <span className="rankn">{i + 1}위</span>
              <span className="rankko">{s.ko}</span>
              <span className="rankscore">{rank.scores[id]}</span>
            </li>
          );
        })}
      </ol>

      <div className="sticker next">다음 요리 {left}초 ✦</div>
    </div>
  );
}
