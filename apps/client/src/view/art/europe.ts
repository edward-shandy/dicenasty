import type { Landmark } from '../landmarks';
import { band, birds, cloud, cypress, hazeBand, palm, pine, people, rep, ridge, scene, shadow, skyline, sun, tree, tuft, volume, water, windows, wisp } from './kit';

/** A Paris block: cream stone, wrought balconies and a blue-grey mansard roof with dormers. */
function haussmann(x: number, w: number, base: number, h: number): string {
  const top = base - h;
  return (
    `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="#f1dfc4"/>` +
    `<path d="M${x - 2} ${top} L${x + 6} ${top - 16} L${x + w - 6} ${top - 16} L${x + w + 2} ${top} Z" fill="#7f8aa3"/>` +
    rep(Math.floor((w - 8) / 14), (i) => `<rect x="${x + 7 + i * 14}" y="${top - 12}" width="6" height="8" fill="#e9eef7"/><path d="M${x + 6 + i * 14} ${top - 12} L${x + 10 + i * 14} ${top - 16} L${x + 14 + i * 14} ${top - 12} Z" fill="#6a748c"/>`) +
    windows(x + 5, top + 6, Math.floor((w - 6) / 12), Math.floor((h - 10) / 14), 6, 9, 6, 5, '#a37a5c') +
    rep(Math.floor((h - 10) / 14), (r) => `<rect x="${x + 2}" y="${top + 15 + r * 14}" width="${w - 4}" height="1.6" fill="#3b3550" opacity=".55"/>`) +
    `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="url(#shadeD)"/>`
  );
}

/** Eiffel Tower outline (legs with the great arch, two platforms, spire), centred on x = 280. */
const EIFFEL =
  `<path d="M226 186 C242 166 254 152 261 140 L299 140 C306 152 318 166 334 186 L316 186 C306 170 294 162 280 162 C266 162 254 170 244 186 Z"/>` +
  `<path d="M264 138 L269 100 L291 100 L296 138 Z"/>` +
  `<path d="M272 98 L277 42 L283 42 L288 98 Z"/>` +
  `<path d="M276.5 42 L280 14 L283.5 42 Z"/>` +
  `<rect x="256" y="136" width="48" height="6"/><rect x="266" y="97" width="28" height="5"/><rect x="274.5" y="38" width="11" height="5"/><rect x="279.3" y="2" width="1.4" height="14"/>`;

const eiffel = (): string => {
  const brace = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} L${x2} ${y2}`;
  const lattice = [
    brace(244, 178, 262, 146), brace(258, 178, 246, 160), brace(316, 178, 298, 146), brace(302, 178, 314, 160),
    brace(266, 136, 292, 104), brace(294, 136, 268, 104), brace(273, 96, 287, 70), brace(287, 96, 273, 70), brace(275, 68, 285, 46), brace(285, 68, 275, 46),
  ].join(' ');
  return (
    volume('eiffel', EIFFEL.replaceAll('<path', '<path fill="#7a4b33"').replaceAll('<rect', '<rect fill="#5d3826"'), [220, 0, 120, 190]) +
    `<path d="${lattice}" stroke="#c48a63" stroke-width="1.1" opacity=".75"/>` +
    `<path d="M262 140 L298 140 M270 100 L290 100" stroke="#f6c08f" stroke-width="1" opacity=".8"/>`
  );
};

export const EUROPE: Record<string, Landmark> = {
  france: {
    name: 'Eiffel Tower',
    place: 'Paris',
    svg: scene({
      sky: ['#f6a07e', '#ffc99a', '#ffe9c9'],
      body:
        sun(438, 96, 24, '#fff3cf') +
        cloud(118, 50, 1.05, 0.95, '#ffd9c2') +
        cloud(470, 34, 0.7, 0.9, '#ffd9c2') +
        wisp(320, 60, 90, 0.5) +
        birds(360, 46, 3, 0.9) +
        skyline(0, 560, 176, 30, '#f1c4a3', 6) +
        hazeBand(130, 180) +
        haussmann(18, 70, 186, 52) +
        haussmann(92, 58, 186, 44) +
        haussmann(404, 62, 186, 46) +
        haussmann(470, 80, 186, 56) +
        eiffel() +
        band(186, '#d9c3a1') +
        water(196, '#6f8fb0', '#3f6489', '#ffd9b0') +
        `<path d="M150 194 Q190 176 230 194 Q270 176 310 194 Q350 176 390 194 L390 200 L150 200 Z" fill="#cdb48e"/>` +
        `<path d="M150 200 L390 200" stroke="#a88f6a" stroke-width="3"/>` +
        rep(3, (i) => `<path d="M${168 + i * 80} 200 Q${190 + i * 80} 184 ${212 + i * 80} 200 Z" fill="#41617f"/>`) +
        `<path d="M118 186 L118 160 M114 160 L122 160" stroke="#2f2a3a" stroke-width="2"/><circle cx="118" cy="157" r="3.5" fill="#ffe7a1"/>` +
        tree(52, 196, 15, '#4f8f3e') +
        tree(508, 198, 16, '#4f8f3e') +
        people(130, 194, 4, 0.9) +
        people(400, 194, 3, 0.9),
    }),
  },
  'united-kingdom': {
    name: 'Big Ben',
    place: 'London',
    svg: scene({
      sky: ['#8fb2d6', '#c8dcec', '#eef3f7'],
      body:
        cloud(96, 44, 1.3, 0.95, '#d5dfea') +
        cloud(300, 30, 0.8, 0.9, '#d5dfea') +
        cloud(492, 52, 1.1, 0.95, '#d5dfea') +
        birds(200, 40, 4, 0.8, '#4a5568') +
        skyline(0, 560, 170, 34, '#b9c9d8', 21) +
        hazeBand(120, 176) +
        // Palace of Westminster: a long gothic front with pinnacles.
        volume(
          'palace',
          `<rect x="40" y="126" width="290" height="56" fill="#cfae74"/><rect x="62" y="96" width="36" height="86" fill="#c7a56a"/><path d="M62 96 L80 74 L98 96 Z" fill="#5b6478"/>`,
          [40, 74, 290, 108],
        ) +
        rep(29, (i) => `<path d="M${42 + i * 10} 126 L${45 + i * 10} 118 L${48 + i * 10} 126 Z" fill="#b8975a"/>`) +
        windows(48, 134, 27, 3, 4, 10, 6, 6, '#6e5a3c', true) +
        // Elizabeth Tower: shaft, clock stage, belfry and spire.
        volume(
          'bigben',
          `<rect x="346" y="78" width="40" height="110" fill="#d9b779"/><rect x="340" y="62" width="52" height="44" fill="#e2c288"/><rect x="344" y="42" width="44" height="20" fill="#cfae74"/><path d="M340 42 L366 4 L392 42 Z" fill="#4a5466"/>`,
          [340, 0, 52, 190],
        ) +
        `<circle cx="366" cy="84" r="16" fill="#fbf4df" stroke="#7a5f34" stroke-width="2.5"/><circle cx="366" cy="84" r="12" fill="none" stroke="#c9b48a" stroke-width="1"/>` +
        rep(12, (i) => {
          const a = (i * Math.PI) / 6;
          return `<rect x="${(366 + Math.sin(a) * 12.5 - 0.7).toFixed(1)}" y="${(84 - Math.cos(a) * 12.5 - 1.5).toFixed(1)}" width="1.4" height="3" fill="#3a3328" transform="rotate(${i * 30} ${(366 + Math.sin(a) * 12.5).toFixed(1)} ${(84 - Math.cos(a) * 12.5).toFixed(1)})"/>`;
        }) +
        `<path d="M366 84 L366 74 M366 84 L373 87" stroke="#2b2620" stroke-width="2" stroke-linecap="round"/>` +
        windows(348, 46, 5, 1, 4, 12, 4.5, 0, '#5c4a2c', true) +
        windows(352, 110, 3, 5, 6, 10, 7, 4, '#8f7246', true) +
        `<rect x="364.5" y="-2" width="3" height="10" fill="#d4a13a"/>` +
        water(182, '#7d9fbe', '#4c6f8f', '#e9f1f8') +
        `<rect x="0" y="180" width="560" height="4" fill="#9c8660"/>` +
        // A red double-decker on the bridge.
        `<g transform="translate(430 152)"><rect x="0" y="0" width="92" height="30" rx="6" fill="#d7262d"/><rect x="0" y="0" width="92" height="30" rx="6" fill="url(#shadeD)"/>` +
        `<rect x="5" y="4" width="82" height="8" rx="2" fill="#f3e6c6"/><rect x="5" y="16" width="70" height="7" rx="2" fill="#f3e6c6"/><rect x="78" y="15" width="10" height="13" fill="#3a2f2f"/>` +
        `<rect x="0" y="13" width="92" height="2" fill="#a8171d"/><circle cx="18" cy="31" r="6" fill="#2b2b2b"/><circle cx="74" cy="31" r="6" fill="#2b2b2b"/><circle cx="18" cy="31" r="2.5" fill="#888"/><circle cx="74" cy="31" r="2.5" fill="#888"/></g>`,
    }),
  },
  germany: {
    name: 'Brandenburg Gate',
    place: 'Berlin',
    svg: scene({
      sky: ['#9ec8f2', '#cfe4f7', '#f2f7fc'],
      body:
        cloud(90, 44, 1.1) +
        cloud(240, 26, 0.7) +
        cloud(500, 56, 0.9) +
        // The TV tower in the distance.
        `<rect x="466" y="56" width="5" height="120" fill="#c2cbd8"/><circle cx="468.5" cy="92" r="11" fill="#c2cbd8"/><circle cx="468.5" cy="92" r="11" fill="url(#shadeR)"/><rect x="467.5" y="28" width="2" height="30" fill="#d26a6a"/>` +
        skyline(0, 560, 178, 40, '#d0dceb', 4) +
        hazeBand(130, 182) +
        band(178, '#d6cfbd') +
        shadow(280, 186, 150, 8) +
        volume(
          'gate',
          `<rect x="146" y="116" width="36" height="66" fill="#d7c194"/><rect x="378" y="116" width="36" height="66" fill="#d7c194"/>` +
            `<rect x="176" y="86" width="208" height="16" fill="#d7c194"/><rect x="172" y="80" width="216" height="7" fill="#c9b283"/>` +
            `<path d="M222 80 L228 62 L332 62 L338 80 Z" fill="#dcc79f"/>`,
          [146, 40, 268, 142],
        ) +
        rep(6, (i) => {
          const x = [188, 220, 252, 294, 326, 358][i];
          return `<rect x="${x}" y="102" width="14" height="78" fill="#e4d0a8"/><rect x="${x + 9}" y="102" width="5" height="78" fill="#c4ad82"/><path d="M${x + 3} 104 L${x + 3} 178 M${x + 6.5} 104 L${x + 6.5} 178" stroke="#cbb48a" stroke-width=".8"/><rect x="${x - 2}" y="102" width="18" height="4" fill="#c9b283"/><rect x="${x - 2}" y="176" width="18" height="5" fill="#c9b283"/>`;
        }) +
        rep(9, (i) => `<rect x="${182 + i * 22}" y="90" width="8" height="6" fill="#b49a6c"/>`) +
        // Quadriga: four horses and the chariot in green bronze.
        `<g fill="#3f7462">${rep(4, (i) => `<path d="M${258 + i * 10} 62 L${259 + i * 10} 52 L${263 + i * 10} 46 L${268 + i * 10} 48 L${266 + i * 10} 54 L${267 + i * 10} 62 Z"/>`)}<path d="M276 62 L278 44 L284 44 L286 62 Z"/><rect x="279" y="28" width="2.5" height="18"/><path d="M276 30 L286 30 L281 24 Z"/></g>` +
        tree(64, 192, 18, '#4f8f45') +
        tree(108, 196, 14, '#5c9c4e') +
        tree(452, 196, 15, '#4f8f45') +
        tree(510, 194, 18, '#5c9c4e') +
        people(200, 198, 5, 1, 14) +
        people(330, 200, 4, 1, 12),
    }),
  },
  netherlands: {
    name: 'Windmills & tulips',
    place: 'Kinderdijk',
    svg: scene({
      sky: ['#79bff0', '#b9e0fa', '#eaf6fd'],
      body:
        cloud(140, 46, 1.25) +
        cloud(420, 30, 0.85) +
        birds(260, 36, 3) +
        // Distant mills along the polder.
        rep(3, (i) => {
          const x = 70 + i * 70;
          return `<g opacity=".55" transform="translate(${x} 132) scale(.45)"><path d="M-10 40 L-7 -20 L7 -20 L10 40 Z" fill="#6c5a4c"/><g transform="rotate(${20 + i * 25})"><rect x="-2" y="-46" width="4" height="92" fill="#e8e0d2"/><rect x="-46" y="-2" width="92" height="4" fill="#e8e0d2"/></g></g>`;
        }) +
        ridge([[140, 140], [320, 138], [560, 142]], '#8cc36a') +
        // Canal down the middle with a reflected mill.
        `<path d="M300 146 L330 146 L470 220 L380 220 Z" fill="#6aa9d1"/>` +
        // Tulip rows converging on the horizon.
        rep(9, (i) => {
          const colors = ['#e8333e', '#ffcd2e', '#ff6fa8', '#ff8a2a', '#c63ad8'];
          const x0 = -40 + i * 38;
          const x1 = x0 + 22;
          const vx = 200;
          return `<path d="M${vx + (x0 - vx) * 0.25} 146 L${vx + (x1 - vx) * 0.25} 146 L${x1} 220 L${x0} 220 Z" fill="${colors[i % 5]}"/><path d="M${vx + (x0 - vx) * 0.25} 146 L${vx + (x1 - vx) * 0.25} 146 L${x1} 220 L${x0} 220 Z" fill="url(#shadeD)"/>`;
        }) +
        rep(9, (i) => {
          const x0 = -40 + i * 38 + 22;
          return `<path d="M${200 + (x0 - 200) * 0.25} 146 L${200 + (x0 + 16 - 200) * 0.25} 146 L${x0 + 16} 220 L${x0} 220 Z" fill="#5f9e45"/>`;
        }) +
        rep(14, (i) => `<g transform="translate(${8 + i * 22} ${208 + (i % 2) * 6})"><path d="M0 0 L0 -10" stroke="#3f7d32" stroke-width="2"/><path d="M-4 -10 Q-4 -18 0 -18 Q4 -18 4 -10 Q0 -7 -4 -10 Z" fill="${['#e8333e', '#ffcd2e', '#ff6fa8', '#ff8a2a', '#c63ad8'][i % 5]}"/></g>`) +
        // The big mill: brick body, thatched cap, gallery and sails.
        shadow(420, 150, 50, 5) +
        volume('mill', `<path d="M398 150 L404 76 L436 76 L442 150 Z" fill="#6b4a37"/><path d="M400 78 Q420 50 440 78 Z" fill="#4a3428"/>`, [396, 50, 48, 102]) +
        `<rect x="388" y="118" width="64" height="5" fill="#3e2c22"/><path d="M390 118 L390 112 M400 118 L400 112 M410 118 L410 112 M430 118 L430 112 M440 118 L440 112 M450 118 L450 112" stroke="#3e2c22" stroke-width="1.5"/>` +
        `<rect x="414" y="132" width="12" height="18" rx="6" fill="#2e211a"/><rect x="408" y="90" width="7" height="9" fill="#f3e9d2"/><rect x="425" y="96" width="7" height="9" fill="#f3e9d2"/>` +
        `<g transform="translate(420 72) rotate(18)">${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a})"><rect x="-1.8" y="-74" width="3.6" height="70" fill="#4a3428"/><rect x="1.8" y="-72" width="13" height="56" fill="#f6efe3"/>${rep(6, (k) => `<path d="M1.8 ${-66 + k * 9} L14.8 ${-66 + k * 9}" stroke="#b9ad99" stroke-width="1"/>`)}<path d="M8 -72 L8 -16" stroke="#b9ad99" stroke-width="1"/></g>`).join('')}<circle r="6" fill="#2e211a"/></g>`,
    }),
  },
  switzerland: {
    name: 'Matterhorn',
    place: 'Zermatt',
    svg: scene({
      sky: ['#5fa8e8', '#a9d3f5', '#e8f4fd'],
      body:
        cloud(110, 40, 0.9) +
        wisp(420, 50, 80) +
        wisp(440, 58, 50, 0.4) +
        ridge([[0, 136], [90, 112], [170, 132], [240, 108], [320, 134], [400, 102], [480, 126], [560, 110]], '#b4c3da') +
        // The peak: rock with a shaded east face and snowfields.
        volume(
          'horn',
          `<path d="M150 196 L232 128 L270 70 L292 22 Q298 14 304 22 L320 58 L346 96 L436 196 Z" fill="#7b88a4"/>`,
          [150, 14, 286, 182],
        ) +
        `<path d="M298 18 L304 22 L320 58 L346 96 L436 196 L340 196 L314 110 Z" fill="#5d6a8a" opacity=".6"/>` +
        `<path d="M262 86 L292 22 Q298 14 304 22 L320 58 L336 80 L322 86 L312 74 L304 92 L294 80 L284 96 L274 88 Z" fill="#fbfcff"/>` +
        `<path d="M226 136 L244 116 L254 124 L240 140 Z M350 104 L372 130 L362 132 L346 112 Z M300 120 L310 108 L316 130 L306 136 Z" fill="#f2f5fb"/>` +
        `<path d="M292 30 L286 60 M300 40 L306 74 M282 70 L272 100" stroke="#4e5a78" stroke-width="1.5" opacity=".6"/>` +
        hazeBand(150, 196) +
        ridge([[80, 182], [240, 170], [400, 184], [560, 172]], '#74b54e') +
        // Chalet with flower boxes.
        shadow(124, 196, 44, 4) +
        volume('chalet', `<rect x="92" y="156" width="64" height="38" fill="#9d5f2b"/><path d="M82 160 L124 128 L166 160 Z" fill="#5e3419"/>`, [82, 128, 84, 66]) +
        `<rect x="100" y="166" width="13" height="11" fill="#fff3d6"/><rect x="135" y="166" width="13" height="11" fill="#fff3d6"/><rect x="99" y="177" width="15" height="4" fill="#e8463b"/><rect x="134" y="177" width="15" height="4" fill="#e8463b"/><rect x="118" y="152" width="12" height="8" fill="#fff3d6"/>` +
        rep(6, (i) => `<rect x="${92 + i * 11}" y="186" width="9" height="2" fill="#7b4a22"/>`) +
        // Flag and pines.
        `<rect x="200" y="128" width="2.5" height="66" fill="#777"/><rect x="202.5" y="128" width="30" height="30" fill="#e3242b"/><rect x="214.5" y="134" width="6" height="18" fill="#fff"/><rect x="208.5" y="140" width="18" height="6" fill="#fff"/>` +
        [[452, 200, 54], [478, 204, 64], [508, 198, 50], [536, 204, 60]].map(([x, y, h]) => pine(x, y, h)).join('') +
        rep(8, (i) => tuft(30 + i * 70, 214, 1, '#5a9e3c')),
    }),
  },
  italy: {
    name: 'Leaning Tower',
    place: 'Pisa',
    svg: scene({
      sky: ['#f7b98a', '#ffd9ad', '#fff1dc'],
      body:
        sun(112, 66, 26) +
        cloud(470, 40, 0.9, 0.9, '#ffe0c6') +
        birds(410, 70, 3) +
        ridge([[0, 150], [200, 142], [400, 150], [560, 144]], '#e9c9a6') +
        hazeBand(120, 160) +
        // Cathedral with striped marble.
        volume(
          'duomo',
          `<rect x="28" y="132" width="200" height="56" fill="#f2ead9"/><path d="M28 132 L128 108 L228 132 Z" fill="#e4d7bd"/><path d="M100 112 Q128 76 156 112 Z" fill="#e9ddc6"/>`,
          [28, 76, 200, 112],
        ) +
        rep(6, (i) => `<rect x="28" y="${140 + i * 8}" width="200" height="2" fill="#cdbfa3"/>`) +
        windows(40, 146, 9, 1, 12, 26, 9.6, 0, '#c4b393', true) +
        `<rect x="116" y="160" width="24" height="28" rx="12" fill="#9c8a6a"/>` +
        band(188, '#7fbf57') +
        // The tower: six arcaded galleries, belfry, leaning 5 degrees.
        shadow(334, 190, 44, 5) +
        `<g transform="rotate(5 320 188)">` +
        volume('pisa', `<rect x="294" y="44" width="52" height="144" fill="#f6f0e3"/><rect x="300" y="26" width="40" height="18" fill="#efe6d4"/>`, [294, 26, 52, 162]) +
        rep(7, (k) => `<rect x="292" y="${60 + k * 18}" width="56" height="3" fill="#d8ccb2"/>`) +
        rep(6, (k) => windows(298, 66 + k * 18, 5, 1, 6, 11, 4.2, 0, '#b3a385', true)) +
        windows(304, 30, 4, 1, 5, 10, 4, 0, '#a3937a', true) +
        `<path d="M298 26 L320 18 L342 26 Z" fill="#cfc0a3"/><rect x="292" y="182" width="56" height="6" fill="#d8ccb2"/>` +
        `</g>` +
        cypress(440, 192, 92) +
        cypress(468, 194, 70, '#386b44') +
        cypress(498, 192, 84) +
        cypress(250, 194, 58, '#386b44') +
        people(370, 204, 4, 1.1, 12) +
        `<path d="M0 204 L560 204" stroke="#6aa94a" stroke-width="2"/>`,
    }),
  },
  spain: {
    name: 'Sagrada Família',
    place: 'Barcelona',
    svg: scene({
      sky: ['#ff9f6e', '#ffc48c', '#ffe9cf'],
      body:
        sun(462, 70, 28) +
        cloud(120, 40, 0.8, 0.9, '#ffd5b8') +
        // Construction crane beside the basilica.
        `<g stroke="#e8a317" fill="none"><path d="M426 186 L426 36 M434 186 L434 36" stroke-width="2"/>${rep(15, (i) => `<path d="M426 ${186 - i * 10} L434 ${176 - i * 10}" stroke-width="1.2"/>`)}<path d="M412 40 L528 40 M412 46 L528 46" stroke-width="2"/>${rep(11, (i) => `<path d="M${416 + i * 10} 46 L${426 + i * 10} 40" stroke-width="1.2"/>`)}<path d="M430 22 L412 40 M430 22 L528 40" stroke-width="1.2"/><path d="M500 46 L500 78" stroke="#555" stroke-width="1"/></g><rect x="412" y="38" width="12" height="12" fill="#8a8a8a"/><rect x="424" y="48" width="12" height="9" fill="#e8a317"/>` +
        skyline(0, 560, 184, 26, '#f0c8a0', 12) +
        hazeBand(140, 188) +
        // Nave and portal.
        volume('nave', `<rect x="188" y="120" width="184" height="68" fill="#c99a6b"/><path d="M256 188 L256 146 Q280 120 304 146 L304 188 Z" fill="#7d5a39"/>`, [188, 120, 184, 68]) +
        `<path d="M262 186 L262 150 Q280 130 298 150 L298 186" stroke="#e6c08f" stroke-width="2" fill="none"/>` +
        windows(200, 132, 4, 1, 8, 22, 6, 0, '#8a6644', true) +
        windows(318, 132, 4, 1, 8, 22, 6, 0, '#8a6644', true) +
        // Spires: tapering, ribbed, crowned with coloured finials.
        [
          [206, 66, 10, '#f2b705'],
          [232, 46, 11, '#e8463b'],
          [328, 46, 11, '#2fae66'],
          [354, 66, 10, '#f2b705'],
          [258, 26, 12, '#e8463b'],
          [302, 26, 12, '#2f7de1'],
          [280, 6, 14, '#f2b705'],
        ]
          .map(([x, top, w, cap]) => {
            const xs = x as number;
            const t = top as number;
            const ww = w as number;
            return (
              `<path d="M${xs - ww} 124 L${xs - ww * 0.32} ${t + 12} L${xs + ww * 0.32} ${t + 12} L${xs + ww} 124 Z" fill="#cfa373"/>` +
              `<path d="M${xs} ${t + 12} L${xs + ww * 0.32} ${t + 12} L${xs + ww} 124 L${xs} 124 Z" fill="#a97c52"/>` +
              rep(Math.floor((124 - t - 18) / 9), (i) => `<rect x="${xs - ww * 0.18}" y="${t + 20 + i * 9}" width="${ww * 0.36}" height="3" rx="1.5" fill="#7d5a39" opacity=".7"/>`) +
              `<circle cx="${xs}" cy="${t + 7}" r="${ww * 0.5}" fill="${cap}"/><circle cx="${xs - ww * 0.15}" cy="${t + 5}" r="${ww * 0.18}" fill="#fff" opacity=".5"/>`
            );
          })
          .join('') +
        band(188, '#e3c393') +
        palm(96, 204, 1.05, '#3f8f4a') +
        palm(138, 208, 0.8, '#47a057', -1) +
        palm(500, 206, 0.9, '#3f8f4a', -1) +
        people(210, 204, 6, 1, 13),
    }),
  },
  turkey: {
    name: 'Hagia Sophia',
    place: 'Istanbul',
    svg: scene({
      sky: ['#f59a84', '#ffc4a8', '#ffe6d6'],
      body:
        sun(130, 120, 22, '#fff0d8') +
        // Hot-air balloons drifting in from Cappadocia.
        balloon(70, 58, 1.1, '#e8333e', '#ffcd2e') +
        balloon(150, 34, 0.7, '#2f7de1', '#fff') +
        balloon(462, 46, 1, '#ff8a2a', '#8b5cd6') +
        balloon(522, 92, 0.6, '#2fae66', '#ffcd2e') +
        skyline(0, 560, 176, 24, '#e9b7a0', 31) +
        hazeBand(130, 180) +
        // Main hall, buttresses, the great dome and semi-domes.
        volume(
          'sophia',
          `<rect x="192" y="124" width="176" height="58" fill="#d9907f"/><rect x="214" y="108" width="132" height="20" fill="#cf8676"/>` +
            `<path d="M206 126 Q230 98 254 126 Z" fill="#96a2ba"/><path d="M306 126 Q330 98 354 126 Z" fill="#96a2ba"/><path d="M232 110 Q280 46 328 110 Z" fill="#9faac0"/>`,
          [192, 46, 176, 136],
        ) +
        rep(14, (i) => `<rect x="${238 + i * 6}" y="${102 - Math.sin(((i + 0.5) / 14) * Math.PI) * 10}" width="2.5" height="5" fill="#f6e2b5"/>`) +
        windows(200, 140, 11, 2, 8, 12, 7.8, 6, '#7d4a40', true) +
        `<rect x="278.8" y="64" width="2.4" height="15" fill="#e9c46a"/><path d="M276 66 Q280 60 284 66" stroke="#e9c46a" stroke-width="2" fill="none"/>` +
        // Four minarets with balconies and pencil caps.
        [170, 202, 358, 390]
          .map((x) => `<rect x="${x - 3.5}" y="54" width="7" height="128" fill="#f0e6dc"/><rect x="${x + 0.5}" y="54" width="3" height="128" fill="#d9cbbb"/><rect x="${x - 6}" y="86" width="12" height="3" fill="#cdbca8"/><rect x="${x - 6}" y="120" width="12" height="3" fill="#cdbca8"/><path d="M${x - 4.5} 54 L${x} 26 L${x + 4.5} 54 Z" fill="#8f9bb3"/><rect x="${x - 0.5}" y="20" width="1" height="7" fill="#e9c46a"/>`)
          .join('') +
        `<rect x="182" y="180" width="196" height="6" fill="#b06a5e"/>` +
        water(186, '#5b8fc2', '#3b6a9a', '#ffe0cf') +
        `<g transform="translate(64 200)"><path d="M-30 0 L30 0 L22 8 L-22 8 Z" fill="#f4f1ea"/><rect x="-16" y="-8" width="28" height="8" fill="#f4f1ea"/><rect x="-12" y="-6" width="20" height="3" fill="#5b8fc2"/><rect x="4" y="-16" width="4" height="8" fill="#d7262d"/></g>` +
        birds(420, 140, 4, 0.8, '#5a3a40'),
    }),
  },
};

function balloon(x: number, y: number, s: number, a: string, b: string): string {
  return (
    `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -26 C16 -26 20 -10 12 4 L4 14 L-4 14 L-12 4 C-20 -10 -16 -26 0 -26 Z" fill="${a}"/>` +
    `<path d="M0 -26 C6 -26 7 -10 4 4 L2 14 L-2 14 L-4 4 C-7 -10 -6 -26 0 -26 Z" fill="${b}"/><path d="M0 -26 C16 -26 20 -10 12 4 L4 14 L0 14 L0 -26 Z" fill="#000" opacity=".12"/>` +
    `<path d="M-4 14 L-3 18 M4 14 L3 18" stroke="#5b3a1c" stroke-width=".8"/><rect x="-4" y="18" width="8" height="6" rx="1" fill="#7a4a2a"/></g>`
  );
}
