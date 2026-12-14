/**
 * Drawing kit for the landmark postcards: 560 x 220 SVG scenes in a layered travel-poster style
 * (sky, haze, distant ridges, the landmark with a lit and a shaded side, foreground, grain).
 */

export const W = 560;
export const H = 220;

export interface SceneOptions {
  /** Sky from the top down to the horizon. */
  sky: [string, string, string];
  /** Colour the distance fades into, usually the lowest sky colour. */
  haze?: string;
  body: string;
  /** Extra gradients or clip paths a scene needs. */
  defs?: string;
}

/**
 * Wraps a scene: shared gradients for shading (`#shadeR` darkens toward the right, `#shadeD` downward,
 * `#litL` lightens the left), a soft vignette and a film grain over everything.
 */
export function scene({ sky, haze = sky[2], body, defs = '' }: SceneOptions): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
    `<defs>` +
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".55" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>` +
    `<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${haze}" stop-opacity="0"/><stop offset="1" stop-color="${haze}" stop-opacity=".75"/></linearGradient>` +
    `<linearGradient id="shadeR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a1030" stop-opacity=".32"/></linearGradient>` +
    `<linearGradient id="shadeD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a1030" stop-opacity=".3"/></linearGradient>` +
    `<linearGradient id="litL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".35" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vignette" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#140c24" stop-opacity=".28"/></radialGradient>` +
    `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .4  0 0 0 0 .3  0 0 0 .09 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>` +
    defs +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    body +
    `<rect width="${W}" height="${H}" fill="url(#vignette)"/>` +
    `<rect width="${W}" height="${H}" filter="url(#grain)"/>` +
    `</svg>`
  );
}

/** A sun (or moon) with a soft halo. */
export const sun = (x: number, y: number, r: number, c = '#fff4c8') =>
  `<circle cx="${x}" cy="${y}" r="${r * 2.6}" fill="url(#glow)" opacity=".7"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;

/** A fluffy cloud with a shaded underside; `s` scales it. */
export const cloud = (x: number, y: number, s = 1, o = 0.92, shade = '#dfe7f2') =>
  `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}">` +
  `<path d="M-40 6 Q-44 -6 -30 -8 Q-28 -22 -12 -20 Q-4 -34 14 -28 Q30 -30 32 -14 Q46 -12 44 2 Q44 8 36 8 L-34 8 Q-40 8 -40 6 Z" fill="#fff"/>` +
  `<path d="M-40 6 Q-38 0 -28 1 Q-10 6 8 2 Q26 -2 44 2 Q44 8 36 8 L-34 8 Q-40 8 -40 6 Z" fill="${shade}"/></g>`;

/** A thin streak of high cloud. */
export const wisp = (x: number, y: number, w: number, o = 0.6) => `<rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="#fff" opacity="${o}"/>`;

/** A few gulls or swallows as small dark ticks. */
export function birds(x: number, y: number, n = 3, s = 1, c = '#3b3550'): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    const bx = x + i * 14 * s + ((i * 7) % 5);
    const by = y + ((i * 11) % 9) - 4;
    out += `<path d="M${bx - 5 * s} ${by} Q${bx - 2 * s} ${by - 3 * s} ${bx} ${by} Q${bx + 2 * s} ${by - 3 * s} ${bx + 5 * s} ${by}" stroke="${c}" stroke-width="${1.4 * s}" fill="none" stroke-linecap="round"/>`;
  }
  return out;
}

/** Fill from `y` to the bottom of the scene. */
export const band = (y: number, c: string) => `<rect x="0" y="${y}" width="${W}" height="${H - y}" fill="${c}"/>`;

/** The haze layer that sits between distance and foreground, fading upward from `y`. */
export const hazeBand = (top: number, bottom: number) => `<rect x="0" y="${top}" width="${W}" height="${bottom - top}" fill="url(#haze)"/>`;

/** A smooth ridge through the points, filled down to the bottom. */
export function ridge(points: [number, number][], c: string): string {
  let d = `M0 ${H} L0 ${points[0][1]}`;
  let prev: [number, number] = [0, points[0][1]];
  for (const [x, y] of points) {
    const mx = (prev[0] + x) / 2;
    d += ` Q${mx} ${prev[1]} ${x} ${y}`;
    prev = [x, y];
  }
  return `<path d="${d} L${W} ${prev[1]} L${W} ${H} Z" fill="${c}"/>`;
}

/** Water from `y` down: a gradient, ripple lines and a few bright glints. */
export function water(y: number, top: string, bottom: string, glint = '#ffffff', id = 'water'): string {
  let lines = '';
  for (let i = 0; i < 14; i++) {
    const x = 14 + ((i * 97) % 540);
    const yy = y + 5 + ((i * 17) % Math.max(8, H - y - 8));
    const w = 14 + ((i * 13) % 30) * (0.6 + (yy - y) / (H - y));
    lines += `<rect x="${x}" y="${yy.toFixed(1)}" width="${w.toFixed(1)}" height="${(1.2 + (yy - y) / 60).toFixed(1)}" rx="1" fill="${glint}" opacity="${(0.25 + ((i * 7) % 4) / 12).toFixed(2)}"/>`;
  }
  return (
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>` +
    `<rect x="0" y="${y}" width="${W}" height="${H - y}" fill="url(#${id})"/>` +
    lines
  );
}

/** Mirrors `content` about the line `y` as a faint reflection, clipped to the water below that line. */
export const reflect = (content: string, y: number, o = 0.22, id = `mirror${y}`) =>
  `<clipPath id="${id}"><rect x="0" y="${y}" width="${W}" height="${H - y}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(0 ${2 * y}) scale(1 -1)" opacity="${o}">${content}</g></g>`;

/** A soft contact shadow on the ground. */
export const shadow = (cx: number, cy: number, rx: number, ry: number, o = 0.22) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#1a1030" opacity="${o}"/>`;

/** A row of city blocks with lit windows, deterministic from the seed. */
export function skyline(x0: number, x1: number, base: number, maxH: number, c: string, seed: number, win = ''): string {
  let out = '';
  let x = x0;
  let s = seed;
  const next = () => (s = (s * 9301 + 49297) % 233280);
  while (x < x1) {
    const w = 14 + (next() % 22);
    const h = maxH * (0.35 + (next() % 100) / 155);
    const right = Math.min(x + w, x1);
    out += `<rect x="${x}" y="${(base - h).toFixed(1)}" width="${right - x}" height="${h.toFixed(1)}" fill="${c}"/>`;
    if (win && w > 16) {
      for (let wy = base - h + 5; wy < base - 6; wy += 7) {
        for (let wx = x + 4; wx < right - 4; wx += 6) if (next() % 3) out += `<rect x="${wx}" y="${wy.toFixed(1)}" width="2.5" height="3" fill="${win}"/>`;
      }
    }
    x += w;
  }
  return out;
}

/** A broadleaf tree: trunk and three crowns, dark underneath and light on top. */
export const tree = (x: number, y: number, r: number, c: string, light = lighten(c)) =>
  `<g><path d="M${x - 2.4} ${y} L${x - 1.4} ${y - r * 0.9} L${x + 1.4} ${y - r * 0.9} L${x + 2.4} ${y} Z" fill="#5c3d26"/>` +
  `<circle cx="${x - r * 0.55}" cy="${y - r * 0.95}" r="${r * 0.72}" fill="${c}"/><circle cx="${x + r * 0.6}" cy="${y - r}" r="${r * 0.66}" fill="${c}"/>` +
  `<circle cx="${x}" cy="${y - r * 1.35}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.3}" cy="${y - r * 1.6}" r="${r * 0.55}" fill="${light}"/></g>`;

/** A narrow cypress or poplar. */
export const cypress = (x: number, y: number, h: number, c = '#2f5d3a') =>
  `<path d="M${x} ${y - h} C${x + h * 0.16} ${y - h * 0.7} ${x + h * 0.15} ${y - h * 0.15} ${x} ${y} C${x - h * 0.15} ${y - h * 0.15} ${x - h * 0.16} ${y - h * 0.7} ${x} ${y - h} Z" fill="${c}"/>` +
  `<path d="M${x} ${y - h} C${x - h * 0.16} ${y - h * 0.7} ${x - h * 0.15} ${y - h * 0.15} ${x} ${y} Z" fill="#fff" opacity=".12"/>`;

/** A pine or fir in three tiers. */
export const pine = (x: number, y: number, h: number, c = '#2a5a3c') =>
  `<rect x="${x - 1.5}" y="${y - h * 0.18}" width="3" height="${h * 0.18}" fill="#5c3d26"/>` +
  [0, 1, 2]
    .map((k) => {
      const top = y - h + k * h * 0.24;
      const w = h * (0.22 + k * 0.1);
      return `<path d="M${x} ${top} L${x + w} ${top + h * 0.42} L${x - w} ${top + h * 0.42} Z" fill="${c}"/><path d="M${x} ${top} L${x - w} ${top + h * 0.42} L${x} ${top + h * 0.42} Z" fill="#fff" opacity=".1"/>`;
    })
    .join('');

/** A coconut palm leaning slightly, with fronds and coconuts. */
export function palm(x: number, y: number, s = 1, leaf = '#2f8f4e', lean = 1): string {
  const tilt = 8 * lean;
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">` +
    `<path d="M-3 0 Q${tilt - 2} -30 ${tilt - 6} -60 L${tilt} -60 Q${tilt + 6} -30 3 0 Z" fill="#8a5a32"/>` +
    `<path d="M${tilt - 4} -52 L${tilt + 2} -50 M${tilt - 2} -40 L${tilt + 3} -38 M-1 -26 L5 -24 M-2 -12 L4 -10" stroke="#6b4423" stroke-width="1.4"/>` +
    `<g fill="${leaf}" transform="translate(${tilt - 3} -60)">` +
    `<path d="M0 0 Q-26 -10 -44 6 Q-24 -2 0 4 Z"/><path d="M0 0 Q26 -12 44 4 Q22 -4 0 4 Z"/><path d="M0 0 Q-14 -24 -38 -22 Q-18 -14 -1 3 Z"/>` +
    `<path d="M0 0 Q10 -26 32 -26 Q12 -16 1 3 Z"/><path d="M0 0 Q-4 -28 2 -36 Q4 -18 1 2 Z"/><path d="M0 0 Q-20 8 -30 24 Q-14 10 1 4 Z" opacity=".85"/><path d="M0 0 Q20 8 30 24 Q14 10 -1 4 Z" opacity=".85"/></g>` +
    `<g fill="#5b3a1c"><circle cx="${tilt - 6}" cy="-56" r="3"/><circle cx="${tilt}" cy="-55" r="3"/></g></g>`
  );
}

/** A clump of thin grass blades. */
export function tuft(x: number, y: number, s = 1, c = '#3f8a3f'): string {
  const blade = (dx: number, h: number, lean: number) => `M${x + dx * s} ${y} Q${x + (dx + lean * 0.4) * s} ${y - h * 0.6 * s} ${x + (dx + lean) * s} ${y - h * s}`;
  return `<path d="${[blade(-4, 9, -5), blade(-1, 13, -2), blade(1, 12, 3), blade(4, 8, 6)].join(' ')}" stroke="${c}" stroke-width="${1.6 * s}" fill="none" stroke-linecap="round"/>`;
}

/** Small walking people for scale, in assorted shirt colours. */
export function people(x: number, y: number, n: number, s = 1, gap = 9): string {
  const shirts = ['#e8463b', '#2f7de1', '#f2b705', '#2fae66', '#8b5cd6', '#ff8a2a'];
  let out = '';
  for (let i = 0; i < n; i++) {
    const px = x + i * gap * s + ((i * 5) % 4);
    out += `<g transform="translate(${px} ${y}) scale(${s})"><circle cx="0" cy="-11" r="2" fill="#4a3226"/><path d="M-2.2 -9 L2.2 -9 L2.6 -3 L-2.6 -3 Z" fill="${shirts[(i * 3 + x) % shirts.length]}"/><path d="M-1.8 -3 L-2.2 0 M1.8 -3 L2.2 0" stroke="#2b2b3a" stroke-width="1.3"/></g>`;
  }
  return out;
}

/** A grid of small windows or openings. */
export function windows(x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, c: string, arch = false): string {
  let out = '';
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const wx = x + k * (w + gx);
      const wy = y + r * (h + gy);
      out += arch
        ? `<path d="M${wx} ${wy + h} L${wx} ${wy + w / 2} A${w / 2} ${w / 2} 0 0 1 ${wx + w} ${wy + w / 2} L${wx + w} ${wy + h} Z" fill="${c}"/>`
        : `<rect x="${wx}" y="${wy}" width="${w}" height="${h}" fill="${c}"/>`;
    }
  }
  return out;
}

/** A small sailing boat. */
export const sailboat = (x: number, y: number, s = 1, sail = '#fff', hull = '#7a4a2a') =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 0 L14 0 L9 6 L-9 6 Z" fill="${hull}"/><path d="M0 -1 L0 -26 L12 -2 Z" fill="${sail}"/><path d="M-1 -2 L-1 -20 L-10 -2 Z" fill="${sail}" opacity=".85"/></g>`;

/** Mixes a hex colour toward white by `k` (0..1). */
export function lighten(hex: string, k = 0.25): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(v + (255 - v) * k);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Mixes a hex colour toward black by `k` (0..1). */
export function darken(hex: string, k = 0.2): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(v * (1 - k));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Repeats `fn(i)` for i in 0..n-1 and joins the results. */
export const rep = (n: number, fn: (i: number) => string): string => Array.from({ length: n }, (_, i) => fn(i)).join('');

/** Draws `shapes` and lays a shading gradient over them, clipped to the same outline, so a flat shape gains volume. */
export const volume = (id: string, shapes: string, box: [number, number, number, number], grad = 'shadeR') =>
  `${shapes}<clipPath id="${id}">${shapes}</clipPath><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="url(#${grad})" clip-path="url(#${id})"/>`;
