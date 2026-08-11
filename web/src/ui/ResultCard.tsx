import { useEffect, useMemo, useState } from 'react';
import { useUiStore } from '../store';
import { dishName, inkOn, season } from '../seasons';
import { composeWallpaper, download, shareOrDownload } from './wallpaper';
import { FOOD_BG } from '../foodBg';

// 계절마다 아홉 장 — 메뉴 다섯 종(1~5)과 그중 한 종의 구도 배리 넷(6~9).
// 우승 계절의 풀 안에서 무작위로 하나 (해민 2026-08-11).
const POOL = 9;

// <결과 화면> — 우승 계절의 음식 사진이 화면을 꽉 채우고, 위에 승리 한 줄,
// 아래에 배경화면 저장·공유. 순위 목록은 뺐다 (해민: "순위는 그렇게 중요하지 않다").
export function ResultCard() {
  const rank = useUiStore((s) => s.rank);
  const restart = useUiStore((s) => s.restart);
  const [busy, setBusy] = useState<null | 'save' | 'share'>(null);

  const winner = rank?.order[0] ?? null;
  // 라운드마다 한 번만 뽑는다. 뽑은 인덱스가 사진 경로와 요리 이름을 동시에 정한다
  const variant = useMemo(() => Math.floor(Math.random() * POOL), [winner, rank?.round]);

  // 결과 화면엔 <PlayHud/>가 없어서 --accent가 내 팀 색(또는 기본값)에 머문다.
  // 여기서 강조색을 쥐는 건 내 계절이 아니라 이긴 계절이다.
  useEffect(() => {
    if (!winner) return;
    const c = season(winner).color;
    const root = document.documentElement.style;
    root.setProperty('--accent', c);
    root.setProperty('--onc', inkOn(c));
  }, [winner]);

  if (!rank || !winner) {
    return (
      <div className="resultcard">
        <div className="sticker next">요리를 담는 중…</div>
      </div>
    );
  }

  const key = `${winner}-${variant + 1}`;
  const src = `/food/${key}.jpg`;
  // 사진은 잘리지 않게 온전히 보여주고, 남는 위아래를 사진 자신의 가장자리 색으로 잇는다
  const [bgTop, bgBottom] = FOOD_BG[key] ?? ['#ffffff', '#ffffff'];
  const name = dishName(rank.order, variant);
  const headline = `${season(winner).ko} 승!`;

  async function run(kind: 'save' | 'share'): Promise<void> {
    if (busy) return;
    setBusy(kind);
    try {
      const blob = await composeWallpaper(src, [bgTop, bgBottom], headline, name);
      const file = `seasoning-${winner}-${variant + 1}.jpg`;
      if (kind === 'save') download(blob, file);
      else await shareOrDownload(blob, file, `${headline} ${name}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="resultfull" style={{ background: `linear-gradient(180deg, ${bgTop}, ${bgBottom})` }}>
      {/* 사진이 화면을 채운다 — 정사각 액자가 아니라 배경 그 자체.
          정사각이라 세로 화면에선 위아래가 남고, 그 경계를 도형 띠가 덮는다. */}
      <img className="resultshot" src={src} alt={name} />
      <div className="shotband" style={{ '--strip': `url(/balls/${season(winner).asset}-strip.png)` } as React.CSSProperties}>
        <div className="shotframe top" />
        <div className="shotframe bottom" />
      </div>

      <div className="resulthead">
        <div className="winlead">이번 스테이지는…</div>
        <div className="winline">
          <b>{season(winner).ko}</b> 승!
        </div>
        <div className="winsub">{name}</div>
      </div>

      <div className="resultactions">
        <button className="actbtn" disabled={!!busy} onPointerDown={() => void run('save')}>
          {busy === 'save' ? '만드는 중…' : '배경화면 저장'}
        </button>
        <button className="actbtn" disabled={!!busy} onPointerDown={() => void run('share')}>
          {busy === 'share' ? '만드는 중…' : '공유'}
        </button>
      </div>

      {/* 자동 재참여는 막았지만 나갈 길은 있어야 한다 — 여기서만 다시 돌아간다 */}
      <button className="againbtn" onPointerDown={() => restart()}>
        다시 하기
      </button>
    </div>
  );
}
