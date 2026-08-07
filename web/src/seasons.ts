// 계절 4팀 — 폰이 아는 모든 계절 데이터의 정본.
// `id`와 `color`는 서버 `TEAMS`와 짝이며, 색은 서버 `joined`/`teams` 페이로드가 정본이다
// (여기 값은 팀을 고르기 전 오프닝 화면이 미리 칠하기 위한 사본).

export type SeasonId = 'spring' | 'summer' | 'fall' | 'winter';

export interface Season {
  id: SeasonId;
  ko: string;
  color: string;
  /** 배경 그라데이션 (위→아래). "밝고 선명·저명도 지양"이 공모 요강 명시 조건 */
  grad: readonly string[];
  /** 플레이 화면 상단 명언 — 라운드마다 순환 */
  quotes: readonly string[];
  /** 결과 요리 이름의 밥 종류: "<2위> 향기를 머금은 <1위> <dish>" */
  dish: string;
  /** 재료 토이 색 (밥·고기·야채·소스 순서 아님 — 계절 팔레트) */
  toys: readonly string[];
}

export const SEASONS: readonly Season[] = [
  {
    id: 'spring',
    ko: '봄',
    color: '#FC016E',
    grad: ['#FF6FC0', '#FFD6EC', '#FFFFFF', '#C7F5A0'],
    quotes: ['봄에는 배가 고파', '꽃잎도 결국 한 숟갈', '겨울이 길수록 봄은 달다'],
    dish: '비빔밥',
    toys: ['#FC016E', '#FFB6DE', '#FFFFFF', '#8FE06A'],
  },
  {
    id: 'summer',
    ko: '여름',
    color: '#00BEAD',
    grad: ['#00E1C6', '#9FF6EA', '#FFFFFF', '#FFF06A'],
    quotes: ['더울수록 뜨겁게 먹는다', '여름은 그릇째 들이켜는 계절', '땀도 간이 맞아야 한다'],
    dish: '덮밥',
    toys: ['#00BEAD', '#7EDD00', '#FFFFFF', '#FFE83A'],
  },
  {
    id: 'fall',
    ko: '가을',
    color: '#FF8500',
    grad: ['#FF6A00', '#FFB24D', '#FFF1CC', '#FFD93B'],
    quotes: ['익은 것들은 전부 노랗다', '가을은 남의 밥그릇이 커 보이는 계절', '떨어지기 전에 한 입'],
    dish: '솥밥',
    toys: ['#FF8500', '#FFD93B', '#FFFFFF', '#E0503A'],
  },
  {
    id: 'winter',
    ko: '겨울',
    color: '#1BB5FE',
    grad: ['#5AC8FF', '#C8EEFF', '#FFFFFF', '#E4DBFF'],
    quotes: ['식기 전에 먹어', '겨울은 김이 나는 쪽으로 걷는 계절', '뜨거운 게 곧 다정한 것'],
    dish: '국밥',
    toys: ['#1BB5FE', '#C8EEFF', '#FFFFFF', '#8FA8FF'],
  },
];

export const SEASON_BY_ID = new Map(SEASONS.map((s) => [s.id, s]));

export function season(id: SeasonId | null): Season {
  return (id && SEASON_BY_ID.get(id)) || SEASONS[0];
}

/** 와이어프레임의 "( 봄 향기를 머금은 여름 덮밥~ )" — 2위 계절이 1위 계절의 밥에 향으로 얹힌다 */
export function dishName(order: readonly SeasonId[]): string {
  const first = SEASON_BY_ID.get(order[0]);
  const second = SEASON_BY_ID.get(order[1]);
  if (!first) return '';
  if (!second) return `${first.ko} ${first.dish}`;
  return `${second.ko} 향기를 머금은 ${first.ko} ${first.dish}`;
}

/** 라운드 번호로 명언을 고른다 — 폰마다 같은 문장이 뜨도록 난수를 쓰지 않는다 */
export function quoteFor(s: Season, round: number): string {
  return s.quotes[Math.abs(round) % s.quotes.length];
}
