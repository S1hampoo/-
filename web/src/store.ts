import { create } from 'zustand';

export type Phase = 'connecting' | 'waiting' | 'playing' | 'full' | 'disconnected';
export type SessionPhase = 'live' | 'result';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

// sticker placement on a result card — positions normalized 0..1, no free text by design
export interface Deco {
  k: number; // 0 donut · 1 ball · 2 dice · 3 cross · 4 star
  x: number;
  y: number;
  s: number;
}

export interface MyDrop {
  x: number;
  force: number;
}

export interface ResultData {
  gen: number;
  total: number;
  players: number;
  mine: MyDrop[];
}

export interface GalleryCard {
  slotId: string;
  color: string;
  deco: Deco[];
}

export interface GalleryEntry {
  gen: number;
  total: number;
  players: number;
  dropsSample: Array<{ x: number; c: string }>;
  cards: GalleryCard[];
}

const MAX_DECO = 24;

interface UiState {
  phase: Phase;
  playerId: string;
  accent: string;
  accentRgb: Rgb;
  waitingCount: number;
  capacity: number;
  locked: boolean;
  sessionPhase: SessionPhase;
  gen: number;
  endsAt: number;
  duration: number;
  seedsCount: number;
  result: ResultData | null;
  gallery: GalleryEntry[];
  galleryOpen: boolean;
  deco: Deco[];
  flash: { color: string; t: number } | null;
  setPhase: (phase: Phase) => void;
  assigned: (playerId: string, accent: string, accentRgb: Rgb) => void;
  setWaitingCount: (waitingCount: number) => void;
  setCapacity: (capacity: number) => void;
  setLocked: (locked: boolean) => void;
  setSession: (sessionPhase: SessionPhase, gen: number, endsAt: number, duration: number, seedsCount: number) => void;
  setResult: (result: ResultData | null) => void;
  setGallery: (gallery: GalleryEntry[]) => void;
  setGalleryOpen: (galleryOpen: boolean) => void;
  addDeco: (deco: Deco) => void;
  clearDeco: () => void;
  setSeedsCount: (seedsCount: number) => void;
  setFlash: (color: string) => void;
  clearFlash: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  phase: 'connecting',
  playerId: '–',
  accent: '#ff3fd8',
  accentRgb: { r: 1, g: 0.25, b: 0.85 },
  waitingCount: 0,
  capacity: 10, // overwritten by the server's first 'players' — mirrors SLOTS.length
  locked: false,
  sessionPhase: 'live',
  gen: 1,
  endsAt: 0,
  duration: 60000,
  seedsCount: 0,
  result: null,
  gallery: [],
  galleryOpen: false,
  deco: [],
  flash: null,
  setPhase: (phase) => set({ phase }),
  assigned: (playerId, accent, accentRgb) => set({ phase: 'playing', playerId, accent, accentRgb }),
  setWaitingCount: (waitingCount) => set({ waitingCount }),
  setCapacity: (capacity) => set({ capacity }),
  setLocked: (locked) => set({ locked }),
  setSession: (sessionPhase, gen, endsAt, duration, seedsCount) =>
    sessionPhase === 'live'
      ? set({ sessionPhase, gen, endsAt, duration, seedsCount, result: null, deco: [], galleryOpen: false })
      : set({ sessionPhase, gen, endsAt, duration, seedsCount }),
  setResult: (result) => set({ result }),
  setGallery: (gallery) => set({ gallery }),
  setGalleryOpen: (galleryOpen) => set({ galleryOpen }),
  addDeco: (deco) => set((s) => (s.deco.length >= MAX_DECO ? s : { deco: [...s.deco, deco] })),
  clearDeco: () => set({ deco: [] }),
  setSeedsCount: (seedsCount) => set({ seedsCount }),
  setFlash: (color) => set({ flash: { color, t: Date.now() } }),
  clearFlash: () => set({ flash: null }),
}));
