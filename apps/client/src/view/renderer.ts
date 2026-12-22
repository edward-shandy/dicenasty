import type { GameState, PlayerId } from '@dicenasty/engine';

/** Who money comes from or goes to in a coin effect; 'bank' for salary, tax and purchases. */
export type Purse = PlayerId | 'bank';

/** What the game controller needs from a board, so the 2D and 3D boards are interchangeable. */
export interface BoardRenderer {
  readonly el: HTMLElement;
  onTileClick: (index: number) => void;
  /** Any tile clicked outside a tile-picking step, to show its details. */
  onTileInspect: (index: number) => void;
  render(state: GameState, pickable?: number[]): void;
  walk(playerId: PlayerId, to: number): Promise<void>;
  fly(playerId: PlayerId, to: number): Promise<void>;
  rollDice(values: [number, number]): Promise<void>;
  flash(tile: number): void;
  coins(from: Purse, to: Purse): void;
  confetti(tile: number): void;
  dispose?(): void;
  /** Only the 3D board needs to know where the HUD sits. */
  setInsets?(insets: { top: number; right: number; bottom: number; left: number }): void;
  screenPoint?(x: number, y: number, z: number): { x: number; y: number };
  onLayout?: () => void;
  /** Settles once the opening shot is over; the first turn waits for it. */
  readonly opened?: Promise<void>;
  lagoonHalf?: number;
  /** Half the board's width in world units, edge to edge. */
  boardHalf?: number;
  /** Camera zoom (1 frames the whole board); only the 3D board has one. */
  readonly zoom?: number;
  readonly zoomed?: boolean;
  setZoom?(zoom: number): void;
  onZoom?: (zoom: number) => void;
}
