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
  setState: (s: { phase: Phase; round: number; endsAt: number; duration: number; stage: number; stages: string[] }) => void;
  setTeams: (scores: TeamTally, players: TeamTally) => void;
  setRank: (rank: Rank) => void;
}

export const useUiStore = create<UiState>((set) => ({
  conn: 'connecting',
  team: null,
  accent: '#FC016E',
  accentRgb: { r: 0.988, g: 0.004, b: 0.431 },
  locked: false,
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
  setState: (s) => set(s),
  setTeams: (scores, players) => set({ scores, players }),
  setRank: (rank) => set({ rank }),
}));
