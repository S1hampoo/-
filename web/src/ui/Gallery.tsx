import { useState } from 'react';
import { useUiStore } from '../store';
import { sendReact } from '../net/socket';
import { playSfx } from '../audio/sound';

const GLYPHS = ['🍩', '🔵', '🎲', '✚', '✦'];

export function Gallery() {
  const open = useUiStore((s) => s.galleryOpen);
  const setOpen = useUiStore((s) => s.setGalleryOpen);
  const gallery = useUiStore((s) => s.gallery);
  const [reacted, setReacted] = useState<string | null>(null);

  if (!open) return null;

  function react(gen: number, card: number): void {
    sendReact(gen, card);
    setReacted(`${gen}-${card}`);
    playSfx('seed');
    if (navigator.vibrate) navigator.vibrate(15);
  }

  return (
    <div className="gallery">
      <div className="galleryhead">
        <div className="sticker gtitle">세대 갤러리</div>
        <button className="sticker btn" onPointerDown={() => setOpen(false)}>
          닫기 ✕
        </button>
      </div>
      <div className="gallerybody">
        {gallery.length === 0 && <div className="sticker gempty">아직 태어난 생물체가 없어요</div>}
        {gallery.map((e) => (
          <div className="genblock" key={e.gen}>
            <div className="sticker genhead">
              GEN {e.gen} · {e.total} drops · {e.players}명
            </div>
            <div className="dotstrip">
              {e.dropsSample.map((d, i) => (
                <span key={i} className="dot" style={{ left: `${((d.x + 10) / 20) * 100}%`, background: d.c }} />
              ))}
            </div>
            {e.cards.length > 0 && (
              <div className="cardrow">
                {e.cards.map((c, i) => (
                  <button
                    key={i}
                    className="sticker cardtile"
                    style={{ boxShadow: `0 4px 0 ${c.color}` }}
                    onPointerDown={() => react(e.gen, i)}
                  >
                    <span className="cardpid" style={{ color: c.color }}>
                      {c.slotId}
                    </span>
                    <span className="cardglyphs">{c.deco.length ? c.deco.map((d) => GLYPHS[d.k]).join('') : '·'}</span>
                    <span className="cardhint">{reacted === `${e.gen}-${i}` ? '씨앗 심음 ✦' : '탭 = 다음 세대 씨앗'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
