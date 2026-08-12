import { useUiStore } from '../store';
import { SEASONS, inkOn, type SeasonId } from '../seasons';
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
        {/* 작품명 (해민 2026-08-11 확정) — 프로토타입 시절 "drop", 08-05의 "touch everywhere"를
            차례로 대체한다. season의 이중 의미(계절/간하다)가 한글 부제와 그대로 겹친다. */}
        {/* 웹폰트 렌더가 아니라 해민이 준 시안 이미지를 두 단어로 잘라 쌓는다
            (해민 2026-08-12). 점 흩뿌림·연둣빛 획·그림자가 이미 구워져 있어
            브라우저마다 갈리던 획 렌더가 사라진다. 두 조각은 같은 배율로 잘라
            원본의 크기 관계를 그대로 쓴다 — 폭 비율 1205 : 1014. */}
        <div className="worktitle">
          <img className="titleline one" src="/title/seasoning.png" alt="SEASONING the Season!" />
          <img className="titleline two" src="/title/the-season.png" alt="" />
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
            // 흰 버튼 + 키컬러 글자였는데 겨울(#FFFFFF)에서 글자가 사라졌다. 칩과 같은
            // 처방 — 키컬러로 채우고 글자색은 휘도로 고른다. 버튼 색이 곧 내 공 색이라
            // 고르는 순간 "저 색이 내 것"이 미리 붙는 부수 효과도 있다.
            style={{ '--c': s.color, '--onc': inkOn(s.color) } as React.CSSProperties}
            disabled={conn !== 'ready'}
            onPointerDown={() => pick(s.id)}
          >
            <span className="teamko">
              <i>team</i>
              {/* 계절 이름을 요소로 감싼다 — 텍스트 노드로 두면 flex column에서
                  한글이 글자 단위로 줄바꿈돼 「여름」이 여/름으로 쪼개진다 */}
              <b>{s.ko}</b>
            </span>
            {/* 인원 줄은 0명이어도 자리를 비워둔다 — 조건부로 넣고 빼면 사람이 들어올 때마다
                버튼 높이가 튀어서 네 개가 서로 다른 크기로 흔들린다 (해민 2026-08-11) */}
            <span className="teamn">{players[s.id] > 0 ? `${players[s.id]}명` : '\u00a0'}</span>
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
