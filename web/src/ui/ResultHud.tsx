import { useEffect, useState } from 'react';
import { useUiStore } from '../store';
import { sendCard } from '../net/socket';

function useCountdown(endsAt: number): number {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 500);
    return () => clearInterval(id);
  }, [endsAt]);
  return Math.ceil(left / 1000);
}

export function ResultHud() {
  const endsAt = useUiStore((s) => s.endsAt);
  const deco = useUiStore((s) => s.deco);
  const result = useUiStore((s) => s.result);
  const gen = useUiStore((s) => s.gen);
  const setGalleryOpen = useUiStore((s) => s.setGalleryOpen);
  const [posted, setPosted] = useState(false);
  const left = useCountdown(endsAt);

  useEffect(() => setPosted(false), [gen]);

  function download(): void {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `gen${result?.gen ?? gen}-card.png`;
    a.click();
  }

  function post(): void {
    sendCard(deco);
    setPosted(true);
  }

  return (
    <div className="resulthud">
      <div className="sticker stats">
        {result ? `${result.total} DROPS · ${result.players}명` : '이번 세대 관람'}
        {' · '}내 스티커 {deco.length}/24
      </div>
      <div className="row">
        <button className="sticker btn" onPointerDown={download}>
          이미지 저장 ↓
        </button>
        <button className="sticker btn" onPointerDown={post} disabled={posted}>
          {posted ? '갤러리에 올림 ✓' : '갤러리에 올리기'}
        </button>
        <button className="sticker btn" onPointerDown={() => setGalleryOpen(true)}>
          갤러리 ✦
        </button>
      </div>
      <div className="sticker next">다음 생물체 {left}초 · 탭해서 카드 꾸미기 ✦</div>
    </div>
  );
}
