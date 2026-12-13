import './style.css';
import { Game } from './game';
import { webglAvailable } from './three/webgl';
import type { BoardRenderer } from './view/renderer';
import { SPEED } from './view/dom';
import type { Seat } from './view/hud';
import { renderSetup } from './view/setup';

const host = document.getElementById('app')!;
document.documentElement.style.setProperty('--hop', `${Math.round(150 / SPEED)}ms`);

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');

const view: '2d' | '3d' = params.get('view') === '2d' || !webglAvailable() ? '2d' : '3d';
let current: Game | null = null;

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** Three.js only downloads once a 3D game starts, so the setup screen and the 2D board stay light. */
const loadBoard3D = (): Promise<(() => BoardRenderer) | null> =>
  view === '3d'
    ? Promise.all([import('./three/board3d'), import('./three/kit')]).then(async ([{ Board3D }, { preloadKit }]) => {
        await preloadKit();
        return () => new Board3D();
      })
    : Promise.resolve(null);

async function startGame(seats: Seat[], seed = randomSeed()): Promise<void> {
  current?.dispose();
  const make3D = await loadBoard3D();
  const game = new Game(host, seats, seed, make3D, (s, sd) => void startGame(s, sd), showSetup);
  current = game;
  if (import.meta.env.DEV) (window as unknown as { dicenasty: Game }).dicenasty = game;
  game.start();
}

function showSetup(previous: Seat[] | null = null): void {
  current?.dispose();
  current = null;
  renderSetup(host, previous, (seats) => void startGame(seats, seedParam ? Number(seedParam) : undefined));
}

showSetup();
