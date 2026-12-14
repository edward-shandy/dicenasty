import type { Landmark } from '../landmarks';
import { band, birds, cloud, cypress, hazeBand, palm, people, reflect, rep, ridge, sailboat, scene, shadow, skyline, sun, tree, tuft, volume, water, windows, wisp } from './kit';

/** A five-tier pagoda in red lacquer with upturned eaves. */
function pagoda(cx: number, base: number, s: number): string {
  let out = `<rect x="${cx - 18 * s}" y="${base - 6 * s}" width="${36 * s}" height="${6 * s}" fill="#8f8276"/>`;
  for (let k = 0; k < 5; k++) {
    const w = (40 - k * 6) * s;
    const y = base - 6 * s - (k + 1) * 20 * s;
    out += `<rect x="${cx - w / 2 + 4 * s}" y="${y + 5 * s}" width="${w - 8 * s}" height="${15 * s}" fill="#9b3a2f"/><rect x="${cx}" y="${y + 5 * s}" width="${w / 2 - 4 * s}" height="${15 * s}" fill="#7a2c24"/>`;
    out += `<path d="M${cx - w / 2 - 9 * s} ${y + 4 * s} Q${cx - w / 2} ${y + 7 * s} ${cx - w / 2 + 2 * s} ${y} L${cx + w / 2 - 2 * s} ${y} Q${cx + w / 2} ${y + 7 * s} ${cx + w / 2 + 9 * s} ${y + 4 * s} L${cx + w / 2} ${y + 8 * s} L${cx - w / 2} ${y + 8 * s} Z" fill="#3d3a44"/>`;
  }
  const top = base - 6 * s - 5 * 20 * s;
  return out + `<rect x="${cx - 1.2 * s}" y="${top - 22 * s}" width="${2.4 * s}" height="${22 * s}" fill="#d4a13a"/>${rep(4, (i) => `<rect x="${cx - 3 * s}" y="${top - 18 * s + i * 4 * s}" width="${6 * s}" height="${1.6 * s}" fill="#d4a13a"/>`)}`;
}

/** A cherry tree in bloom. */
const sakura = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0 Q-4 -22 -12 -34 M-2 -20 Q6 -30 14 -36 M-3 0 L3 0 Q2 -20 -2 -24" stroke="#5b3a2a" stroke-width="5" fill="none" stroke-linecap="round"/>` +
  `<g fill="#f7a8c4"><circle cx="-14" cy="-40" r="16"/><circle cx="10" cy="-44" r="18"/><circle cx="-2" cy="-56" r="15"/><circle cx="22" cy="-32" r="11"/><circle cx="-26" cy="-30" r="11"/></g>` +
  `<g fill="#ffd1e1"><circle cx="-8" cy="-50" r="7"/><circle cx="12" cy="-52" r="8"/><circle cx="-20" cy="-40" r="5"/></g>` +
  rep(6, (i) => `<circle cx="${-24 + i * 9}" cy="${-14 + ((i * 7) % 10)}" r="1.6" fill="#f7a8c4"/>`) +
  `</g>`;

/** A karst island: tall rounded limestone tower with a green cap and a dark seaward side. */
function karst(x: number, w: number, base: number, top: number, c: string, cap: string): string {
  const shape = `<path d="M${x} ${base} C${x - 4} ${base - (base - top) * 0.5} ${x + w * 0.1} ${top} ${x + w * 0.5} ${top} C${x + w * 0.9} ${top} ${x + w + 4} ${base - (base - top) * 0.5} ${x + w} ${base} Z" fill="${c}"/>`;
  return (
    shape +
    `<path d="M${x + w * 0.5} ${top} C${x + w * 0.9} ${top} ${x + w + 4} ${base - (base - top) * 0.5} ${x + w} ${base} L${x + w * 0.62} ${base} C${x + w * 0.7} ${base - (base - top) * 0.5} ${x + w * 0.7} ${top + 10} ${x + w * 0.5} ${top} Z" fill="#000" opacity=".13"/>` +
    `<path d="M${x + w * 0.12} ${top + (base - top) * 0.18} C${x + w * 0.2} ${top - 4} ${x + w * 0.8} ${top - 4} ${x + w * 0.88} ${top + (base - top) * 0.18} Q${x + w * 0.5} ${top + (base - top) * 0.28} ${x + w * 0.12} ${top + (base - top) * 0.18} Z" fill="${cap}"/>`
  );
}

/** A Vietnamese junk with ribbed sails. */
function junk(x: number, y: number, s: number): string {
  return (
    `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-44 0 L44 0 Q40 12 30 14 L-34 14 Q-44 10 -44 0 Z" fill="#6b3f22"/><path d="M-44 0 L44 0 L44 4 L-44 4 Z" fill="#8a5632"/>` +
    `<path d="M-26 -2 L-22 -62 L2 -60 L-2 -2 Z" fill="#e0562b"/><path d="M6 -2 L10 -72 L36 -68 L32 -2 Z" fill="#ea6f36"/>` +
    rep(5, (i) => `<path d="M-25 ${-10 - i * 11} L0 ${-9 - i * 11}" stroke="#a83a1c" stroke-width="1.6"/><path d="M7 ${-10 - i * 12} L34 ${-9 - i * 12}" stroke="#b6461f" stroke-width="1.6"/>`) +
    `<path d="M-22 -62 L-22 0 M10 -72 L10 0" stroke="#4a2c18" stroke-width="2"/></g>`
  );
}

export const ASIA: Record<string, Landmark> = {
  indonesia: {
    name: 'Monas',
    place: 'Jakarta',
    svg: scene({
      sky: ['#4fb8ec', '#9fdaf6', '#e6f7fd'],
      body:
        sun(110, 58, 22) +
        cloud(420, 46, 1.2) +
        cloud(214, 30, 0.75) +
        birds(300, 30, 3) +
        skyline(0, 200, 182, 74, '#b4d8e8', 11, '#d9eef6') +
        skyline(372, 560, 182, 86, '#b4d8e8', 5, '#d9eef6') +
        hazeBand(110, 186) +
        band(182, '#86c257') +
        `<rect x="0" y="198" width="560" height="22" fill="#e4dcc6"/><rect x="0" y="198" width="560" height="2" fill="#cfc4aa"/>` +
        shadow(282, 192, 100, 6) +
        // Cup-shaped base (the "lumpang"), shaft, platform and the gilded flame.
        volume(
          'monas',
          `<path d="M192 190 L206 174 L354 174 L368 190 Z" fill="#efe9da"/><path d="M228 174 L218 152 L342 152 L332 174 Z" fill="#f7f3ea"/>` +
            `<path d="M264 152 L269 56 L291 56 L296 152 Z" fill="#f8f5ee"/><path d="M258 56 L302 56 L295 46 L265 46 Z" fill="#ece6d8"/>`,
          [190, 46, 180, 146],
        ) +
        rep(10, (i) => `<rect x="${232 + i * 10}" y="158" width="5" height="12" fill="#d8d0bf"/>`) +
        `<path d="M268 70 L292 70 M267 92 L293 92 M266 116 L294 116" stroke="#e3dccd" stroke-width="2"/>` +
        `<path d="M280 4 C268 18 271 30 266 36 C263 42 270 47 280 47 C290 47 297 42 294 36 C289 30 292 18 280 4 Z" fill="#e8a400"/>` +
        `<path d="M280 16 C274 26 276 33 273 38 C272 42 276 45 280 45 C284 45 288 42 287 38 C284 33 286 26 280 16 Z" fill="#ffd84a"/>` +
        `<path d="M276 30 Q280 24 283 30" stroke="#fff3b0" stroke-width="1.5" fill="none"/>` +
        palm(112, 198, 1.15) +
        palm(158, 202, 0.9, '#3a9a58', -1) +
        palm(430, 200, 1.1, '#2f8f4e', -1) +
        palm(476, 206, 0.85, '#3a9a58') +
        people(210, 212, 5, 1, 14) +
        people(330, 214, 4, 1, 16),
    }),
  },
  japan: {
    name: 'Mount Fuji',
    place: 'Honshu',
    svg: scene({
      sky: ['#ffb7c9', '#ffd8e0', '#fff1ea'],
      body:
        sun(410, 70, 32, '#ec4b4b') +
        wisp(80, 60, 110, 0.55) +
        wisp(110, 68, 70, 0.4) +
        birds(150, 40, 3, 0.9, '#7a4a5a') +
        // Fuji: blue-violet cone, snow cap with streaks, shaded east flank.
        volume('fuji', `<path d="M60 186 C150 150 218 98 252 66 Q268 54 286 66 C322 98 392 150 486 186 Z" fill="#5d6fb3"/>`, [60, 54, 426, 132]) +
        `<path d="M226 88 C240 76 248 70 252 66 Q268 54 286 66 C292 70 300 76 314 88 L302 96 L294 86 L286 100 L276 88 L266 102 L258 90 L246 100 L238 92 Z" fill="#fbfbff"/>` +
        `<path d="M258 92 L254 112 M276 90 L276 116 M292 92 L298 110" stroke="#fbfbff" stroke-width="2.2" stroke-linecap="round"/>` +
        hazeBand(130, 186) +
        // Lake Kawaguchi with the mountain's reflection.
        water(170, '#86b6e0', '#5d8cc0', '#ffe7ef', 'lake') +
        reflect(`<path d="M60 186 C150 150 218 98 252 66 Q268 54 286 66 C322 98 392 150 486 186 Z" fill="#5d6fb3"/>`, 170, 0.16) +
        ridge([[70, 188], [200, 196], [360, 190], [560, 186]], '#5f9e4a') +
        pagoda(106, 198, 1) +
        sakura(468, 206, 1.15) +
        sakura(530, 214, 0.8) +
        rep(5, (i) => tuft(180 + i * 46, 214, 1, '#4f8a3c')),
    }),
  },
  'south-korea': {
    name: 'N Seoul Tower',
    place: 'Seoul',
    svg: scene({
      sky: ['#7fc0f5', '#bfe0fb', '#eef8ff'],
      body:
        cloud(104, 50, 1) +
        cloud(470, 38, 1.2) +
        wisp(220, 30, 80) +
        skyline(0, 560, 196, 38, '#c4d8e6', 15, '#e8f2f8') +
        hazeBand(150, 200) +
        // Namsan hill and the tower on top.
        `<path d="M150 200 C210 140 260 118 316 118 C372 118 430 150 500 200 Z" fill="#5f9e52"/>` +
        rep(14, (i) => `<circle cx="${180 + i * 22}" cy="${180 - Math.sin((i / 13) * Math.PI) * 52}" r="${12 + (i % 3) * 2}" fill="${i % 2 ? '#4f8f45' : '#6aab58'}"/>`) +
        volume(
          'nseoul',
          `<path d="M312 124 L313 52 L321 52 L322 124 Z" fill="#eceff4"/><path d="M302 126 L332 126 L336 138 L298 138 Z" fill="#cfd6e2"/>` +
            `<path d="M300 66 L334 66 L330 84 L304 84 Z" fill="#dfe4ec"/><rect x="301" y="57" width="32" height="10" rx="4" fill="#e05252"/>`,
          [298, 40, 38, 98],
        ) +
        `<rect x="303" y="70" width="28" height="3" fill="#7fa5c9"/><rect x="304" y="76" width="26" height="3" fill="#7fa5c9"/>` +
        `<rect x="315.5" y="10" width="3" height="44" fill="#e9ecf2"/>${rep(4, (i) => `<rect x="315.5" y="${14 + i * 10}" width="3" height="4" fill="#e05252"/>`)}` +
        band(200, '#d9c9a5') +
        // A palace gate with a green-and-red painted roof.
        shadow(118, 202, 100, 4) +
        `<rect x="40" y="152" width="9" height="48" fill="#b8322c"/><rect x="108" y="152" width="9" height="48" fill="#b8322c"/><rect x="176" y="152" width="9" height="48" fill="#b8322c"/>` +
        `<rect x="34" y="146" width="158" height="10" fill="#2f8f6b"/>${rep(16, (i) => `<rect x="${36 + i * 10}" y="149" width="5" height="4" fill="#f2b705"/>`)}` +
        `<path d="M6 138 Q20 146 36 144 L188 144 Q204 146 218 138 Q208 154 190 152 L34 152 Q16 154 6 138 Z" fill="#3b4252"/><path d="M40 144 Q112 116 184 144 Z" fill="#4a5263"/>${rep(14, (i) => `<path d="M${46 + i * 10} 144 L${46 + i * 10} ${136 - Math.sin((i / 13) * Math.PI) * 6}" stroke="#5b6476" stroke-width="2"/>`)}` +
        `<rect x="56" y="168" width="38" height="32" fill="#5e2a22"/><rect x="124" y="168" width="38" height="32" fill="#5e2a22"/>` +
        rep(3, (i) => tree(400 + i * 50, 214, 14, '#5f9e52')) +
        people(220, 214, 4, 1, 14),
    }),
  },
  india: {
    name: 'Taj Mahal',
    place: 'Agra',
    svg: scene({
      sky: ['#ffb889', '#ffd3a8', '#fff0de'],
      body:
        sun(450, 66, 22, '#fff1cf') +
        cloud(110, 44, 0.9, 0.85, '#ffe0c8') +
        birds(380, 46, 4, 0.9, '#7a5040') +
        ridge([[0, 168], [280, 164], [560, 168]], '#e7c7a5') +
        hazeBand(130, 176) +
        band(172, '#88c063') +
        // Plinth, main hall with its great iwan, onion dome, chattris and four minarets.
        `<rect x="130" y="160" width="300" height="14" fill="#f3ede3"/><rect x="130" y="170" width="300" height="4" fill="#ddd2c2"/>` +
        volume(
          'taj',
          `<rect x="214" y="104" width="132" height="58" fill="#faf6ef"/><path d="M246 106 C236 86 250 58 280 44 C310 58 324 86 314 106 Z" fill="#fcf9f4"/>` +
            `<rect x="232" y="100" width="96" height="8" fill="#f2ece2"/>`,
          [214, 30, 132, 132],
        ) +
        `<path d="M262 162 L262 124 Q280 104 298 124 L298 162 Z" fill="#e3d9ca"/><path d="M266 162 L266 128 Q280 112 294 128 L294 162 Z" fill="#cfc2ae"/>` +
        `<path d="M260 122 Q280 98 300 122" stroke="#d4a13a" stroke-width="1.2" fill="none"/>` +
        windows(222, 116, 2, 2, 10, 16, 6, 8, '#d8ccb8', true) +
        windows(312, 116, 2, 2, 10, 16, 6, 8, '#d8ccb8', true) +
        `<path d="M280 44 L280 24 M277 28 L283 28" stroke="#d4a13a" stroke-width="2"/><circle cx="280" cy="22" r="2" fill="#d4a13a"/>` +
        [[230, 96], [330, 96]].map(([x, y]) => `<rect x="${x - 8}" y="${y}" width="16" height="10" fill="#f5f0e8"/><path d="M${x - 9} ${y} Q${x} ${y - 16} ${x + 9} ${y} Z" fill="#fbf8f2"/><rect x="${x - 0.6}" y="${y - 20}" width="1.2" height="6" fill="#d4a13a"/>`).join('') +
        [[150, 76], [184, 90], [376, 90], [410, 76]].map(([x, top]) => `<rect x="${x - 4.5}" y="${top}" width="9" height="${162 - top}" fill="#f7f2ea"/><rect x="${x}" y="${top}" width="4.5" height="${162 - top}" fill="#e6dccd"/><rect x="${x - 7}" y="${top + 22}" width="14" height="3" fill="#ddd2c2"/><rect x="${x - 7}" y="${top + 50}" width="14" height="3" fill="#ddd2c2"/><path d="M${x - 7} ${top} Q${x} ${top - 14} ${x + 7} ${top} Z" fill="#faf6ef"/>`).join('') +
        // The long reflecting pool and its cypress rows.
        `<path d="M244 220 L264 176 L296 176 L316 220 Z" fill="#8ecfe6"/>` +
        `<clipPath id="pool"><path d="M244 220 L264 176 L296 176 L316 220 Z"/></clipPath>` +
        `<g clip-path="url(#pool)"><g transform="translate(0 340) scale(1 -1)" opacity=".35"><path d="M246 106 C236 86 250 58 280 44 C310 58 324 86 314 106 Z" fill="#fff"/><rect x="214" y="104" width="132" height="58" fill="#fff"/></g></g>` +
        rep(4, (i) => cypress(236 - i * 14, 186 + i * 10, 26 + i * 6)) +
        rep(4, (i) => cypress(324 + i * 14, 186 + i * 10, 26 + i * 6)) +
        people(90, 206, 3, 1.1, 14) +
        people(440, 208, 3, 1.1, 14),
    }),
  },
  philippines: {
    name: 'Mayon Volcano',
    place: 'Albay',
    svg: scene({
      sky: ['#62c1f2', '#a8dcf8', '#e8f7fd'],
      body:
        // A plume drifting off the crater.
        `<g fill="#fff" opacity=".9"><ellipse cx="292" cy="44" rx="14" ry="9"/><ellipse cx="312" cy="36" rx="20" ry="11"/><ellipse cx="344" cy="30" rx="26" ry="11"/><ellipse cx="384" cy="28" rx="24" ry="9"/></g>` +
        `<g fill="#e3ebf3" opacity=".9"><ellipse cx="316" cy="40" rx="18" ry="5"/><ellipse cx="350" cy="35" rx="22" ry="5"/></g>` +
        cloud(100, 54, 0.9) +
        birds(160, 80, 3) +
        // The perfect cone with lava gullies.
        volume('mayon', `<path d="M90 190 C200 162 250 110 268 54 L292 54 C310 110 360 162 470 190 Z" fill="#6f7c90"/>`, [90, 50, 380, 140]) +
        `<path d="M268 56 L262 92 L256 126 M276 56 L274 100 M286 58 L292 96 L300 132 M296 60 L310 104" stroke="#8a97a8" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M266 54 L294 54 L290 60 L270 60 Z" fill="#4a5466"/>` +
        hazeBand(120, 188) +
        // Rice terraces stepping down in front.
        rep(5, (i) => ridge([[100, 170 + i * 9], [260, 164 + i * 9], [420, 172 + i * 9], [560, 166 + i * 9]], ['#a6d873', '#8fcb62', '#7cc053', '#6ab447', '#5aa63d'][i])) +
        rep(5, (i) => `<path d="M0 ${172 + i * 9} Q140 ${166 + i * 9} 280 ${170 + i * 9} Q420 ${175 + i * 9} 560 ${168 + i * 9}" stroke="#e2f2c8" stroke-width="1.2" fill="none" opacity=".7"/>`) +
        // Nipa hut on stilts.
        `<g transform="translate(468 196)"><rect x="-18" y="-10" width="36" height="16" fill="#c79a5a"/><path d="M-26 -10 L0 -30 L26 -10 Z" fill="#a1804f"/><path d="M-14 6 L-14 14 M14 6 L14 14 M0 6 L0 14" stroke="#7a5a32" stroke-width="2"/><rect x="-5" y="-6" width="10" height="12" fill="#6b4a2a"/></g>` +
        palm(70, 214, 1.1) +
        palm(112, 218, 0.8, '#3a9a58', -1) +
        palm(530, 216, 0.9, '#2f8f4e', -1),
    }),
  },
  vietnam: {
    name: 'Hạ Long Bay',
    place: 'Quảng Ninh',
    svg: scene({
      sky: ['#c7e6e2', '#e2f2ef', '#f6fbf8'],
      haze: '#eef7f4',
      body:
        sun(130, 54, 20, '#fffbe8') +
        birds(330, 40, 4, 0.8, '#5a6b66') +
        karst(20, 78, 182, 86, '#b9d5cb', '#a3c7b5') +
        karst(126, 64, 182, 72, '#b9d5cb', '#a3c7b5') +
        karst(400, 90, 182, 80, '#b9d5cb', '#a3c7b5') +
        karst(490, 60, 182, 96, '#b9d5cb', '#a3c7b5') +
        hazeBand(70, 186) +
        karst(-10, 70, 184, 104, '#86b09e', '#6f9e87') +
        karst(210, 74, 184, 94, '#86b09e', '#6f9e87') +
        karst(462, 80, 184, 104, '#86b09e', '#6f9e87') +
        karst(100, 92, 186, 112, '#5b8f76', '#4f8a6c') +
        karst(340, 98, 186, 100, '#5b8f76', '#4f8a6c') +
        water(176, '#7ec2bb', '#4f9b96', '#ffffff') +
        reflect(karst(100, 92, 186, 112, '#5b8f76', '#4f8a6c') + karst(340, 98, 186, 100, '#5b8f76', '#4f8a6c'), 186, 0.18) +
        junk(278, 196, 0.95) +
        sailboat(470, 200, 0.7, '#f3e9d2') +
        sailboat(66, 198, 0.55, '#f3e9d2'),
    }),
  },
  'great-wall': {
    name: 'Great Wall',
    place: 'China',
    svg: scene({
      sky: ['#ffbf8e', '#ffd8b0', '#fff1e2'],
      body:
        sun(118, 62, 26) +
        birds(380, 44, 4, 0.9, '#7a5040') +
        ridge([[80, 100], [200, 118], [320, 88], [440, 110], [560, 96]], '#bfc6d8') +
        ridge([[60, 128], [180, 112], [300, 136], [420, 104], [560, 124]], '#9db3a7') +
        hazeBand(90, 160) +
        ridge([[80, 158], [220, 140], [360, 164], [480, 136], [560, 150]], '#6f9e6a') +
        // The wall snaking over the ridges: walkway, crenellated parapet, watchtowers.
        `<path d="M-10 196 C60 176 96 136 156 140 S246 166 304 132 S398 92 470 110 S542 128 572 120" stroke="#8a7258" stroke-width="16" fill="none"/>` +
        `<path d="M-10 190 C60 170 96 130 156 134 S246 160 304 126 S398 86 470 104 S542 122 572 114" stroke="#c8ae88" stroke-width="10" fill="none"/>` +
        `<path d="M-10 184 C60 164 96 124 156 128 S246 154 304 120 S398 80 470 98 S542 116 572 108" stroke="#b39874" stroke-width="5" stroke-dasharray="4 3" fill="none"/>` +
        [[156, 132], [304, 124], [470, 100]]
          .map(([x, y]) => volume(`tw${x}`, `<rect x="${x - 14}" y="${y - 26}" width="28" height="30" fill="#cfb58f"/><rect x="${x - 17}" y="${y - 30}" width="34" height="6" fill="#a88f6c"/>`, [x - 17, y - 32, 34, 36]) + rep(4, (i) => `<rect x="${x - 16 + i * 9}" y="${y - 35}" width="5" height="5" fill="#a88f6c"/>`) + `<path d="M${x - 5} ${y + 4} L${x - 5} ${y - 10} Q${x} ${y - 16} ${x + 5} ${y - 10} L${x + 5} ${y + 4} Z" fill="#4e3d2b"/>`)
          .join('') +
        ridge([[100, 204], [260, 196], [420, 208], [560, 200]], '#4a7f4c') +
        rep(6, (i) => tree(40 + i * 96, 218, 11, '#3f7343')) +
        people(296, 126, 3, 0.7, 7),
    }),
  },
};
