type Attrs = Record<string, string | number | boolean | null | undefined | (string | false | null | undefined)[]>;

/** Tiny element builder: el('div', { class: ['a', cond && 'b'] }, 'text', child). */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : String(value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

/** Animation speed multiplier from `?speed=4`, handy for watching bot games quickly. */
export const SPEED = Math.max(0.25, Number(typeof location === 'undefined' ? 1 : new URLSearchParams(location.search).get('speed')) || 1);

export const scaled = (ms: number): number => ms / SPEED;

/** setTimeout-based so game flow never stalls when requestAnimationFrame is paused. */
export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, scaled(ms)));

export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
