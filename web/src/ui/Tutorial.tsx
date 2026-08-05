import { useState } from 'react';
import { unlockAudio } from '../audio/sound';

// First screen every phone sees. It doubles as the audio gate: iOS keeps the
// AudioContext suspended until a real gesture, so the 시작하기 tap is what opens sound.
// Deliberately not persisted — a fresh page load is a fresh visitor, and the new
// visitor needs the gesture anyway.
export function Tutorial() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  function start(): void {
    unlockAudio();
    setOpen(false);
  }

  return (
    <div className="tutorial">
      <div className="tutcard">
        <div className="tuttitle">
          touch
          <br />
          everywhere!
        </div>

        <ol className="tutsteps">
          <li>
            화면을 <b>터치한 가로 위치</b>에 물방울이 떨어져요
          </li>
          <li>
            손가락을 아래로 <b>튕기면</b> 더 세게 떨어져요
          </li>
          <li>
            다 같이 한 세대를 키우고, 시간이 끝나면 <b>결과 카드</b>를 꾸며요
          </li>
        </ol>

        <div className="tutwarn">
          🔊 소리는 <b>이 폰에서</b> 납니다
          <br />
          무음 모드를 풀고 볼륨을 올려주세요
        </div>

        <button className="btn tutstart" onPointerDown={start}>
          시작하기 ✦
        </button>
      </div>
    </div>
  );
}
