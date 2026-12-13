/**
 * Flat travel-poster illustrations of each country's best-known sight, drawn as SVG so they match the game's
 * cartoon look (photos clash with it) and ship without image files. Each is a 560x220 scene.
 */

export interface Landmark {
  name: string;
  place: string;
  svg: string;
}

const H = 220;

function scene(sky: [string, string], body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 220" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="560" height="220" fill="url(#s)"/>${body}</svg>`;
}

const sun = (x: number, y: number, r: number, c = '#fff6cf', o = 0.95) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;

const cloud = (x: number, y: number, s = 1, o = 0.85) =>
  `<g fill="#fff" opacity="${o}" transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="28" ry="10"/><ellipse cx="-14" cy="-6" rx="14" ry="10"/><ellipse cx="9" cy="-10" rx="16" ry="12"/></g>`;

const band = (y: number, c: string) => `<rect x="0" y="${y}" width="560" height="${H - y}" fill="${c}"/>`;

/** Water with a few light glints. */
function sea(y: number, c: string, glint = '#ffffff'): string {
  let lines = '';
  for (let i = 0; i < 7; i++) {
    const x = 30 + ((i * 83) % 520);
    const yy = y + 8 + ((i * 13) % (H - y - 10));
    lines += `<rect x="${x}" y="${yy}" width="${26 + ((i * 7) % 20)}" height="2" rx="1" fill="${glint}" opacity=".35"/>`;
  }
  return band(y, c) + lines;
}

/** A row of city blocks between x0 and x1, deterministic from the seed. */
function skyline(x0: number, x1: number, base: number, maxH: number, c: string, seed: number): string {
  let d = `M${x0} ${base}`;
  let x = x0;
  let s = seed;
  while (x < x1) {
    s = (s * 9301 + 49297) % 233280;
    const w = 14 + (s % 22);
    s = (s * 9301 + 49297) % 233280;
    const h = maxH * (0.35 + (s % 100) / 155);
    d += ` L${x} ${base - h} L${Math.min(x + w, x1)} ${base - h}`;
    x += w;
  }
  return `<path d="${d} L${x1} ${base} Z" fill="${c}"/>`;
}

function palm(x: number, y: number, s = 1, leaf = '#2f8f4e'): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0 Q2 -30 -6 -58 L-1 -58 Q8 -30 3 0 Z" fill="#8a5a32"/><g fill="${leaf}"><path d="M-4 -58 Q-30 -66 -44 -50 Q-26 -58 -4 -54 Z"/><path d="M-4 -58 Q20 -70 38 -54 Q18 -60 -3 -54 Z"/><path d="M-4 -58 Q-18 -80 -38 -78 Q-20 -72 -5 -56 Z"/><path d="M-4 -58 Q6 -82 28 -82 Q8 -74 -3 -56 Z"/><path d="M-4 -58 Q-6 -84 -2 -90 Q0 -76 -2 -57 Z"/></g></g>`;
}

const tree = (x: number, y: number, r: number, c: string) =>
  `<g><rect x="${x - 2}" y="${y - r * 0.6}" width="4" height="${r * 0.6}" fill="#6e4a2c"/><circle cx="${x}" cy="${y - r * 1.1}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.5}" cy="${y - r * 0.8}" r="${r * 0.7}" fill="${c}"/><circle cx="${x + r * 0.55}" cy="${y - r * 0.85}" r="${r * 0.65}" fill="${c}"/></g>`;

const cypress = (x: number, y: number, h: number, c = '#2f5d3a') => `<ellipse cx="${x}" cy="${y - h / 2}" rx="${h * 0.14}" ry="${h / 2}" fill="${c}"/>`;

/** Rolling hills: a smooth band through the given points. */
function hills(points: [number, number][], c: string): string {
  let d = `M0 ${H} L0 ${points[0][1]}`;
  let prev = [0, points[0][1]];
  for (const [x, y] of points) {
    const mx = (prev[0] + x) / 2;
    d += ` Q${mx} ${prev[1]} ${x} ${y}`;
    prev = [x, y];
  }
  return `<path d="${d} L560 ${prev[1]} L560 ${H} Z" fill="${c}"/>`;
}

function pagoda(cx: number, base: number, s: number): string {
  let out = '';
  for (let k = 0; k < 5; k++) {
    const w = (44 - k * 6) * s;
    const y = base - (k + 1) * 22 * s;
    out += `<rect x="${cx - w / 2 + 4 * s}" y="${y + 6 * s}" width="${w - 8 * s}" height="${16 * s}" fill="#7a2f2a"/>`;
    out += `<path d="M${cx - w / 2 - 8 * s} ${y + 8 * s} Q${cx} ${y - 4 * s} ${cx + w / 2 + 8 * s} ${y + 8 * s} L${cx + w / 2} ${y + 4 * s} L${cx - w / 2} ${y + 4 * s} Z" fill="#c0392b"/>`;
  }
  const top = base - 5 * 22 * s;
  return out + `<rect x="${cx - 1.5 * s}" y="${top - 22 * s}" width="${3 * s}" height="${24 * s}" fill="#d4a13a"/>`;
}

function balloon(x: number, y: number, s: number, a: string, b: string): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -26 C16 -26 20 -10 12 4 L4 14 L-4 14 L-12 4 C-20 -10 -16 -26 0 -26 Z" fill="${a}"/><path d="M0 -26 C6 -26 7 -10 4 4 L2 14 L-2 14 L-4 4 C-7 -10 -6 -26 0 -26 Z" fill="${b}"/><rect x="-4" y="17" width="8" height="6" rx="1" fill="#7a4a2a"/></g>`;
}

function moai(x: number, base: number, s: number, hat: boolean): string {
  const head = `<path d="M-13 0 L-15 -42 Q-15 -62 -2 -64 L10 -64 Q17 -60 15 -46 L13 0 Z" fill="#4c4440"/><path d="M2 -64 L10 -64 Q17 -60 15 -46 L13 0 L4 0 Z" fill="#665c55"/><path d="M-15 -44 L4 -46 L2 -38 L-15 -37 Z" fill="#3a3330"/><path d="M4 -38 L10 -24 L3 -22 Z" fill="#3a3330"/>`;
  const pukao = hat ? `<rect x="-11" y="-74" width="22" height="11" rx="4" fill="#a3533d"/>` : '';
  return `<g transform="translate(${x} ${base}) scale(${s})">${head}${pukao}</g>`;
}

/** Keyed by tile id (countries and wonders). */
export const LANDMARKS: Record<string, Landmark> = {
  france: {
    name: 'Eiffel Tower',
    place: 'Paris',
    svg: scene(
      ['#ffc597', '#fff0df'],
      sun(440, 72, 34) +
        cloud(120, 54, 1.1) +
        skyline(0, 220, 184, 34, '#f0bd96', 3) +
        skyline(340, 560, 184, 36, '#f0bd96', 7) +
        band(182, '#9cc76a') +
        `<path d="M226 184 C250 150 262 120 266 100 L272 58 L277 24 L283 24 L288 58 L294 100 C298 120 310 150 334 184 L312 184 C300 162 290 152 280 152 C270 152 260 162 248 184 Z" fill="#7b4f35"/>` +
        `<path d="M240 176 L300 106 M320 176 L260 106 M268 98 L290 60 M292 98 L270 60" stroke="#a87355" stroke-width="1.6" opacity=".7"/>` +
        `<rect x="252" y="97" width="56" height="7" rx="1" fill="#5e3b28"/><rect x="265" y="55" width="30" height="5" fill="#5e3b28"/><rect x="275" y="19" width="10" height="6" fill="#5e3b28"/><rect x="279" y="4" width="2" height="16" fill="#5e3b28"/>` +
        tree(60, 200, 16, '#5f9e45') +
        tree(100, 204, 13, '#6aab4c') +
        tree(470, 202, 15, '#5f9e45') +
        tree(510, 206, 12, '#6aab4c'),
    ),
  },
  indonesia: {
    name: 'Monas',
    place: 'Jakarta',
    svg: scene(
      ['#6fcff0', '#dff6fd'],
      sun(112, 58, 26) +
        cloud(420, 48, 1.2) +
        cloud(200, 34, 0.8) +
        skyline(0, 200, 186, 70, '#bfe1ec', 11) +
        skyline(370, 560, 186, 80, '#bfe1ec', 5) +
        band(184, '#8cc65a') +
        `<rect x="0" y="196" width="560" height="24" fill="#e9e2cf"/>` +
        `<path d="M196 188 L210 172 L350 172 L364 188 Z" fill="#efe9da"/>` +
        `<path d="M232 172 L222 152 L338 152 L328 172 Z" fill="#f7f3ea"/><path d="M280 172 L280 152 L338 152 L328 172 Z" fill="#e3dccd"/>` +
        `<path d="M266 152 L270 52 L290 52 L294 152 Z" fill="#f8f5ee"/><path d="M280 152 L280 52 L290 52 L294 152 Z" fill="#e2dccf"/>` +
        `<path d="M262 52 L298 52 L292 44 L268 44 Z" fill="#e8e2d4"/>` +
        `<path d="M280 6 C270 18 272 30 268 36 C266 42 272 46 280 46 C288 46 294 42 292 36 C288 30 290 18 280 6 Z" fill="#f2b705"/><path d="M280 18 C275 28 276 34 274 38 C274 42 277 44 280 44 C283 44 286 42 286 38 C284 34 285 28 280 18 Z" fill="#ffd84a"/>` +
        palm(120, 196, 1.15) +
        palm(160, 200, 0.9, '#3a9a58') +
        palm(430, 198, 1.1) +
        palm(470, 204, 0.85, '#3a9a58'),
    ),
  },
  japan: {
    name: 'Mount Fuji',
    place: 'Honshu',
    svg: scene(
      ['#ffd2dc', '#fff4ea'],
      sun(400, 70, 40, '#e94b4b', 0.92) +
        `<path d="M90 190 L250 66 Q268 54 286 66 L450 190 Z" fill="#5b6fb0"/><path d="M268 58 L286 66 L450 190 L330 190 Z" fill="#4a5c99" opacity=".55"/>` +
        `<path d="M226 86 L250 66 Q268 54 286 66 L310 86 L296 94 L284 84 L272 96 L260 86 L246 96 Z" fill="#fbfbff"/>` +
        band(172, '#86bde3') +
        hills([[80, 186], [200, 196], [360, 190], [560, 184]], '#6aa84f') +
        pagoda(110, 196, 1) +
        `<rect x="462" y="160" width="5" height="40" fill="#5b3a2a"/><g fill="#ff9fc0"><circle cx="464" cy="150" r="20"/><circle cx="446" cy="160" r="15"/><circle cx="484" cy="160" r="16"/><circle cx="470" cy="136" r="14"/></g><g fill="#ffc2d6"><circle cx="458" cy="144" r="8"/><circle cx="478" cy="152" r="7"/></g>`,
    ),
  },
  'south-korea': {
    name: 'N Seoul Tower',
    place: 'Seoul',
    svg: scene(
      ['#9fd2ff', '#eef8ff'],
      cloud(110, 50, 1) +
        cloud(450, 40, 1.2) +
        `<path d="M60 190 Q220 110 330 132 Q420 140 560 176 L560 220 L0 220 Z" fill="#9cc6a0"/>` +
        `<path d="M170 196 Q300 100 470 196 Z" fill="#5f9e52"/>` +
        `<rect x="306" y="58" width="8" height="66" fill="#eceff4"/><path d="M300 124 L320 124 L324 134 L296 134 Z" fill="#cfd6e2"/>` +
        `<path d="M296 72 L324 72 L320 86 L300 86 Z" fill="#cfd6e2"/><rect x="297" y="64" width="26" height="9" rx="3" fill="#e05252"/>` +
        `<rect x="308.5" y="20" width="3" height="44" fill="#e9ecf2"/><rect x="308.5" y="26" width="3" height="5" fill="#e05252"/><rect x="308.5" y="38" width="3" height="5" fill="#e05252"/>` +
        band(196, '#d9c9a5') +
        `<rect x="40" y="150" width="8" height="48" fill="#b8322c"/><rect x="176" y="150" width="8" height="48" fill="#b8322c"/><rect x="108" y="150" width="8" height="48" fill="#b8322c"/>` +
        `<rect x="34" y="146" width="156" height="8" fill="#2f8f6b"/>` +
        `<path d="M8 136 Q20 144 34 142 L190 142 Q204 144 216 136 Q206 152 190 150 L34 150 Q18 152 8 136 Z" fill="#3b4252"/><path d="M40 142 Q112 118 184 142 Z" fill="#4a5263"/>`,
    ),
  },
  'united-kingdom': {
    name: 'Big Ben',
    place: 'London',
    svg: scene(
      ['#a9c3dc', '#edf3f8'],
      cloud(90, 46, 1.3, 0.9) +
        cloud(470, 60, 1.1, 0.9) +
        sea(178, '#6f97b8') +
        `<rect x="50" y="126" width="270" height="52" fill="#c9a86a"/><path d="M50 126 ${Array.from({ length: 27 }, (_, i) => `L${55 + i * 10} 118 L${60 + i * 10} 126`).join(' ')} Z" fill="#b8975a"/>` +
        `<path d="${Array.from({ length: 26 }, (_, i) => `M${60 + i * 10} 132 L${60 + i * 10} 172`).join(' ')}" stroke="#a88a50" stroke-width="2"/>` +
        `<rect x="60" y="80" width="40" height="98" fill="#c09f62"/><path d="M60 80 L80 62 L100 80 Z" fill="#4a5568"/>` +
        `<rect x="344" y="56" width="32" height="122" fill="#d2b072"/><rect x="362" y="56" width="14" height="122" fill="#b99757"/>` +
        `<rect x="339" y="64" width="42" height="40" fill="#d9b97b"/><circle cx="360" cy="84" r="14" fill="#fbf6e6" stroke="#6b5a3a" stroke-width="2"/><path d="M360 84 L360 75 M360 84 L367 87" stroke="#3a3328" stroke-width="2" stroke-linecap="round"/>` +
        `<path d="M339 64 L360 16 L381 64 Z" fill="#4a5568"/><rect x="359" y="6" width="2" height="12" fill="#4a5568"/>` +
        `<rect x="408" y="148" width="116" height="40" rx="7" fill="#d7262d"/><rect x="414" y="154" width="104" height="11" rx="2" fill="#f6e7c8"/><rect x="414" y="170" width="104" height="9" rx="2" fill="#f6e7c8"/><circle cx="432" cy="190" r="8" fill="#2b2b2b"/><circle cx="500" cy="190" r="8" fill="#2b2b2b"/>`,
    ),
  },
  germany: {
    name: 'Brandenburg Gate',
    place: 'Berlin',
    svg: scene(
      ['#bcd9ff', '#f2f8ff'],
      cloud(100, 40, 1) +
        `<rect x="468" y="44" width="5" height="136" fill="#c6cfdc"/><circle cx="470.5" cy="82" r="11" fill="#c6cfdc"/><rect x="469.5" y="20" width="2" height="26" fill="#d65b5b"/>` +
        skyline(380, 560, 182, 40, '#d4e0ef', 4) +
        band(180, '#d9d2c0') +
        `<rect x="150" y="118" width="34" height="62" fill="#cdb68b"/><rect x="376" y="118" width="34" height="62" fill="#cdb68b"/>` +
        `<rect x="180" y="80" width="200" height="16" fill="#cdb68b"/><rect x="220" y="62" width="120" height="18" fill="#d2bd92"/>` +
        [192, 222, 252, 294, 324, 354].map((x) => `<rect x="${x}" y="96" width="14" height="84" fill="#dcc79f"/><rect x="${x + 9}" y="96" width="5" height="84" fill="#c4ad82"/>`).join('') +
        `<rect x="184" y="176" width="192" height="6" fill="#c4ad82"/>` +
        `<path d="M258 62 L262 48 L270 52 L274 40 L286 40 L290 52 L298 48 L302 62 Z" fill="#3f6f5f"/><rect x="278.5" y="26" width="3" height="16" fill="#3f6f5f"/>` +
        tree(70, 194, 18, '#5f9e52') +
        tree(118, 198, 14, '#6aab58') +
        tree(440, 198, 16, '#5f9e52') +
        tree(520, 196, 18, '#6aab58'),
    ),
  },
  netherlands: {
    name: 'Windmills & tulips',
    place: 'Kinderdijk',
    svg: scene(
      ['#8fd0ff', '#e8f6ff'],
      cloud(150, 44, 1.2) +
        cloud(470, 30, 0.9) +
        band(140, '#7cc35a') +
        Array.from({ length: 12 }, (_, i) => {
          const x0 = (i * 560) / 12;
          const x1 = ((i + 1) * 560) / 12;
          const k = 0.3;
          const colors = ['#e8333e', '#ffcd2e', '#ff6fa8', '#ff8a2a'];
          return i % 2 ? '' : `<path d="M${280 + (x0 - 280) * k} 146 L${280 + (x1 - 280) * k} 146 L${x1} 220 L${x0} 220 Z" fill="${colors[(i / 2) % 4]}"/>`;
        }).join('') +
        `<g opacity=".7" transform="translate(110 0) scale(.55)"><path d="M184 250 L190 160 L210 160 L216 250 Z" fill="#7d6450"/><path d="M186 162 Q200 142 214 162 Z" fill="#4d3a2e"/><g transform="translate(200 156) rotate(35)"><rect x="-4" y="-62" width="8" height="58" fill="#f4efe6"/><rect x="-4" y="4" width="8" height="58" fill="#f4efe6"/><rect x="4" y="-4" width="58" height="8" fill="#f4efe6"/><rect x="-62" y="-4" width="58" height="8" fill="#f4efe6"/></g></g>` +
        `<path d="M384 150 L390 84 L410 84 L416 150 Z" fill="#6b4a37"/><path d="M386 86 Q400 64 414 86 Z" fill="#3e2c22"/><rect x="376" y="120" width="48" height="5" fill="#4a3428"/><rect x="396" y="132" width="8" height="18" rx="4" fill="#2e211a"/>` +
        `<g transform="translate(400 80) rotate(20)">${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a})"><rect x="-1.5" y="-66" width="3" height="62" fill="#4a3428"/><rect x="1.5" y="-64" width="11" height="50" fill="#f4efe6" opacity=".95"/><path d="M1.5 -54 L12.5 -54 M1.5 -44 L12.5 -44 M1.5 -34 L12.5 -34 M1.5 -24 L12.5 -24" stroke="#c9bfae" stroke-width="1"/></g>`).join('')}<circle r="5" fill="#2e211a"/></g>`,
    ),
  },
  switzerland: {
    name: 'Matterhorn',
    place: 'Zermatt',
    svg: scene(
      ['#8cc9ff', '#e9f6ff'],
      `<path d="M0 170 L90 110 L150 140 L210 100 L280 150 L360 96 L430 130 L500 92 L560 130 L560 220 L0 220 Z" fill="#a9b8d0"/>` +
        `<path d="M170 190 L250 120 L290 40 Q296 30 304 40 L318 70 L340 96 L420 190 Z" fill="#7d8aa6"/><path d="M297 34 L304 40 L318 70 L340 96 L420 190 L330 190 Z" fill="#69779a"/>` +
        `<path d="M262 98 L290 40 Q296 30 304 40 L318 70 L330 84 L314 92 L304 80 L296 96 L284 86 L272 100 Z" fill="#fbfcff"/>` +
        hills([[100, 178], [260, 168], [420, 182], [560, 172]], '#7cc051') +
        `<rect x="92" y="156" width="60" height="34" fill="#a5672f"/><path d="M84 158 L122 132 L160 158 Z" fill="#6b3b1f"/><rect x="102" y="166" width="12" height="10" fill="#fff3d6"/><rect x="132" y="166" width="12" height="10" fill="#fff3d6"/><rect x="88" y="174" width="68" height="3" fill="#7b4a22"/>` +
        `<rect x="190" y="120" width="3" height="72" fill="#6b6b6b"/><rect x="193" y="120" width="30" height="30" fill="#e3242b"/><rect x="205" y="126" width="6" height="18" fill="#fff"/><rect x="199" y="132" width="18" height="6" fill="#fff"/>` +
        `<path d="M470 196 L482 150 L494 196 Z" fill="#2f6b45"/><path d="M500 200 L514 146 L528 200 Z" fill="#2a6040"/>`,
    ),
  },
  italy: {
    name: 'Leaning Tower',
    place: 'Pisa',
    svg: scene(
      ['#ffd6a6', '#fff3df'],
      sun(110, 60, 30) +
        `<rect x="40" y="140" width="190" height="44" fill="#efe7d6"/><path d="M40 140 L135 116 L230 140 Z" fill="#e2d6bf"/><path d="M110 120 Q135 88 160 120 Z" fill="#e8dcc6"/>` +
        `<path d="${Array.from({ length: 9 }, (_, i) => `M${52 + i * 20} 150 L${52 + i * 20} 178`).join(' ')}" stroke="#cdbfa3" stroke-width="3"/>` +
        band(184, '#8cc461') +
        `<g transform="rotate(5 320 186)"><rect x="296" y="40" width="48" height="146" fill="#f3ede0"/><rect x="330" y="40" width="14" height="146" fill="#e0d6c2"/><path d="${Array.from({ length: 8 }, (_, i) => `M296 ${58 + i * 18} L344 ${58 + i * 18}`).join(' ')}" stroke="#cfc3ab" stroke-width="2"/><path d="${Array.from({ length: 7 }, (_, r) => Array.from({ length: 4 }, (_, c) => `M${302 + c * 11} ${64 + r * 18} l0 8`).join(' ')).join(' ')}" stroke="#b9ab90" stroke-width="3"/><rect x="304" y="24" width="32" height="16" fill="#efe7d6"/><path d="M302 24 L320 14 L338 24 Z" fill="#c9b99b"/></g>` +
        cypress(440, 190, 90) +
        cypress(470, 194, 70, '#386b44') +
        cypress(500, 190, 84) +
        cypress(250, 192, 60, '#386b44'),
    ),
  },
  spain: {
    name: 'Sagrada Família',
    place: 'Barcelona',
    svg: scene(
      ['#ffc88a', '#fff0dc'],
      sun(450, 62, 34) +
        band(186, '#e8c99b') +
        `<rect x="196" y="118" width="168" height="70" fill="#c99a6b"/><path d="M262 188 L262 150 Q280 128 298 150 L298 188 Z" fill="#8a6440"/>` +
        [
          [212, 70, 9],
          [236, 52, 10],
          [324, 52, 10],
          [348, 70, 9],
          [262, 34, 11],
          [298, 34, 11],
          [280, 14, 13],
        ]
          .map(([x, top, w]) => `<path d="M${x - w} 124 L${x - w * 0.35} ${top + 10} L${x + w * 0.35} ${top + 10} L${x + w} 124 Z" fill="#c99a6b"/><path d="M${x} ${top + 10} L${x + w * 0.35} ${top + 10} L${x + w} 124 L${x} 124 Z" fill="#b0845a"/><circle cx="${x}" cy="${top + 6}" r="${w * 0.42}" fill="#e9c46a"/><path d="${Array.from({ length: 6 }, (_, i) => `M${x - w * 0.6} ${top + 26 + i * 15} l${w * 1.2} 0`).join(' ')}" stroke="#9c7350" stroke-width="1.5" opacity=".7"/>`)
          .join('') +
        `<path d="M280 0 L280 12 M275 5 L285 5" stroke="#e9c46a" stroke-width="2"/>` +
        `<path d="M420 186 L420 40 L500 40 M420 52 L470 40" stroke="#f2b705" stroke-width="3" fill="none"/><path d="M480 40 L480 70" stroke="#6b6b6b" stroke-width="1"/>` +
        palm(110, 196, 1.1, '#3f8f4a') +
        palm(150, 200, 0.85),
    ),
  },
  'south-africa': {
    name: 'Table Mountain',
    place: 'Cape Town',
    svg: scene(
      ['#ffcfa0', '#ffecd6'],
      sun(470, 110, 30, '#fff2c8') +
        `<path d="M40 176 L100 120 L132 74 L150 92 L170 84 L400 82 L420 96 L452 74 L470 100 L530 176 Z" fill="#6c7a99"/><path d="M300 82 L400 82 L420 96 L452 74 L470 100 L530 176 L380 176 Z" fill="#5c6987"/>` +
        `<path d="M168 86 Q180 70 206 76 Q232 62 264 72 Q300 60 336 72 Q372 64 400 84 Z" fill="#fff" opacity=".92"/>` +
        skyline(90, 470, 182, 22, '#efdcc4', 9) +
        sea(180, '#3f8fc4') +
        `<path d="M130 200 L150 200 L146 206 L134 206 Z" fill="#fff"/><path d="M140 200 L140 184 L150 198 Z" fill="#fff"/>` +
        `<path d="M400 204 L426 204 L420 212 L406 212 Z" fill="#fff"/><path d="M413 204 L413 186 L426 202 Z" fill="#fff"/>`,
    ),
  },
  brazil: {
    name: 'Christ the Redeemer',
    place: 'Rio de Janeiro',
    svg: scene(
      ['#ffae7e', '#ffe2c6'],
      sun(330, 150, 44, '#ffd27a') +
        sea(168, '#2f7fb8', '#ffe2a8') +
        `<path d="M20 210 L110 130 L144 66 Q152 56 160 66 L196 130 L300 210 Z" fill="#3e6b4f"/><path d="M152 58 L160 66 L196 130 L300 210 L200 210 Z" fill="#335b43"/>` +
        `<path d="M150 60 L150 40 L136 42 L136 38 L150 36 L150 32 Q152 27 154 32 L154 36 L168 38 L168 42 L154 40 L154 60 Z" fill="#f4f1ea"/>` +
        `<path d="M370 176 Q390 106 430 100 Q462 104 474 176 Z" fill="#4c6f5c"/><path d="M466 176 Q484 142 514 140 Q540 150 548 176 Z" fill="#5d7f6a"/><path d="M430 100 L514 142" stroke="#3b3b3b" stroke-width="1"/>` +
        `<path d="M0 204 Q140 194 280 200 Q420 206 560 196 L560 220 L0 220 Z" fill="#f3d9a4"/>` +
        palm(500, 212, 0.8, '#2f7d46'),
    ),
  },
  argentina: {
    name: 'Iguazú Falls',
    place: 'Misiones',
    svg: scene(
      ['#a6dcff', '#e9f8ff'],
      cloud(460, 34, 1) +
        `<path d="M300 210 m-150 0 a150 150 0 0 1 300 0" fill="none" stroke="#ff6b6b" stroke-width="5" opacity=".35"/><path d="M300 210 m-142 0 a142 142 0 0 1 284 0" fill="none" stroke="#ffd93b" stroke-width="5" opacity=".35"/><path d="M300 210 m-134 0 a134 134 0 0 1 268 0" fill="none" stroke="#5ccf7a" stroke-width="5" opacity=".35"/><path d="M300 210 m-126 0 a126 126 0 0 1 252 0" fill="none" stroke="#4aa3ff" stroke-width="5" opacity=".35"/>` +
        `<path d="M0 100 L560 92 L560 152 L0 160 Z" fill="#9a5b3c"/><path d="M0 128 L560 120 L560 152 L0 160 Z" fill="#83492e"/>` +
        [40, 104, 176, 244, 320, 404, 478].map((x, i) => `<rect x="${x}" y="${100 - i % 2 * 2}" width="${i === 3 ? 64 : 34}" height="${62}" fill="#ffffff" opacity=".9"/><rect x="${x + 6}" y="104" width="4" height="56" fill="#d9f2ff"/>`).join('') +
        `<g fill="#2f7d46">${Array.from({ length: 16 }, (_, i) => `<circle cx="${i * 37 + 8}" cy="${92 - (i % 3) * 4}" r="${16 + (i % 3) * 3}"/>`).join('')}</g>` +
        sea(158, '#4fa7a1') +
        `<g fill="#fff" opacity=".6">${Array.from({ length: 9 }, (_, i) => `<ellipse cx="${i * 64 + 20}" cy="160" rx="40" ry="9"/>`).join('')}</g>` +
        `<g fill="#3b8f4f">${[0, 30, 520, 548].map((x) => `<circle cx="${x}" cy="210" r="28"/>`).join('')}</g>`,
    ),
  },
  mexico: {
    name: 'Chichén Itzá',
    place: 'Yucatán',
    svg: scene(
      ['#8fdcff', '#fff2d4'],
      sun(440, 58, 30) +
        `<g fill="#3f8d4a">${Array.from({ length: 18 }, (_, i) => `<circle cx="${i * 33}" cy="${168 - (i % 3) * 5}" r="${20 + (i % 2) * 6}"/>`).join('')}</g>` +
        band(176, '#3f8d4a') +
        Array.from({ length: 9 }, (_, k) => {
          const w = 300 - k * 20;
          const y = 186 - (k + 1) * 10;
          return `<rect x="${280 - w / 2}" y="${y}" width="${w}" height="10" fill="#dcc79d"/><rect x="${280}" y="${y}" width="${w / 2}" height="10" fill="#c7b083"/><rect x="${280 - w / 2}" y="${y + 8}" width="${w}" height="2" fill="#b49b6f"/>`;
        }).join('') +
        `<path d="M268 186 L272 96 L288 96 L292 186 Z" fill="#c4ac7e"/><path d="${Array.from({ length: 22 }, (_, i) => `M${270 + i * 0.2} ${100 + i * 4} l${20 - i * 0.4} 0`).join(' ')}" stroke="#a8915f" stroke-width="1"/>` +
        `<rect x="250" y="74" width="60" height="22" fill="#d3bd8f"/><rect x="280" y="74" width="30" height="22" fill="#bea679"/><rect x="273" y="80" width="14" height="16" fill="#5b4a33"/><rect x="246" y="70" width="68" height="5" fill="#bea679"/>` +
        band(196, '#8cc65a') +
        `<g fill="#4f9a5e"><path d="M70 200 L60 170 L74 196 L78 160 L84 196 L96 168 L88 200 Z"/><path d="M480 202 L470 176 L484 198 L490 164 L494 198 L508 174 L498 202 Z"/></g>`,
    ),
  },
  turkey: {
    name: 'Hagia Sophia',
    place: 'Istanbul',
    svg: scene(
      ['#ffbf9e', '#ffe6d6'],
      balloon(80, 60, 1.1, '#e8333e', '#ffcd2e') +
        balloon(150, 36, 0.7, '#2f7de1', '#fff') +
        balloon(460, 52, 1, '#ff8a2a', '#8b5cd6') +
        balloon(520, 96, 0.6, '#2fae66', '#ffcd2e') +
        sea(180, '#5b8fc2') +
        `<rect x="196" y="128" width="168" height="52" fill="#d48a7c"/><rect x="280" y="128" width="84" height="52" fill="#c27a6d"/>` +
        `<path d="M210 130 Q232 104 254 130 Z" fill="#8f9bb3"/><path d="M306 130 Q328 104 350 130 Z" fill="#8f9bb3"/>` +
        `<path d="M234 128 Q280 64 326 128 Z" fill="#9aa6bd"/><path d="M280 76 Q306 92 326 128 L280 128 Z" fill="#7f8ba3"/><rect x="278.5" y="58" width="3" height="16" fill="#e9c46a"/>` +
        [172, 204, 356, 388].map((x) => `<rect x="${x - 3}" y="54" width="6" height="126" fill="#efe6dc"/><rect x="${x - 5}" y="86" width="10" height="3" fill="#d6c9b9"/><rect x="${x - 5}" y="120" width="10" height="3" fill="#d6c9b9"/><path d="M${x - 4} 54 L${x} 32 L${x + 4} 54 Z" fill="#8f9bb3"/>`).join('') +
        `<rect x="186" y="176" width="188" height="6" fill="#b06a5e"/>`,
    ),
  },
  india: {
    name: 'Taj Mahal',
    place: 'Agra',
    svg: scene(
      ['#ffd6a3', '#fff2e2'],
      band(176, '#8cc465') +
        `<path d="M256 220 L270 178 L290 178 L304 220 Z" fill="#8ecfe6"/>` +
        `<rect x="150" y="160" width="260" height="18" fill="#f1ebe2"/><rect x="150" y="174" width="260" height="4" fill="#ddd3c5"/>` +
        `<rect x="218" y="108" width="124" height="52" fill="#f8f4ee"/><rect x="280" y="108" width="62" height="52" fill="#ebe3d7"/><path d="M262 160 L262 128 Q280 110 298 128 L298 160 Z" fill="#e1d7c8"/>` +
        `<path d="M250 110 C240 90 252 64 280 52 C308 64 320 90 310 110 Z" fill="#fbf8f2"/><path d="M280 52 C308 64 320 90 310 110 L280 110 Z" fill="#ece5d9"/><path d="M280 52 L280 30" stroke="#d4a13a" stroke-width="2"/>` +
        [[228, 98], [332, 98]].map(([x, y]) => `<rect x="${x - 7}" y="${y}" width="14" height="12" fill="#f3eee6"/><path d="M${x - 8} ${y} Q${x} ${y - 14} ${x + 8} ${y} Z" fill="#f8f4ee"/>`).join('') +
        [[162, 84], [196, 96], [364, 96], [398, 84]].map(([x, top]) => `<rect x="${x - 4}" y="${top}" width="8" height="${160 - top}" fill="#f6f1ea"/><path d="M${x - 6} ${top} Q${x} ${top - 12} ${x + 6} ${top} Z" fill="#f6f1ea"/>`).join('') +
        cypress(242, 214, 34) +
        cypress(318, 214, 34) +
        cypress(220, 220, 40) +
        cypress(340, 220, 40),
    ),
  },
  philippines: {
    name: 'Mayon Volcano',
    place: 'Albay',
    svg: scene(
      ['#9fdcff', '#eaf8ff'],
      `<g fill="#fff" opacity=".85"><ellipse cx="300" cy="44" rx="22" ry="12"/><ellipse cx="330" cy="34" rx="26" ry="13"/><ellipse cx="370" cy="30" rx="30" ry="12"/></g>` +
        `<path d="M110 190 Q240 130 268 54 L292 54 Q320 130 450 190 Z" fill="#6f7f93"/><path d="M280 54 L292 54 Q320 130 450 190 L330 190 Z" fill="#5d6c80"/><path d="M270 60 L262 90 M286 62 L296 100" stroke="#8a98aa" stroke-width="3"/>` +
        hills([[100, 176], [240, 168], [400, 178], [560, 170]], '#8fd16a') +
        hills([[120, 190], [280, 184], [440, 192], [560, 186]], '#6cbf52') +
        hills([[140, 204], [300, 198], [460, 206], [560, 200]], '#55a843') +
        `<path d="M0 182 Q140 176 280 182 Q420 188 560 180 M0 196 Q140 190 280 196 Q420 202 560 194" stroke="#4d8f3c" stroke-width="2" fill="none" opacity=".6"/>` +
        palm(70, 206, 1.1) +
        palm(500, 208, 1),
    ),
  },
  vietnam: {
    name: 'Hạ Long Bay',
    place: 'Quảng Ninh',
    svg: scene(
      ['#cde7e1', '#f2faf6'],
      ([
        [30, 70, '#a8c9bd', 120],
        [120, 60, '#a8c9bd', 104],
        [400, 80, '#a8c9bd', 110],
        [0, 60, '#79a894', 86],
        [210, 70, '#79a894', 70],
        [470, 70, '#79a894', 80],
        [120, 80, '#4f8a70', 96],
        [350, 76, '#4f8a70', 92],
      ] as [number, number, string, number][])
        .map(([x, w, c, top]) => `<path d="M${x} 186 C${x} 140 ${x + 6} ${top} ${x + w / 2} ${top} C${x + w - 6} ${top} ${x + w} 140 ${x + w} 186 Z" fill="${c}"/>`)
        .join('') +
        sea(168, '#5fb3ad') +
        `<path d="M250 190 L330 190 L320 204 L262 204 Z" fill="#6b3f22"/><path d="M262 188 L270 120 L300 120 L296 188 Z" fill="#e0562b"/><path d="M300 188 L306 134 L326 136 L320 188 Z" fill="#e8743b"/><path d="M266 136 L298 136 M265 152 L297 152 M264 168 L297 168" stroke="#a83a1c" stroke-width="2"/>`,
    ),
  },
  'united-states': {
    name: 'Golden Gate Bridge',
    place: 'San Francisco',
    svg: scene(
      ['#ffd08f', '#fff0d8'],
      sun(470, 70, 30) +
        `<path d="M0 140 Q60 110 140 130 L140 170 L0 170 Z" fill="#8a9a6e"/><path d="M400 136 Q480 104 560 120 L560 170 L400 170 Z" fill="#7d8f62"/>` +
        sea(150, '#3f86b8') +
        `<path d="M0 72 Q90 66 178 42 Q290 140 402 42 Q490 66 560 72" stroke="#c8452f" stroke-width="3" fill="none"/>` +
        `<path d="${Array.from({ length: 38 }, (_, i) => {
          const x = 8 + i * 14.6;
          const t = x < 178 ? x / 178 : x < 402 ? (x - 178) / 224 : (x - 402) / 158;
          const y = x < 178 ? 72 - (72 - 42) * t * t : x < 402 ? 42 + 4 * 49 * t * (1 - t) : 42 + (72 - 42) * t * t;
          return `M${x} ${y} L${x} 138`;
        }).join(' ')}" stroke="#c8452f" stroke-width="1"/>` +
        `<rect x="0" y="136" width="560" height="7" fill="#b93d29"/>` +
        [178, 402].map((x) => `<rect x="${x - 7}" y="36" width="14" height="136" fill="#c8452f"/><rect x="${x - 7}" y="60" width="14" height="4" fill="#9e3322"/><rect x="${x - 7}" y="96" width="14" height="4" fill="#9e3322"/>`).join('') +
        `<g fill="#fff" opacity=".7"><ellipse cx="80" cy="160" rx="70" ry="8"/><ellipse cx="300" cy="166" rx="90" ry="7"/><ellipse cx="500" cy="158" rx="60" ry="7"/></g>`,
    ),
  },
  australia: {
    name: 'Sydney Opera House',
    place: 'Sydney',
    svg: scene(
      ['#8ad4ff', '#e8f8ff'],
      cloud(460, 40, 1.1) +
        `<path d="M-10 150 Q110 30 230 150" stroke="#7d8796" stroke-width="8" fill="none"/><path d="M-10 150 Q110 60 230 150" stroke="#7d8796" stroke-width="3" fill="none"/><rect x="0" y="122" width="240" height="5" fill="#6b7482"/><rect x="226" y="112" width="16" height="44" fill="#a59a88"/>` +
        sea(156, '#2f7fc1') +
        `<rect x="250" y="150" width="270" height="20" fill="#c9b79a"/>` +
        [
          [268, 76, 52],
          [312, 92, 46],
          [350, 66, 56],
          [400, 86, 48],
          [440, 102, 40],
          [470, 116, 34],
        ]
          .map(([x, h, w]) => `<path d="M${x} 150 L${x + w} 150 Q${x + w * 0.85} ${150 - h * 0.6} ${x + w * 0.15} ${150 - h} Q${x + w * 0.3} ${150 - h * 0.45} ${x} 150 Z" fill="#fbfbf8"/><path d="M${x + w * 0.45} 150 L${x + w} 150 Q${x + w * 0.85} ${150 - h * 0.6} ${x + w * 0.15} ${150 - h} Z" fill="#dfe4ea"/>`)
          .join('') +
        `<path d="M60 186 L84 186 L80 192 L64 192 Z" fill="#fff"/><path d="M72 186 L72 166 L84 184 Z" fill="#fff"/>`,
    ),
  },
  pyramids: {
    name: 'Pyramids of Giza',
    place: 'Egypt',
    svg: scene(
      ['#ffcb6e', '#fff3cf'],
      sun(440, 70, 42, '#fffae4') +
        `<path d="M300 186 L380 92 L460 186 Z" fill="#e3b867"/><path d="M380 92 L460 186 L396 186 Z" fill="#c9974a"/>` +
        `<path d="M150 188 L250 66 L350 188 Z" fill="#eac073"/><path d="M250 66 L350 188 L272 188 Z" fill="#cf9c4e"/>` +
        `<path d="M70 190 L124 128 L178 190 Z" fill="#e3b867"/><path d="M124 128 L178 190 L134 190 Z" fill="#c9974a"/>` +
        hills([[120, 186], [300, 194], [440, 184], [560, 190]], '#e8c27a') +
        hills([[100, 204], [260, 198], [420, 208], [560, 200]], '#dcb062') +
        `<g fill="#6f4c2c" transform="translate(420 196)"><ellipse cx="0" cy="0" rx="16" ry="7"/><ellipse cx="-3" cy="-6" rx="7" ry="5"/><path d="M12 -2 L20 -16 L25 -16 L18 0 Z"/><rect x="-12" y="4" width="3" height="12"/><rect x="-4" y="4" width="3" height="12"/><rect x="5" y="4" width="3" height="12"/><rect x="11" y="4" width="3" height="12"/></g>` +
        palm(60, 200, 1, '#3f8a4a'),
    ),
  },
  'machu-picchu': {
    name: 'Machu Picchu',
    place: 'Peru',
    svg: scene(
      ['#bfe6ff', '#f0faff'],
      cloud(130, 46, 1.2) +
        `<path d="M0 150 L80 96 L160 130 L240 90 L300 120 L560 100 L560 220 L0 220 Z" fill="#9dc2ad"/>` +
        `<path d="M300 186 L360 70 Q378 40 396 64 L430 120 L470 186 Z" fill="#3f7d4f"/><path d="M378 52 Q388 50 396 64 L430 120 L470 186 L400 186 Z" fill="#356b43"/>` +
        `<g fill="#fff" opacity=".8"><ellipse cx="430" cy="120" rx="50" ry="9"/><ellipse cx="320" cy="140" rx="40" ry="7"/></g>` +
        Array.from({ length: 6 }, (_, i) => `<path d="M${20 + i * 12} ${150 + i * 12} L${300 - i * 6} ${150 + i * 12} L${300 - i * 6} ${160 + i * 12} L${20 + i * 12} ${160 + i * 12} Z" fill="${i % 2 ? '#79bd58' : '#86c862'}"/><rect x="${20 + i * 12}" y="${158 + i * 12}" width="${280 - i * 18}" height="2" fill="#8d8476"/>`).join('') +
        [[90, 150], [130, 150], [170, 150], [210, 150], [150, 136], [190, 136]].map(([x, y]) => `<path d="M${x} ${y} L${x} ${y - 12} L${x + 10} ${y - 22} L${x + 20} ${y - 12} L${x + 20} ${y} Z" fill="#a8a093"/><rect x="${x + 7}" y="${y - 10}" width="6" height="8" fill="#6f675c"/>`).join('') +
        `<g fill="#f5efe4" transform="translate(470 204)"><ellipse cx="0" cy="0" rx="14" ry="7"/><path d="M10 -4 L14 -24 L19 -24 L16 -2 Z"/><rect x="-10" y="4" width="3" height="10"/><rect x="7" y="4" width="3" height="10"/><path d="M14 -24 L13 -29 L16 -26 Z"/></g>`,
    ),
  },
  'great-wall': {
    name: 'Great Wall',
    place: 'China',
    svg: scene(
      ['#ffd6ab', '#fff2e3'],
      sun(120, 60, 32) +
        hills([[100, 110], [220, 130], [340, 96], [460, 118], [560, 104]], '#b9c6d6') +
        hills([[80, 140], [200, 120], [320, 146], [440, 112], [560, 132]], '#8fae9a') +
        hills([[100, 168], [240, 150], [380, 172], [500, 146], [560, 160]], '#5e9160') +
        `<path d="M-10 186 C60 166 90 126 150 132 S240 160 300 124 S400 84 470 104 S540 124 570 116" stroke="#b49a78" stroke-width="12" fill="none"/>` +
        `<path d="M-10 180 C60 160 90 120 150 126 S240 154 300 118 S400 78 470 98 S540 118 570 110" stroke="#9a8160" stroke-width="4" stroke-dasharray="5 4" fill="none"/>` +
        [[150, 126], [300, 116], [470, 98]].map(([x, y]) => `<rect x="${x - 12}" y="${y - 22}" width="24" height="24" fill="#c2a985"/><rect x="${x - 14}" y="${y - 25}" width="28" height="5" fill="#9a8160"/><rect x="${x - 3}" y="${y - 15}" width="6" height="8" fill="#5b4a36"/>`).join('') +
        hills([[120, 206], [300, 200], [460, 210], [560, 204]], '#4a7f4c'),
    ),
  },
  moai: {
    name: 'Moai Statues',
    place: 'Easter Island',
    svg: scene(
      ['#ff9a76', '#ffd7a6'],
      sun(430, 136, 46, '#ffe1a1') +
        sea(148, '#3a6fa0', '#ffd7a6') +
        `<path d="M0 176 Q160 150 320 164 Q440 172 560 158 L560 220 L0 220 Z" fill="#5f8f48"/>` +
        `<rect x="90" y="166" width="300" height="12" fill="#6f655c"/>` +
        moai(120, 168, 1, false) +
        moai(180, 168, 1.1, true) +
        moai(244, 168, 1.15, false) +
        moai(306, 168, 1.05, true) +
        moai(362, 168, 0.95, false),
    ),
  },
};

/** A data URL for the landmark scene, or null for tiles without one. */
export function landmarkUrl(id: string): string | null {
  const l = LANDMARKS[id];
  return l ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(l.svg)}` : null;
}
