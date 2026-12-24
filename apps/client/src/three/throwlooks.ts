/** What each die's throw is made of. The dearer the die, the longer its trail, the wider its waves and the bigger its landing. */
import type { DieId } from '@dicenasty/engine';

/** Cells of the painted sheet of small shapes. */
export const SHAPES = ['glow', 'leaf', 'flake', 'flame', 'star', 'smoke', 'coin', 'drop', 'feather', 'crown', 'petal', 'blossom'] as const;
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

/** What goes on around a die that lies still. */
export interface Idle {
  /** Light on the table around its foot. */
  pool: { colour: string; strong: number; size: number };
  /** `rate` as above; from above it sinks past the die, otherwise it starts at its foot. */
  shed: (Shed & { above?: boolean })[];
  /** Two sparks that circle it, one of each colour. */
  orbit?: [string, string];
}

export interface Look {
  /** Where the die stands, 0 (free) to 6 (the game master's): also picks its drawing in the trail and wave shaders. */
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
  idle?: Idle;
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
    idle: {
      pool: { colour: '#3fe08c', strong: 0.34, size: 0.72 },
      shed: [
        { shape: 'glow', colours: ['#ffd76a', '#b8ffcf'], rate: 1.8, size: 0.07, life: 1_700, fall: -0.16 },
        { shape: 'leaf', colours: ['#12934f', '#46c46d'], rate: 0.4, size: 0.15, life: 2_400, fall: 0.35, above: true },
      ],
    },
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
    idle: {
      pool: { colour: '#7fd6ff', strong: 0.5, size: 0.85 },
      shed: [
        { shape: 'smoke', colours: ['#e4f6ff'], rate: 2.4, size: 0.4, life: 1_900, fall: 0 },
        { shape: 'flake', colours: ['#ffffff', '#d3f1ff'], rate: 1.6, size: 0.13, life: 2_400, fall: 0.25, above: true },
      ],
    },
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
    idle: {
      pool: { colour: '#ff5a14', strong: 0.75, size: 0.95 },
      shed: [
        { shape: 'glow', colours: ['#ffb52e', '#ff5a14'], rate: 7, size: 0.065, life: 1_500, fall: -0.75 },
        { shape: 'flame', colours: ['#ff7a1a', '#ffb02e'], rate: 3, size: 0.2, life: 620, fall: -0.7 },
        { shape: 'smoke', colours: ['#4a3a3c'], rate: 0.9, size: 0.36, life: 1_700, fall: -0.45 },
      ],
    },
    hold: 380,
    dark: 0.34,
  },
  sakura: {
    tier: 4,
    trail: { width: 0.46, linger: 880 },
    shed: [
      { shape: 'petal', colours: ['#ff9cc8', '#ffd3e6', '#ff74b1'], rate: 62, size: 0.22, life: 1_700, fall: 0.4 },
      { shape: 'blossom', colours: ['#ffb3d5', '#ff8ec0'], rate: 12, size: 0.34, life: 1_500, fall: 0.35 },
      { shape: 'glow', colours: ['#ff8fc6', '#ffd9a0'], rate: 36, size: 0.1, life: 800, fall: -0.2 },
    ],
    drops: ['#ffffff', '#ffd3e6', '#ff9cc8'],
    wave: { far: 2.5, count: 3, colours: ['#ff6fb0', '#fff0f7'] },
    chips: { colours: ['#ffb3d5', '#ffe6f1', '#f0b45a'], count: 12 },
    emblem: 'knocks',
    finale: [
      { shape: 'petal', colours: ['#ff9cc8', '#ffd3e6', '#ff74b1'], count: 84, rate: 0, size: 0.27, life: 2_300, fall: 0.8, up: 3.2, out: 2.3 },
      { shape: 'blossom', colours: ['#ffb3d5', '#ff8ec0'], count: 18, rate: 0, size: 0.46, life: 2_000, fall: 0.9, up: 2.6, out: 2.2 },
      { shape: 'glow', colours: ['#ff8fc6', '#ffd9a0'], count: 30, rate: 0, size: 0.13, life: 1_300, fall: -0.5, up: 1.4, out: 1.8 },
    ],
    idle: {
      pool: { colour: '#ff7dbb', strong: 0.55, size: 0.95 },
      shed: [
        { shape: 'petal', colours: ['#ff9cc8', '#ffd3e6', '#ff74b1'], rate: 2.6, size: 0.17, life: 3_000, fall: 0.3, above: true },
        { shape: 'glow', colours: ['#ff8fc6', '#ffd9a0'], rate: 2, size: 0.07, life: 1_500, fall: -0.18 },
      ],
    },
    hold: 520,
    dark: 0.46,
  },
  // White gold, every colour of light, and wings that open where it lands.
  genesis: {
    tier: 5,
    trail: { width: 0.56, linger: 1_200 },
    shed: [
      { shape: 'feather', colours: ['#ffffff', '#fff1c4', '#ffd98a'], rate: 22, size: 0.3, life: 1_900, fall: 0.45 },
      { shape: 'star', colours: ['#ffc62e', '#fff3c0', '#ff8fc4', '#7fdcff', '#b9ff9a'], rate: 76, size: 0.27, life: 1_100, fall: 0.2 },
      { shape: 'glow', colours: ['#ffb21f', '#ffe08a', '#ff9ecb', '#8fe3ff'], rate: 60, size: 0.15, life: 900, fall: -0.3 },
    ],
    drops: ['#ffffff', '#fff0b8', '#ffd35c', '#ffc2e0', '#bdeeff'],
    wave: { far: 3.6, count: 4, colours: ['#ffb41f', '#fff4cf'] },
    chips: { colours: ['#ffcf4d', '#fff7e0', '#e09a1e', '#d81b52'], count: 18 },
    emblem: 'knocks',
    finale: [
      { shape: 'feather', colours: ['#ffffff', '#fff4d6', '#ffdf9a'], count: 54, rate: 0, size: 0.46, life: 2_600, fall: 0.9, up: 4.2, out: 2.6 },
      { shape: 'star', colours: ['#ffc62e', '#ffffff', '#ff8fc4', '#7fdcff', '#b9ff9a'], count: 110, rate: 0, size: 0.38, life: 1_900, fall: 1.2, up: 4.4, out: 3.1 },
      { shape: 'glow', colours: ['#ffb21f', '#ffe9ad', '#ff9ecb'], count: 70, rate: 0, size: 0.2, life: 1_600, fall: -0.7, up: 2, out: 2.3 },
      { shape: 'coin', colours: ['#ffcf4d'], count: 24, rate: 0, size: 0.2, life: 1_300, fall: 5, up: 5.2, out: 1.8 },
    ],
    idle: {
      pool: { colour: '#ffc44a', strong: 0.75, size: 1.15 },
      shed: [
        { shape: 'star', colours: ['#ffc62e', '#fff3c0', '#ff8fc4', '#7fdcff'], rate: 3.4, size: 0.2, life: 1_100, fall: -0.12 },
        { shape: 'feather', colours: ['#ffffff', '#fff1c4'], rate: 0.45, size: 0.24, life: 3_200, fall: 0.28, above: true },
        { shape: 'glow', colours: ['#ffb21f', '#ffe08a'], rate: 4, size: 0.08, life: 1_600, fall: -0.4 },
      ],
      orbit: ['#fff0b0', '#ff9ecb'],
    },
    hold: 900,
    dark: 0.72,
  },
  // The game master's: a galaxy on a gold thread, a blow of light where it drops, and the dynasty's seal under the result.
  star: {
    tier: 6,
    trail: { width: 0.62, linger: 1_450 },
    shed: [
      { shape: 'star', colours: ['#ffe3a0', '#ffc94a', '#ffffff', '#d3a2ff'], rate: 96, size: 0.27, life: 1_300, fall: 0.15 },
      { shape: 'crown', colours: ['#ffd76a', '#fff0b8'], rate: 9, size: 0.42, life: 1_300, fall: -0.25 },
      { shape: 'glow', colours: ['#8d3bff', '#c07bff', '#ffb52e'], rate: 80, size: 0.14, life: 1_000, fall: -0.1 },
    ],
    drops: ['#ffffff', '#e2c4ff', '#b06bff', '#ffd76a'],
    wave: { far: 3.9, count: 4, colours: ['#7a24f0', '#c98bff'] },
    chips: { colours: ['#ffd44f', '#fff0b8', '#9b4dff', '#5a1fc0'], count: 22 },
    emblem: 'knocks',
    finale: [
      { shape: 'star', colours: ['#ffe3a0', '#ffc94a', '#ffffff', '#d3a2ff'], count: 170, rate: 0, size: 0.36, life: 2_100, fall: 0.9, up: 4.6, out: 3.4 },
      { shape: 'crown', colours: ['#ffd76a', '#fff0b8'], count: 16, rate: 0, size: 0.5, life: 1_900, fall: 0.7, up: 4.2, out: 2.8 },
      { shape: 'glow', colours: ['#8d3bff', '#c07bff', '#ffb52e'], count: 110, rate: 0, size: 0.19, life: 1_700, fall: -0.7, up: 2.2, out: 2.6 },
    ],
    idle: {
      pool: { colour: '#8b3dff', strong: 0.85, size: 1.25 },
      shed: [
        { shape: 'star', colours: ['#ffe3a0', '#ffffff', '#d3a2ff'], rate: 4, size: 0.21, life: 1_200, fall: -0.1 },
        { shape: 'glow', colours: ['#a45bff', '#ffc94a'], rate: 5, size: 0.08, life: 1_700, fall: -0.42 },
      ],
      orbit: ['#ffd45e', '#c98bff'],
    },
    hold: 1_050,
    dark: 0.78,
  },
};
