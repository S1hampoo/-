import { create } from 'zustand';
import type { SeasonId } from './seasons';

export type Conn = 'connecting' | 'ready' | 'disconnected';
export type Phase = 'play' | 'result';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export type TeamTally = Record<SeasonId, number>;

export interface Rank {
  round: number;
  order: SeasonId[];
  /** 'engine' = UE가 보낸 순위, 'server' = 드롭 수 폴백 (UE 미접속 시) */
  source: 'engine' | 'server';
  scores: TeamTally;
}

const ZERO: TeamTally = { spring: 0, summer: 0, fall: 0, winter: 0 };

interface UiState {
  conn: Conn;
  /** 내가 고른 계절. null이면 화면은 오프닝에 머문다 */
  team: SeasonId | null;
  accent: string;
  accentRgb: Rgb;
  locked: boolean;
  /** 문장 버튼 쿨다운 — 드롭(`locked`)과 따로 돈다. 서버 'sentenceSent'가 연다 */
  sentenceLocked: boolean;
  /** 사이니지 엔진 접속 여부. false면 폰이 로컬 타이머로 연출을 스스로 완결한다 */
  engine: boolean;
  /**
   * 결과를 한 번 본 폰은 여기 머문다 (준혁 0811 "20초 후 자동 재참여인데 이거는 막고").
   * 서버 사이클은 계속 돌지만 화면이 따라가지 않는다 — 다시 하려면 명시적으로 나가야 한다.
   */
  ended: boolean;
  /** 방금 던진 공의 에코가 안 왔다 — 성공을 위조하지 않고 이걸 띄운다 */
  signageMiss: boolean;
  /** 지금 사이니지에 떠 있는 문장 id (엔진이 알려준 것) */
  signageSentence: string | null;
  phase: Phase;
  round: number;
  endsAt: number;
  duration: number;
  /** 조리의 단계 인덱스 (밥·고기·야채·소스) */
  stage: number;
  stages: string[];
  scores: TeamTally;
  players: TeamTally;
  rank: Rank | null;
  setConn: (conn: Conn) => void;
  joined: (team: SeasonId, accent: string, accentRgb: Rgb) => void;
  setLocked: (locked: boolean) => void;
  setSentenceLocked: (sentenceLocked: boolean) => void;
  setSignageMiss: (signageMiss: boolean) => void;
  /** 「다시 하기」 — 엔드 화면을 풀고 서버 페이즈를 다시 따라간다 */
  restart: () => void;
  setSignageSentence: (signageSentence: string | null) => void;
  setState: (s: {
    phase: Phase;
    round: number;
    endsAt: number;
    duration: number;
    stage: number;
    stages: string[];
    engine?: boolean;
  }) => void;
  setTeams: (scores: TeamTally, players: TeamTally) => void;
  setRank: (rank: Rank) => void;
}

export const useUiStore = create<UiState>((set) => ({
  conn: 'connecting',
  team: null,
  accent: '#FC016E',
  accentRgb: { r: 0.988, g: 0.004, b: 0.431 },
  locked: false,
  sentenceLocked: false,
  engine: false,
  ended: false,
  signageMiss: false,
  signageSentence: null,
  phase: 'play',
  round: 1,
  endsAt: 0,
  duration: 60000,
  stage: 0,
  stages: ['밥', '고기', '야채', '소스'],
  scores: { ...ZERO },
  players: { ...ZERO },
  rank: null,
  setConn: (conn) => set({ conn }),
  joined: (team, accent, accentRgb) => set({ team, accent, accentRgb }),
  setLocked: (locked) => set({ locked }),
  setSentenceLocked: (sentenceLocked) => set({ sentenceLocked }),
  setSignageMiss: (signageMiss) => set({ signageMiss }),
  restart: () => set({ ended: false, rank: null }),
  setSignageSentence: (signageSentence) => set({ signageSentence }),
  // engine은 옛 서버(필드 없음)에 붙어도 화면이 안 죽도록 기본 false로 흡수한다
  setState: ({ engine, ...rest }) =>
    // result를 한 번 보면 ended가 서고, 그 뒤로는 서버가 play로 돌아와도 화면이 안 따라간다
    set((prev) => ({ ...rest, engine: !!engine, ended: prev.ended || rest.phase === 'result' })),
  setTeams: (scores, players) => set({ scores, players }),
  setRank: (rank) => set({ rank }),
}));
