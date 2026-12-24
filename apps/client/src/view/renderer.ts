import type { DieId, GameState, PlayerId } from '@dicenasty/engine';

/** Who money comes from or goes to in a coin effect; 'bank' for salary, tax and purchases. */
export type Purse = PlayerId | 'bank';

/** What the game controller needs from a board, so the 2D and 3D boards are interchangeable. */
export interface BoardRenderer {
  readonly el: HTMLElement;
  /** One of the offered tiles was picked. `sure` is false for a finger: tiles are small, so the player gets to see which one it was. */
  onTileClick: (index: number, sure: boolean) => void;
  /** Any tile clicked outside a tile-picking step, to show its details. */
  onTileInspect: (index: number) => void;
  render(state: GameState, pickable?: number[]): void;
  /** Steps tile by tile; `onStart` runs the moment the token reaches START, and the walk waits for it. */
  walk(playerId: PlayerId, to: number, onStart?: () => Promise<void>): Promise<void>;
  fly(playerId: PlayerId, to: number): Promise<void>;
  /** Throws the dice; everyone brings their own kind. */
  rollDice(values: [number, number], die?: DieId): Promise<void>;
  flash(tile: number): void;
  coins(from: Purse, to: Purse): void;
  /** Marks the tile a roll leads to and the way there; null takes the mark away. */
  target(tile: number | null, color?: string, path?: number[]): void;
  /** Hangs an element over a tile, following the camera; call the result to take it down. */
  pin(tile: number, node: HTMLElement): () => void;
  /** Light shooting up from a tile. */
  beam(tile: number, color: string): void;
  /** Coins bursting out of a tile and into a player's hands. */
  fountain(tile: number, to: PlayerId): void;
  confetti(tile: number): void;
  dispose?(): void;
  /** Frames drawn so far, for the readout; only the 3D board draws in frames. */
  readonly frames?: number;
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
