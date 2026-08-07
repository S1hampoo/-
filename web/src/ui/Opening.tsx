import { useUiStore } from '../store';
import { SEASONS, type SeasonId } from '../seasons';
import { sendJoin } from '../net/socket';
import { unlockAudio } from '../audio/sound';

// <오프닝 화면> — 설명 창 + 팀 선택 창 (준혁 0807 모바일 인터페이스).
// 계절을 고르는 탭이 오디오 언락 관문을 겸한다: 브라우저는 사용자 제스처 없이 소리를 열지
// 않는데, 이 탭은 건너뛸 수 없는 관문이라 08-05에 소리가 안 나던 경로가 여기서 닫힌다.
export function Opening() {
  const players = useUiStore((s) => s.players);
  const conn = useUiStore((s) => s.conn);

  function pick(id: SeasonId): void {
    unlockAudio();
    sendJoin(id);
  }

  return (
    <div className="opening">
      <div className="openhead">
        <div className="worktitle">
          touch
          <br />
          everywhere!
        </div>
        <div className="worksub">계절을 요리하다</div>
      </div>

      <div className="desc">
        좋아하는 계절을 담아 요리해보세요.
        <br />
        같은 계절을 고른 사람들과 한 팀이 되어,
        <br />
        화면을 터치한 만큼 재료가 쌓입니다.
      </div>

      <div className="teampick">
        {SEASONS.map((s) => (
          <button
            key={s.id}
            className="teambtn"
            style={{ '--c': s.color } as React.CSSProperties}
            disabled={conn !== 'ready'}
            onPointerDown={() => pick(s.id)}
          >
            <span className="teamko">{s.ko}</span>
            <span className="teamn">{players[s.id] > 0 ? `${players[s.id]}명` : '비어 있음'}</span>
          </button>
        ))}
      </div>

      <div className="soundnote">
        🔊 소리는 <b>이 폰에서</b> 납니다 — 무음 모드를 풀고 볼륨을 올려주세요
      </div>

      {conn !== 'ready' && <div className="connnote">{conn === 'connecting' ? '연결 중…' : '연결이 끊겼습니다. 다시 연결하는 중…'}</div>}
    </div>
  );
}
