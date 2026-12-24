import type { DieId } from '@dicenasty/engine';
import { graphics } from '../three/graphics';
import { diePicture } from './card';
import { el, reducedMotion } from './dom';

/** A die that turns while it is on screen. Until its 3D is ready, and wherever that is too much to ask, a still picture. */
export function liveDie(die: DieId, pair = false, attrs: Record<string, string> = {}): HTMLElement {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const box = el('span', { ...attrs, class: `live-die ${attrs.class ?? ''}`.trim() }, diePicture(die, { decoding: 'sync' }, pair), canvas);
  if (reducedMotion() || graphics.grade === 'low') return box;
  let stop: (() => void) | null = null;
  let seen = false;
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) {
      stop?.();
      stop = null;
      return;
    }
    // Without WebGL, or offline, the still picture stays.
    void import('../three/diestage')
      .then(({ turnDie }) => {
        if (!seen || stop) return;
        const off = turnDie(canvas, die, pair, (live) => box.classList.toggle('is-live', live));
        stop = off;
      })
      .catch(() => {});
  }).observe(box);
  return box;
}
