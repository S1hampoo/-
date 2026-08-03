import { create } from 'zustand';

export type Phase = 'connecting' | 'waiting' | 'playing' | 'full' | 'disconnected';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface UiState {
  phase: Phase;
  playerId: string;
  accent: string;
  accentRgb: Rgb;
  waitingCount: number;
  locked: boolean;
  setPhase: (phase: Phase) => void;
  assigned: (playerId: string, accent: string, accentRgb: Rgb) => void;
  setWaitingCount: (waitingCount: number) => void;
  setLocked: (locked: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  phase: 'connecting',
  playerId: '–',
  accent: '#ff3fd8',
  accentRgb: { r: 1, g: 0.25, b: 0.85 },
  waitingCount: 0,
  locked: false,
  setPhase: (phase) => set({ phase }),
  assigned: (playerId, accent, accentRgb) => set({ phase: 'playing', playerId, accent, accentRgb }),
  setWaitingCount: (waitingCount) => set({ waitingCount }),
  setLocked: (locked) => set({ locked }),
}));
