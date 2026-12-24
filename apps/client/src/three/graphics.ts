/** How much the 3D board draws. The menu offers these and "auto", which starts high and steps down on a slow device. */
export type Grade = 'high' | 'medium' | 'low';
export type Graphics = 'auto' | Grade;
export const GRAPHICS: readonly Graphics[] = ['auto', 'high', 'medium', 'low'];

export interface GradeSpec {
  /** Most device pixels per CSS pixel. */
  ratio: number;
  shadow: number;
  /** 0 the full sea, 1 simpler shading and coarser waves, 2 also without wakes and gusts. */
  sea: 0 | 1 | 2;
  /** Leaves out what is farthest from the board, and half of every shower of sparks. */
  sparse: boolean;
}
export const GRADES: Record<Grade, GradeSpec> = {
  high: { ratio: 2, shadow: 2048, sea: 0, sparse: false },
  medium: { ratio: 1.5, shadow: 1024, sea: 1, sparse: false },
  low: { ratio: 1, shadow: 1024, sea: 2, sparse: true },
};

const CHOICE_KEY = 'dicenasty:graphics';
const FOUND_KEY = 'dicenasty:graphics-auto';
/** What auto found out is kept this long: a phone may only have been hot, or busy, that day. */
const KEEP_MS = 14 * 24 * 3_600_000;

const isGrade = (v: unknown): v is Grade => v === 'high' || v === 'medium' || v === 'low';
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private browsing: it holds until the page closes.
  }
};

/** Where auto begins on a device it doesn't know yet. Only Chrome and its relatives tell how much memory there is. */
function firstGuess(): Grade {
  const memory = typeof navigator === 'undefined' ? undefined : (navigator as { deviceMemory?: number }).deviceMemory;
  return memory !== undefined && memory <= 2 ? 'medium' : 'high';
}

function remembered(): Grade {
  const [grade, at] = (read(FOUND_KEY) ?? '').split('@');
  return isGrade(grade) && Date.now() - Number(at) < KEEP_MS ? grade : firstGuess();
}

class GraphicsSetting {
  private _choice: Graphics;
  private found: Grade = remembered();
  private readonly listeners = new Set<() => void>();

  constructor() {
    const saved = read(CHOICE_KEY);
    this._choice = isGrade(saved) ? saved : 'auto';
  }

  get choice(): Graphics {
    return this._choice;
  }

  /** What is drawn now. */
  get grade(): Grade {
    return this._choice === 'auto' ? this.found : this._choice;
  }

  /** The player's pick. Picking auto, again too, measures this device afresh. */
  choose(choice: Graphics): void {
    this._choice = choice;
    write(CHOICE_KEY, choice === 'auto' ? null : choice);
    if (choice === 'auto') {
      this.found = firstGuess();
      write(FOUND_KEY, null);
    }
    this.tell();
  }

  /** Auto only: the board can't keep up. False when there is nothing left to give up, or the player decided. */
  stepDown(far: boolean): boolean {
    if (this._choice !== 'auto' || this.found === 'low') return false;
    this.found = far || this.found === 'medium' ? 'low' : 'medium';
    write(FOUND_KEY, `${this.found}@${Date.now()}`);
    this.tell();
    return true;
  }

  onChange(run: () => void): () => void {
    this.listeners.add(run);
    return () => this.listeners.delete(run);
  }

  private tell(): void {
    for (const run of [...this.listeners]) run();
  }
}

export const graphics = new GraphicsSetting();
