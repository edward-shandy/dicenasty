/** What each die's throw is made of. The dearer the die, the longer its trail, the wider its waves and the bigger its landing. */
import type { DieId } from '@dicenasty/engine';

/** Cells of the painted sheet of small shapes. */
export const SHAPES = ['glow', 'leaf', 'flake', 'flame', 'star', 'smoke', 'coin', 'drop'] as const;
export type Shape = (typeof SHAPES)[number];

/** A stream of shapes shed along the way. */
export interface Shed {
  shape: Shape;
  colours: string[];
  /** Per second and die. */
  rate: number;
  size: number;
  life: number;
  /** Downward pull; below zero it rises. */
  fall: number;
}

export interface Look {
  /** Where the die stands, 0 (free) to 4: also picks its drawing in the trail and wave shaders. */
  tier: number;
  trail: { width: number; /** ms it hangs in the air */ linger: number };
  shed: Shed[];
  drops: string[];
  /** How far the wave of the hardest knock runs, how many follow each other, and its two colours. */
  wave: { far: number; count: number; colours: [string, string] };
  chips: { colours: string[]; count: number };
  /** Whether each hard knock leaves the die's emblem on the water, or only the final rest does, or nothing. */
  emblem: 'none' | 'rest' | 'knocks';
  /** Shapes thrown up around the pair once it lies still. */
  finale: (Shed & { count: number; up: number; out: number })[];
  /** ms the game waits on the result before the token walks. */
  hold: number;
  /** How dark the board turns around the landing, 0..1. */
  dark: number;
}

export const LOOKS: Record<DieId, Look> = {
  ivory: {
    tier: 0,
    trail: { width: 0.13, linger: 170 },
    shed: [],
    drops: ['#ffffff', '#d5f0ff'],
    wave: { far: 1, count: 1, colours: ['#ffffff', '#d9f3ff'] },
    chips: { colours: ['#fff6df', '#e9cf9a'], count: 4 },
    emblem: 'none',
    finale: [],
    hold: 200,
    dark: 0,
  },
  jade: {
    tier: 1,
    trail: { width: 0.23, linger: 450 },
    shed: [
      { shape: 'leaf', colours: ['#12934f', '#46c46d', '#075f38'], rate: 20, size: 0.2, life: 900, fall: 0.9 },
      { shape: 'glow', colours: ['#ffd76a'], rate: 16, size: 0.09, life: 520, fall: 0 },
    ],
    drops: ['#e8fff2', '#7fe8b2', '#35c485'],
    wave: { far: 1.35, count: 2, colours: ['#0a7a45', '#ffcb45'] },
    chips: { colours: ['#1fae78', '#0d7a53', '#7fe3b4', '#ffc94a'], count: 9 },
    emblem: 'rest',
    finale: [
      { shape: 'leaf', colours: ['#12934f', '#46c46d', '#075f38'], count: 14, rate: 0, size: 0.24, life: 1_300, fall: 1, up: 1.9, out: 1.1 },
      { shape: 'coin', colours: ['#ffcf4d'], count: 6, rate: 0, size: 0.16, life: 900, fall: 5, up: 3, out: 1 },
    ],
    hold: 240,
    dark: 0,
  },
  ice: {
    tier: 2,
    trail: { width: 0.29, linger: 620 },
    shed: [
      { shape: 'flake', colours: ['#ffffff', '#d3f1ff'], rate: 40, size: 0.19, life: 1_100, fall: 0.5 },
      { shape: 'smoke', colours: ['#e4f6ff'], rate: 16, size: 0.42, life: 800, fall: 0.2 },
      { shape: 'glow', colours: ['#8fdcff'], rate: 24, size: 0.1, life: 600, fall: 0 },
    ],
    drops: ['#ffffff', '#c4ecff', '#8ad6ff'],
    wave: { far: 1.75, count: 2, colours: ['#f4fdff', '#58bdf5'] },
    chips: { colours: ['#ffffff', '#c4ecff', '#7fcaf7'], count: 16 },
    emblem: 'knocks',
    finale: [
      { shape: 'flake', colours: ['#ffffff', '#c9eeff'], count: 34, rate: 0, size: 0.26, life: 1_700, fall: 1.1, up: 2.2, out: 1.6 },
      { shape: 'smoke', colours: ['#eefaff'], count: 12, rate: 0, size: 0.8, life: 1_100, fall: 0, up: 0.3, out: 2 },
    ],
    hold: 320,
    dark: 0.16,
  },
  lava: {
    tier: 3,
    trail: { width: 0.4, linger: 760 },
    shed: [
      { shape: 'flame', colours: ['#ff7a1a', '#ffb02e', '#ff4210'], rate: 46, size: 0.34, life: 480, fall: -1.6 },
      { shape: 'glow', colours: ['#ffb52e', '#ff5a14'], rate: 46, size: 0.09, life: 900, fall: -0.7 },
      { shape: 'smoke', colours: ['#4a3a3c'], rate: 13, size: 0.45, life: 1_000, fall: -0.8 },
    ],
    drops: ['#fff2d8', '#ffc27a', '#ff8a3a'],
    wave: { far: 2.2, count: 2, colours: ['#ff9a1f', '#e02400'] },
    chips: { colours: ['#3a2a2c', '#5b4344', '#241617'], count: 14 },
    emblem: 'knocks',
    finale: [
      { shape: 'flame', colours: ['#ff7a1a', '#ffc23d', '#ff4210'], count: 44, rate: 0, size: 0.55, life: 760, fall: -1.4, up: 2.8, out: 0.9 },
      { shape: 'glow', colours: ['#ffd05a', '#ff7a1a', '#ff4210'], count: 60, rate: 0, size: 0.12, life: 1_500, fall: 4.5, up: 5, out: 2.2 },
      { shape: 'smoke', colours: ['#54433f'], count: 9, rate: 0, size: 0.75, life: 1_400, fall: -0.5, up: 1, out: 0.7 },
    ],
    hold: 380,
    dark: 0.34,
  },
  star: {
    tier: 4,
    trail: { width: 0.52, linger: 1_000 },
    shed: [
      { shape: 'star', colours: ['#ffd44f', '#ffffff', '#ff7ad0', '#5fd0ff', '#b58cff'], rate: 70, size: 0.26, life: 1_000, fall: 0.35 },
      { shape: 'glow', colours: ['#a35cff', '#4fc3ff', '#ff6cc8'], rate: 60, size: 0.13, life: 800, fall: 0 },
    ],
    drops: ['#ffffff', '#e2b8ff', '#8fdcff', '#ffe08a'],
    wave: { far: 2.9, count: 3, colours: ['#a24bff', '#37b9ff'] },
    chips: { colours: ['#ffd44f', '#b58cff', '#66d4ff'], count: 10 },
    emblem: 'knocks',
    finale: [
      { shape: 'star', colours: ['#ffd44f', '#ffffff', '#ff7ad0', '#5fd0ff', '#b58cff'], count: 90, rate: 0, size: 0.34, life: 1_700, fall: 1.4, up: 3.6, out: 2.6 },
      { shape: 'glow', colours: ['#a35cff', '#4fc3ff', '#ffcf5a'], count: 60, rate: 0, size: 0.16, life: 1_300, fall: -0.4, up: 1.6, out: 2 },
    ],
    hold: 620,
    dark: 0.62,
  },
};
