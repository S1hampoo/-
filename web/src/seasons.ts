// 계절 4팀 — 폰이 아는 모든 계절 데이터의 정본.
// `id`와 `color`는 서버 `TEAMS`와 짝이며, 색은 서버 `joined`/`teams` 페이로드가 정본이다
// (여기 값은 팀을 고르기 전 오프닝 화면이 미리 칠하기 위한 사본).

export type SeasonId = 'spring' | 'summer' | 'fall' | 'winter';

export interface Sentence {
  /** 준혁 「문장 변수」 표의 변수명. 서버가 이 이름 그대로 UE로 쏘므로 계약이다 */
  id: string;
  /** 폰 버튼에 찍히는 문장. UE가 사이니지에 그리는 문구는 엔진 쪽 정본이다 */
  text: string;
}

export interface Season {
  id: SeasonId;
  ko: string;
  /** 계절 키컬러 = UE가 칠하는 공 색. 준혁 「색깔」 시트의 큰 네모 (2026-08-11) */
  color: string;
  /**
   * 배경 그라데이션 (위→아래). "밝고 선명·저명도 지양"이 공모 요강 명시 조건.
   * 해민 2026-08-11: 계절 보조색은 UI에 쓰지 않는다 — 키컬러를 흰색과 섞은 값만 쓴다.
   */
  grad: readonly string[];
  /** 플레이 화면 상단 명언 — 라운드마다 순환 */
  quotes: readonly string[];
  /**
   * 결과 화면 음식 아홉 종. 인덱스가 그대로 `/food/{id}-{n+1}.jpg`이고, 펀치라인의
   * 요리 이름도 여기서 나온다 — 사진과 이름이 갈리지 않게 한 배열이 둘 다 쥔다.
   * 1~5는 서로 다른 메뉴, 6~9는 1번 메뉴의 구도 배리라 이름이 1번과 같다.
   */
  dishes: readonly string[];
  /** 재료 토이 색 (밥·고기·야채·소스 순서 아님 — 계절 팔레트) */
  toys: readonly string[];
  /** 문장 칩 5개 (준혁 「문장 변수」 2026-08-07) */
  sentences: readonly Sentence[];
  /**
   * 준혁 「볼」 에셋 시트의 색 이름. `/balls/{asset}_{sphere|star|coil}.png`로 잘라뒀고
   * 씬에 뜨는 입체 요소가 이걸 쓴다 — 절차적으로 그리던 구·캡슐·링을 대체한다.
   * 판정은 시트에서 직접 샘플한 구의 본체색으로 했다 (초록 #58F800 · 파랑 #0090F8 ·
   * 주황 #F8D000 · 흰 #E8E8E8).
   */
  asset: 'green' | 'blue' | 'orange' | 'white';
}

export const SEASONS: readonly Season[] = [
  {
    id: 'spring',
    ko: '봄',
    asset: 'green',
    color: '#00FF0A',
    // 중간 스톱은 키컬러를 흰색과 60% 섞은 기계적 값이다 (새로 고른 색이 아니다)
    grad: ['#00FF0A', '#99FF9D', '#E6FFE8', '#FFFFFF'],
    quotes: ['봄에는 배가 고파', '꽃잎도 결국 한 숟갈', '겨울이 길수록 봄은 달다'],
    dishes: [
      '비빔밥',
      '쑥국',
      '화전',
      '주꾸미볶음',
      '냉이된장찌개',
      '비빔밥',
      '비빔밥',
      '비빔밥',
      '비빔밥',
    ],
    toys: ['#00FF0A', '#99FF9D', '#FFFFFF', '#E6FFE8'],
    sentences: [
      { id: 'S_1', text: '벚꽃 보면 다 용서됨' },
      { id: 'S_2', text: '반팔 직전이 최고임' },
      { id: 'S_3', text: '살 것 같은 계절임' },
      { id: 'S_4', text: '꽃냄새에 미쳐버림' },
      { id: 'S_5', text: '옷장이 다 예뻐짐' },
    ],
  },
  {
    id: 'summer',
    ko: '여름',
    asset: 'blue',
    color: '#0073FF',
    grad: ['#0073FF', '#99C7FF', '#E0EEFF', '#FFFFFF'],
    quotes: ['더울수록 뜨겁게 먹는다', '여름은 그릇째 들이켜는 계절', '땀도 간이 맞아야 한다'],
    dishes: [
      '냉면',
      '콩국수',
      '삼계탕',
      '팥빙수',
      '오이냉국',
      '냉면',
      '냉면',
      '냉면',
      '냉면',
    ],
    toys: ['#0073FF', '#99C7FF', '#FFFFFF', '#E0EEFF'],
    sentences: [
      { id: 'SS_1', text: '밤바다가 다 설명함' },
      { id: 'SS_2', text: '아아 원샷 각 나옴' },
      { id: 'SS_3', text: '휴가 생각에 삶' },
      { id: 'SS_4', text: '옷 고민 제로임' },
      { id: 'SS_5', text: '해 길어서 좋음' },
    ],
  },
  {
    id: 'fall',
    ko: '가을',
    asset: 'orange',
    color: '#FF3800',
    grad: ['#FF3800', '#FFAF99', '#FFE7E0', '#FFFFFF'],
    quotes: ['익은 것들은 전부 노랗다', '가을은 남의 밥그릇이 커 보이는 계절', '떨어지기 전에 한 입'],
    dishes: [
      '솥밥',
      '전어구이',
      '송편',
      '대하구이',
      '추어탕',
      '솥밥',
      '솥밥',
      '솥밥',
      '솥밥',
    ],
    toys: ['#FF3800', '#FFAF99', '#FFFFFF', '#FFE7E0'],
    // 08-07 표의 F_1~F_5는 여름 SS_1~SS_5와 다섯 줄 전부 같았다(복붙 사고). 준혁 갱신본
    // 「문장 변수」(2026-08-12)로 다섯 줄 교체 — 변수명은 계약이라 그대로다.
    sentences: [
      { id: 'F_1', text: '하늘이 다 화보임' },
      { id: 'F_2', text: '감성이 절로 생김' },
      { id: 'F_3', text: '괜히 센치해짐' },
      { id: 'F_4', text: '바람 냄새 좋음' },
      { id: 'F_5', text: '옷 고르는 맛이 남' },
    ],
  },
  {
    id: 'winter',
    ko: '겨울',
    asset: 'white',
    // 시트의 겨울 큰 네모는 FFFFFF**00** — 알파가 0이다. 공 색은 흰색으로 읽었고,
    // 준혁 확인이 필요하다. 흰 채움 위 글자색은 inkOn()이 검정으로 잡아준다.
    color: '#FFFFFF',
    grad: ['#FFFFFF', '#F2F5F8', '#E8EEF4', '#FFFFFF'],
    quotes: ['식기 전에 먹어', '겨울은 김이 나는 쪽으로 걷는 계절', '뜨거운 게 곧 다정한 것'],
    dishes: [
      '국밥',
      '붕어빵',
      '만둣국',
      '어묵탕',
      '팥죽',
      '국밥',
      '국밥',
      '국밥',
      '국밥',
    ],
    toys: ['#FFFFFF', '#E8EEF4', '#F2F5F8', '#FFFFFF'],
    sentences: [
      { id: 'W_1', text: '붕어빵이 다 함' },
      { id: 'W_2', text: '눈밭이 다 정화함' },
      { id: 'W_3', text: '눈사람 보면 힐링' },
      { id: 'W_4', text: '입김도 낭만임' },
      { id: 'W_5', text: '안씻어도 안 들킴' },
    ],
  },
];

/**
 * 오프닝 배경 (해민 2026-08-12). 계절을 고르기 전에는 어느 계절도 아니어야 하는데
 * `season(null)`이 봄을 돌려주는 바람에 배경이 봄 키컬러와 같은 초록이었다.
 * 값은 08-03 모바일 UI v1의 Good Luck 發發發 포스터 그라데이션을 그대로 회수한 것
 * (커밋 f403736 `GradientBg.tsx`) — 핫핑크 → 소프트핑크 → 흰 → 노랑 → 초록.
 * 원본 정지점은 0/.26/.5/.72/1 이고 여기서는 균등 배분이라 최대 3% 밀린다.
 */
export const OPENING_GRAD: readonly string[] = ['#ff2fb3', '#ff9fd8', '#ffffff', '#ffe83a', '#2fd05e'];

/**
 * 오프닝 토이 색. 준혁 볼 에셋에 분홍이 없어 흰 에셋에 곱하기로 색을 입힌다 —
 * 흰 스프라이트 × 색 = 그 색 구슬이라 입체 음영이 살아 있다. 위 포스터 팔레트에서 골랐다.
 */
export const OPENING_TOY_TINTS: readonly string[] = ['#ff3fd8', '#ffffff', '#2fd05e'];

export const SEASON_BY_ID = new Map(SEASONS.map((s) => [s.id, s]));

export function season(id: SeasonId | null): Season {
  return (id && SEASON_BY_ID.get(id)) || SEASONS[0];
}

/**
 * 와이어프레임의 "( 봄 향기를 머금은 여름 덮밥~ )" — 2위 계절이 1위 계절의 밥에 향으로 얹힌다.
 * `variant`는 결과 화면에 실제로 뜬 사진의 인덱스다. 이름과 사진이 같은 배열에서 나오므로
 * 「비빔밥」이라 부르는데 화면엔 화전이 떠 있는 일이 생기지 않는다.
 */
export function dishName(order: readonly SeasonId[], variant = 0): string {
  const first = SEASON_BY_ID.get(order[0]);
  const second = SEASON_BY_ID.get(order[1]);
  if (!first) return '';
  const dish = first.dishes[variant % first.dishes.length];
  if (!second) return `${first.ko} ${dish}`;
  return `${second.ko} 향기를 머금은 ${first.ko} ${dish}`;
}

/**
 * 채움색 위에 올릴 글자색. 키컬러가 형광(봄 `#00FF0A`)이거나 흰색(겨울)이라 하나로 고정하면
 * 한쪽이 반드시 안 읽힌다. 상대 휘도로 기계적으로 고른 값이지 내가 고른 색이 아니다.
 */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return L > 0.45 ? '#141414' : '#FFFFFF';
}

/** 라운드 번호로 명언을 고른다 — 폰마다 같은 문장이 뜨도록 난수를 쓰지 않는다 */
export function quoteFor(s: Season, round: number): string {
  return s.quotes[Math.abs(round) % s.quotes.length];
}
