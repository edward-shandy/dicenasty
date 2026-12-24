/** Bytes of every model in `public/models`, by path; written in by vite.config.ts. */
declare const __MODEL_SIZES__: Record<string, number>;

/** Whether this model is in the game yet. */
export const hasModel = (path: string): boolean => path in __MODEL_SIZES__;

const got = new Map<string, number>();

export const reportDownload = (path: string, bytes: number): void => void got.set(path, bytes);

/** A file that failed counts as finished: nobody is waiting for it any more. */
export const finishDownload = (path: string): void => void got.set(path, Infinity);

/** Bytes received and expected for some models. This module stays free of Three.js, so the loading screen can use it at once. */
export function downloaded(paths: readonly string[]): { bytes: number; total: number } {
  let bytes = 0;
  let total = 0;
  for (const path of paths) {
    const size = __MODEL_SIZES__[path] ?? 0;
    total += size;
    bytes += Math.min(size, got.get(path) ?? 0);
  }
  return { bytes, total };
}
