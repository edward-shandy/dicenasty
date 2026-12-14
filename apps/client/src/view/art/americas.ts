import type { Landmark } from '../landmarks';
import { band, birds, cloud, hazeBand, palm, people, reflect, rep, ridge, sailboat, scene, shadow, skyline, sun, tuft, volume, water, wisp } from './kit';

/** A clump of jungle canopy: overlapping crowns in two greens. */
const canopy = (x0: number, x1: number, y: number, r: number, dark: string, light: string) =>
  rep(Math.ceil((x1 - x0) / (r * 1.1)), (i) => `<circle cx="${x0 + i * r * 1.1}" cy="${y - ((i * 7) % 3) * 4}" r="${r + ((i * 5) % 3) * 3}" fill="${i % 2 ? dark : light}"/>`);

/** El Castillo seen a little from the right: nine terraces, a front staircase with serpent balustrades, the temple on top. */
function castillo(): string {
  const base = 188;
  const terraces = rep(9, (k) => {
    const wF = 300 - k * 24;
    const y = base - (k + 1) * 11;
    const x = 280 - wF / 2;
    const side = 30 - k * 2.6;
    return (
      `<path d="M${x + wF} ${y} L${x + wF + side} ${y - 6} L${x + wF + side} ${y + 5} L${x + wF} ${y + 11} Z" fill="#a48b5f"/>` +
      `<rect x="${x}" y="${y}" width="${wF}" height="11" fill="#dcc596"/><rect x="${x}" y="${y}" width="${wF}" height="3" fill="#ead7ad"/><rect x="${x}" y="${y + 9}" width="${wF}" height="2" fill="#b7a073"/>` +
      rep(Math.floor(wF / 16), (i) => `<rect x="${x + 4 + i * 16}" y="${y + 4}" width="9" height="4" fill="#c9b283" opacity=".7"/>`)
    );
  });
  const stairs =
    `<path d="M262 188 L268 89 L292 89 L298 188 Z" fill="#ccb486"/>` +
    rep(33, (i) => `<rect x="${263 + i * 0.18}" y="${92 + i * 3}" width="${34 - i * 0.36}" height="1.2" fill="#9c8660"/>`) +
    `<path d="M258 188 L265 89 L269 89 L263 188 Z M302 188 L295 89 L291 89 L297 188 Z" fill="#b39c70"/>` +
    // Feathered-serpent heads at the foot of each balustrade.
    `<path d="M250 188 L250 180 Q256 176 263 180 L263 188 Z M297 188 L297 180 Q304 176 310 180 L310 188 Z" fill="#8f7b55"/><circle cx="254" cy="183" r="1.4" fill="#2b2418"/><circle cx="306" cy="183" r="1.4" fill="#2b2418"/>`;
  const temple =
    volume('temple', `<rect x="250" y="64" width="60" height="26" fill="#d6be8f"/><rect x="244" y="58" width="72" height="8" fill="#bea679"/><rect x="252" y="52" width="56" height="7" fill="#cdb585"/>`, [244, 52, 72, 38]) +
    `<rect x="258" y="72" width="10" height="18" fill="#4e3d2b"/><rect x="275" y="72" width="10" height="18" fill="#4e3d2b"/><rect x="292" y="72" width="10" height="18" fill="#4e3d2b"/>` +
    rep(7, (i) => `<rect x="${248 + i * 10}" y="60" width="5" height="3" fill="#a68f63"/>`);
  return shadow(300, 190, 180, 7) + terraces + stairs + temple;
}

export const AMERICAS: Record<string, Landmark> = {
  'united-states': {
    name: 'Golden Gate Bridge',
    place: 'San Francisco',
    svg: scene({
      sky: ['#f9a46d', '#ffc98f', '#fff0d8'],
      body:
        sun(470, 98, 24) +
        // Fog rolling in under the deck.
        cloud(90, 56, 1.1, 0.9, '#ffd9bc') +
        wisp(300, 40, 120, 0.5) +
        birds(260, 70, 3, 0.9, '#7a4a3a') +
        ridge([[0, 128], [80, 112], [150, 134], [160, 160]], '#8a9a6e') +
        `<path d="M390 160 Q420 120 480 108 Q530 104 560 118 L560 160 Z" fill="#7d8f62"/>` +
        skyline(470, 560, 160, 30, '#a6b38c', 3) +
        hazeBand(110, 160) +
        water(152, '#4f8fbe', '#2e6593', '#ffe2bd') +
        // Main cables, suspender ropes, deck and the two art-deco towers.
        `<path d="M-6 70 Q88 64 176 40 Q288 148 404 40 Q492 64 566 70" stroke="#c43e2a" stroke-width="3.2" fill="none"/>` +
        `<path d="${rep(38, (i) => {
          const x = 8 + i * 14.6;
          const t = x < 176 ? x / 176 : x < 404 ? (x - 176) / 228 : (x - 404) / 156;
          const y = x < 176 ? 70 - 30 * t * t : x < 404 ? 40 + 4 * 54 * t * (1 - t) : 40 + 30 * t * t;
          return `M${x.toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} 138 `;
        })}" stroke="#c43e2a" stroke-width="1"/>` +
        `<rect x="0" y="136" width="560" height="8" fill="#b93d29"/><rect x="0" y="142" width="560" height="3" fill="#7f2a1c"/>` +
        rep(28, (i) => `<rect x="${i * 20}" y="137" width="2" height="6" fill="#d9563e"/>`) +
        [176, 404]
          .map((x) =>
            volume(`gg${x}`, `<rect x="${x - 8}" y="32" width="16" height="140" fill="#c8452f"/>`, [x - 8, 32, 16, 140]) +
            `<rect x="${x - 9}" y="56" width="18" height="5" fill="#9e3322"/><rect x="${x - 9}" y="92" width="18" height="5" fill="#9e3322"/><rect x="${x - 9}" y="120" width="18" height="4" fill="#9e3322"/>` +
            `<rect x="${x - 4}" y="62" width="8" height="28" fill="#a8371f"/><rect x="${x - 4}" y="98" width="8" height="20" fill="#a8371f"/>`,
          )
          .join('') +
        reflect(`<rect x="168" y="32" width="16" height="140" fill="#c8452f"/><rect x="396" y="32" width="16" height="140" fill="#c8452f"/>`, 152, 0.2) +
        `<g fill="#fff" opacity=".55"><ellipse cx="80" cy="160" rx="80" ry="7"/><ellipse cx="300" cy="166" rx="100" ry="6"/><ellipse cx="500" cy="158" rx="70" ry="6"/></g>` +
        sailboat(280, 196, 0.9) +
        sailboat(96, 206, 0.6, '#ffe7c6'),
    }),
  },
  mexico: {
    name: 'Chichén Itzá',
    place: 'Yucatán',
    svg: scene({
      sky: ['#5cbcf0', '#a6dcf6', '#fff1d4'],
      body:
        sun(452, 56, 22) +
        cloud(110, 42, 1) +
        cloud(370, 30, 0.7) +
        birds(170, 70, 3) +
        canopy(-10, 570, 174, 22, '#3d8a47', '#4f9c54') +
        hazeBand(120, 176) +
        band(176, '#3f8d4a') +
        castillo() +
        band(192, '#d8c294') +
        `<path d="M0 192 Q140 188 280 192 Q420 196 560 190 L560 196 L0 196 Z" fill="#c4ab78"/>` +
        canopy(-20, 120, 214, 18, '#2f7a3d', '#3f8d4a') +
        canopy(460, 590, 214, 18, '#2f7a3d', '#3f8d4a') +
        // A ceiba tree framing the left side.
        `<path d="M70 200 Q66 160 62 128 M62 150 Q44 140 30 142 M64 140 Q84 128 100 130" stroke="#7a5a3c" stroke-width="5" fill="none" stroke-linecap="round"/>` +
        `<ellipse cx="64" cy="118" rx="54" ry="18" fill="#3f8d4a"/><ellipse cx="54" cy="110" rx="30" ry="10" fill="#5aa85c"/>` +
        people(196, 206, 4, 1, 12) +
        people(336, 208, 5, 1, 12),
    }),
  },
  brazil: {
    name: 'Christ the Redeemer',
    place: 'Rio de Janeiro',
    svg: scene({
      sky: ['#ff9670', '#ffc196', '#ffe6cc'],
      body:
        sun(360, 140, 34, '#ffd27a') +
        cloud(470, 40, 1, 0.9, '#ffd2bd') +
        birds(220, 50, 3, 0.9, '#6a3a3a') +
        // Sugarloaf and its cable car on the right.
        `<path d="M372 176 Q386 108 428 100 Q462 104 476 176 Z" fill="#4c6f5c"/><path d="M466 176 Q482 140 514 138 Q540 148 550 176 Z" fill="#5d7f6a"/><path d="M428 100 L514 140" stroke="#3b3b3b" stroke-width="1"/><rect x="466" y="114" width="7" height="5" fill="#e05252"/>` +
        hazeBand(120, 178) +
        water(166, '#2f7fb8', '#1f5f92', '#ffe0a8') +
        // Corcovado with the statue: robe, outstretched arms, plinth.
        volume('corc', `<path d="M10 210 L104 132 L140 70 Q150 58 160 70 L198 132 L300 210 Z" fill="#3e6b4f"/>`, [10, 58, 290, 152]) +
        `<path d="M104 132 L118 120 L126 128 L140 70 L132 122 L118 140 Z" fill="#5d8a6a" opacity=".5"/><path d="M160 70 L176 112 L198 132 L186 128 Z" fill="#2c513b" opacity=".5"/>` +
        rep(16, (i) => `<circle cx="${18 + i * 18}" cy="${208 - Math.sin((i / 15) * Math.PI) * 16}" r="${8 + (i % 3) * 2}" fill="${i % 2 ? '#2f5d43' : '#4a7c5c'}"/>`) +
        `<rect x="144" y="56" width="12" height="10" fill="#d8d2c6"/>` +
        `<path d="M146 56 L146 34 L128 36 L128 32 L146 30 L146 26 Q150 20 154 26 L154 30 L172 32 L172 36 L154 34 L154 56 Z" fill="#f4f1ea"/><path d="M150 26 Q154 20 154 26 L154 30 L172 32 L172 36 L154 34 L154 56 L150 56 Z" fill="#d9d4ca"/>` +
        `<circle cx="150" cy="22" r="3" fill="#f4f1ea"/>` +
        // Copacabana beach with the wave-pattern promenade.
        `<path d="M0 206 Q140 196 280 202 Q420 208 560 198 L560 220 L0 220 Z" fill="#f3d9a4"/>` +
        `<path d="M300 220 ${rep(14, (i) => `Q${310 + i * 18} 212 ${320 + i * 18} 216`)}" stroke="#3a3a3a" stroke-width="1.5" fill="none" opacity=".5"/>` +
        palm(500, 214, 0.85, '#2f7d46', -1) +
        palm(540, 218, 0.7, '#3a8a50') +
        people(330, 206, 4, 0.9, 16),
    }),
  },
  argentina: {
    name: 'Iguazú Falls',
    place: 'Misiones',
    svg: scene({
      sky: ['#7fcaf4', '#bde5fb', '#ebf8ff'],
      body:
        cloud(450, 34, 1) +
        cloud(150, 26, 0.7) +
        birds(320, 40, 4) +
        canopy(-10, 570, 96, 18, '#2f7d46', '#3f9256') +
        // Basalt ledges with many falls pouring over them.
        `<path d="M0 98 L560 90 L560 152 L0 160 Z" fill="#8e5638"/><path d="M0 126 L560 118 L560 152 L0 160 Z" fill="#74442b"/>` +
        [36, 92, 150, 226, 300, 380, 452, 508]
          .map((x, i) => {
            const w = i === 3 ? 60 : 26 + (i % 3) * 6;
            return `<path d="M${x} ${98 - i * 1} L${x + w} ${97 - i * 1} Q${x + w + 2} 128 ${x + w - 2} 158 L${x + 2} 160 Q${x - 2} 128 ${x} ${98 - i * 1} Z" fill="#f4fbff"/>${rep(Math.floor(w / 6), (k) => `<path d="M${x + 3 + k * 6} 100 L${x + 2 + k * 6} 156" stroke="#bfe3f5" stroke-width="1.4"/>`)}`;
          })
          .join('') +
        // A rainbow arching through the mist.
        ['#ff6b6b', '#ffb347', '#ffe066', '#7bd389', '#5ab0ff', '#9d7bff']
          .map((c, i) => `<path d="M${130 + i * 5} 200 A${170 - i * 5} ${150 - i * 5} 0 0 1 ${470 - i * 5} 200" fill="none" stroke="${c}" stroke-width="5" opacity=".32"/>`)
          .join('') +
        water(156, '#5fb0a6', '#3d8a84', '#ffffff') +
        `<g fill="#fff" opacity=".7">${rep(10, (i) => `<ellipse cx="${i * 60 + 20}" cy="${158 + (i % 2) * 3}" rx="44" ry="9"/>`)}</g>` +
        // Viewing walkway in the foreground.
        `<rect x="0" y="196" width="320" height="6" fill="#7a5a3c"/>${rep(16, (i) => `<rect x="${i * 20 + 4}" y="186" width="2" height="12" fill="#5c4028"/>`)}<rect x="0" y="186" width="320" height="2" fill="#5c4028"/>` +
        people(60, 196, 5, 1, 14) +
        canopy(330, 600, 220, 26, '#2f7d46', '#3f9256') +
        // Toucan on the railing.
        `<g transform="translate(250 186)"><ellipse cx="0" cy="-6" rx="6" ry="8" fill="#1d1d1d"/><circle cx="1" cy="-12" r="4" fill="#1d1d1d"/><ellipse cx="0" cy="-8" rx="3" ry="3" fill="#ffe066"/><path d="M4 -13 Q16 -14 18 -9 Q12 -8 4 -10 Z" fill="#ff8a2a"/><circle cx="2" cy="-13" r=".9" fill="#fff"/></g>`,
    }),
  },
  'machu-picchu': {
    name: 'Machu Picchu',
    place: 'Peru',
    svg: scene({
      sky: ['#9fd4f2', '#cfe9f8', '#f2fafe'],
      body:
        cloud(110, 40, 1.1) +
        wisp(420, 46, 90) +
        birds(200, 30, 2, 1.2, '#3b3550') +
        ridge([[0, 136], [80, 92], [160, 122], [240, 86], [320, 116], [560, 96]], '#a9c5b6') +
        hazeBand(80, 150) +
        // Huayna Picchu: the steep green peak behind the citadel.
        volume('huayna', `<path d="M300 190 L352 82 Q368 40 388 58 Q404 70 420 108 L476 190 Z" fill="#3f7d4f"/>`, [300, 40, 176, 150]) +
        `<path d="M352 82 L340 110 M372 52 L366 90 M400 80 L412 120" stroke="#2f5e3b" stroke-width="2" opacity=".6"/>` +
        `<g fill="#fff" opacity=".85"><ellipse cx="426" cy="122" rx="56" ry="9"/><ellipse cx="318" cy="142" rx="44" ry="7"/></g>` +
        // Agricultural terraces and stone houses with steep gables.
        rep(7, (i) => `<path d="M${10 + i * 12} ${146 + i * 10} L${304 - i * 6} ${146 + i * 10} L${304 - i * 6} ${156 + i * 10} L${10 + i * 12} ${156 + i * 10} Z" fill="${i % 2 ? '#78bb57' : '#88c863'}"/><rect x="${10 + i * 12}" y="${154 + i * 10}" width="${294 - i * 18}" height="2.4" fill="#8d8476"/>`) +
        [[84, 146], [124, 146], [164, 146], [204, 146], [244, 146], [144, 132], [184, 132], [224, 132]]
          .map(([x, y]) => `<path d="M${x} ${y} L${x} ${y - 13} L${x + 11} ${y - 24} L${x + 22} ${y - 13} L${x + 22} ${y} Z" fill="#aba395"/><path d="M${x + 11} ${y - 24} L${x + 22} ${y - 13} L${x + 22} ${y} L${x + 11} ${y} Z" fill="#8f877a"/><path d="M${x + 7} ${y} L${x + 7} ${y - 8} L${x + 9} ${y - 11} L${x + 13} ${y - 11} L${x + 15} ${y - 8} L${x + 15} ${y} Z" fill="#5f574c"/>${rep(3, (k) => `<rect x="${x + 1}" y="${y - 4 - k * 4}" width="20" height=".8" fill="#7c7466" opacity=".6"/>`)}`)
          .join('') +
        // A llama on the lawn.
        `<g fill="#f5efe4" transform="translate(470 206)"><ellipse cx="0" cy="0" rx="15" ry="7.5"/><path d="M10 -4 L13 -26 L19 -26 L17 -2 Z"/><ellipse cx="18" cy="-27" rx="6" ry="4"/><path d="M15 -30 L14 -36 L17 -31 Z M19 -30 L20 -36 L21 -30 Z"/><rect x="-11" y="4" width="3" height="11"/><rect x="-4" y="4" width="3" height="11"/><rect x="5" y="4" width="3" height="11"/><rect x="11" y="4" width="3" height="11"/></g>` +
        `<rect x="452" y="200" width="18" height="6" fill="#d94b4b" opacity=".85"/>` +
        rep(6, (i) => tuft(340 + i * 36, 218, 1.1, '#5f9e4a')),
    }),
  },
};
