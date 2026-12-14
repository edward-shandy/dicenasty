import type { Landmark } from '../landmarks';
import { birds, cloud, hazeBand, palm, people, reflect, rep, ridge, sailboat, scene, shadow, skyline, sun, tuft, volume, water, wisp } from './kit';

/** One Easter Island moai: long head, heavy brow, deep eye sockets, optional red topknot. */
function moai(x: number, base: number, s: number, hat: boolean): string {
  const body =
    `<path d="M-14 0 L-16 -44 Q-16 -66 -2 -68 L11 -68 Q18 -64 16 -48 L14 0 Z" fill="#544a45"/>` +
    `<path d="M2 -68 L11 -68 Q18 -64 16 -48 L14 0 L4 0 Z" fill="#6c625b"/>` +
    `<path d="M-16 -46 L6 -48 L4 -40 L-16 -39 Z" fill="#3a3330"/>` +
    `<path d="M5 -40 L12 -24 L4 -22 Z" fill="#3a3330"/><path d="M-12 -16 L6 -16" stroke="#3a3330" stroke-width="2.4"/>` +
    `<path d="M-14 -8 Q-4 -4 8 -8" stroke="#463d39" stroke-width="1.4" fill="none"/>`;
  const pukao = hat ? `<rect x="-12" y="-78" width="24" height="11" rx="4" fill="#a3533d"/><rect x="-12" y="-78" width="24" height="4" rx="2" fill="#c06a50"/>` : '';
  return `<g transform="translate(${x} ${base}) scale(${s})">${body}${pukao}</g>`;
}

export const SOUTH: Record<string, Landmark> = {
  'south-africa': {
    name: 'Table Mountain',
    place: 'Cape Town',
    svg: scene({
      sky: ['#ffb07e', '#ffd0a6', '#ffecd6'],
      body:
        sun(472, 112, 22, '#fff2c8') +
        birds(200, 40, 4, 0.9, '#6a4040') +
        // Lion's Head, the flat-topped massif and Devil's Peak, with the tablecloth cloud spilling over.
        `<path d="M10 180 L52 130 Q66 96 82 106 Q96 118 110 150 L130 180 Z" fill="#7a86a3"/>` +
        volume(
          'table',
          `<path d="M90 182 L130 124 L150 84 L170 80 L410 78 L428 86 L458 66 L476 96 L530 182 Z" fill="#6c7a99"/>`,
          [90, 60, 440, 122],
        ) +
        rep(18, (i) => `<path d="M${168 + i * 13} 82 L${162 + i * 13} 130" stroke="#5b6886" stroke-width="1.6" opacity=".6"/>`) +
        `<path d="M162 82 Q178 66 204 74 Q232 60 262 70 Q300 56 338 70 Q372 62 408 80 L404 94 Q380 86 360 96 Q330 84 304 98 Q276 86 250 98 Q222 86 196 98 Q176 90 160 100 Z" fill="#fff" opacity=".95"/>` +
        hazeBand(120, 180) +
        skyline(110, 470, 184, 24, '#efdcc4', 9, '#fff4e3') +
        water(180, '#3f8fc4', '#256a9b', '#ffe0c0') +
        reflect(`<path d="M90 182 L130 124 L150 84 L170 80 L410 78 L428 86 L458 66 L476 96 L530 182 Z" fill="#6c7a99"/>`, 182, 0.16) +
        sailboat(140, 204, 0.9) +
        sailboat(410, 208, 0.75, '#ffe8c8') +
        // A penguin from Boulders Beach on the rocks.
        `<path d="M480 220 Q500 200 540 204 Q560 206 566 220 Z" fill="#8a7f72"/>` +
        `<g transform="translate(520 204)"><ellipse cx="0" cy="0" rx="6" ry="10" fill="#1f2430"/><ellipse cx="1.5" cy="1" rx="3.8" ry="7.5" fill="#f4f4f0"/><circle cx="0" cy="-10" r="4.5" fill="#1f2430"/><path d="M3 -10 L8 -9 L3 -8 Z" fill="#f2b705"/></g>`,
    }),
  },
  australia: {
    name: 'Sydney Opera House',
    place: 'Sydney',
    svg: scene({
      sky: ['#5dbcf2', '#a7dcf8', '#e8f8ff'],
      body:
        cloud(470, 40, 1.1) +
        wisp(80, 34, 90) +
        birds(330, 50, 3) +
        // Harbour Bridge arch behind on the left.
        `<path d="M-14 146 Q108 22 230 146" stroke="#7d8796" stroke-width="7" fill="none"/><path d="M-14 146 Q108 54 230 146" stroke="#7d8796" stroke-width="3" fill="none"/>` +
        `<path d="${rep(16, (i) => {
          const x = -6 + i * 14;
          const t = (x + 14) / 244;
          const yTop = 146 - 2 * 124 * t * (1 - t);
          return yTop < 118 ? `M${x} ${yTop.toFixed(1)} L${x} 120 ` : '';
        })}" stroke="#8d97a6" stroke-width="1"/>` +
        `<rect x="-10" y="120" width="250" height="5" fill="#6b7482"/><rect x="226" y="108" width="18" height="48" fill="#b0a592"/><rect x="226" y="108" width="18" height="48" fill="url(#shadeR)"/>` +
        skyline(0, 220, 150, 30, '#bcd3e2', 8, '#e3eef5') +
        hazeBand(110, 156) +
        water(154, '#2f86c8', '#1d5f96', '#e6f6ff') +
        // Podium and the sail shells, each with a lit and a shaded side and its tiled ribs.
        `<rect x="246" y="150" width="284" height="20" fill="#cdb898"/><rect x="246" y="150" width="284" height="4" fill="#e0cfb2"/>${rep(14, (i) => `<rect x="${252 + i * 20}" y="156" width="10" height="2" fill="#a88f6c"/>`)}` +
        [
          [264, 84, 56],
          [310, 100, 48],
          [350, 70, 60],
          [404, 92, 50],
          [446, 108, 42],
          [478, 120, 36],
        ]
          .map(([x, h, w]) =>
            `<path d="M${x} 150 L${x + w} 150 Q${x + w * 0.86} ${150 - h * 0.62} ${x + w * 0.14} ${150 - h} Q${x + w * 0.3} ${150 - h * 0.45} ${x} 150 Z" fill="#fbfbf8"/>` +
            `<path d="M${x + w * 0.42} 150 L${x + w} 150 Q${x + w * 0.86} ${150 - h * 0.62} ${x + w * 0.14} ${150 - h} Z" fill="#dde3ea"/>` +
            rep(4, (k) => `<path d="M${x + w * (0.25 + k * 0.18)} 150 Q${x + w * (0.3 + k * 0.12)} ${150 - h * (0.55 - k * 0.08)} ${x + w * 0.16} ${150 - h * 0.96}" stroke="#c9d2dc" stroke-width=".9" fill="none"/>`) +
            `<path d="M${x + 2} 150 L${x + w * 0.4} 150 L${x + w * 0.3} ${150 - h * 0.18} Z" fill="#8a6a4a" opacity=".7"/>`,
          )
          .join('') +
        // A green-and-yellow harbour ferry.
        `<g transform="translate(110 192)"><path d="M-40 0 L40 0 L34 9 L-34 9 Z" fill="#2f7d46"/><rect x="-30" y="-12" width="56" height="12" fill="#f2e6b0"/><rect x="-26" y="-9" width="48" height="4" fill="#4a5a6a"/><rect x="-10" y="-20" width="18" height="8" fill="#f2b705"/></g>` +
        sailboat(500, 200, 0.8),
    }),
  },
  pyramids: {
    name: 'Pyramids of Giza',
    place: 'Egypt',
    svg: scene({
      sky: ['#ffb25a', '#ffd38a', '#fff1cf'],
      body:
        sun(450, 74, 30, '#fffae4') +
        birds(140, 46, 3, 1, '#7a4a20') +
        hazeBand(110, 190) +
        // Menkaure, Khafre (with its casing-stone cap) and Khufu, lit from the left.
        `<path d="M312 186 L386 96 L460 186 Z" fill="#e7bd6c"/><path d="M386 96 L460 186 L400 186 Z" fill="#c4914a"/>` +
        `<path d="M146 188 L250 62 L354 188 Z" fill="#ecc378"/><path d="M250 62 L354 188 L272 188 Z" fill="#cc994d"/><path d="M250 62 L238 76 L262 76 Z" fill="#f6e2b5"/>` +
        rep(14, (i) => `<path d="M${250 - (i + 1) * 7.4} ${62 + (i + 1) * 9} L${250 + (i + 1) * 7.4} ${62 + (i + 1) * 9}" stroke="#b9873f" stroke-width=".8" opacity=".55"/>`) +
        rep(8, (i) => `<path d="M${386 - (i + 1) * 8.2} ${96 + (i + 1) * 10} L${386 + (i + 1) * 8.2} ${96 + (i + 1) * 10}" stroke="#b9873f" stroke-width=".8" opacity=".5"/>`) +
        `<path d="M62 190 L118 126 L174 190 Z" fill="#e3b867"/><path d="M118 126 L174 190 L128 190 Z" fill="#c4914a"/>` +
        // The Sphinx resting in front.
        `<g transform="translate(206 196)"><path d="M-30 0 L34 0 L34 -10 Q20 -14 0 -12 L-14 -12 L-16 -26 Q-18 -34 -24 -34 Q-32 -32 -32 -24 L-32 0 Z" fill="#d6a55a"/><path d="M-34 -24 L-34 -14 L-28 -14 L-28 -30 Z" fill="#b8874a"/><path d="M14 -2 L38 -2 L38 0 L14 0 Z" fill="#b8874a"/></g>` +
        ridge([[120, 192], [300, 198], [440, 190], [560, 196]], '#e8c27a') +
        ridge([[100, 208], [260, 202], [420, 212], [560, 204]], '#d9ac5e') +
        rep(4, (i) => `<path d="M${40 + i * 140} ${212 + (i % 2) * 4} q30 -6 60 0" stroke="#c8963f" stroke-width="1.5" fill="none" opacity=".6"/>`) +
        // A camel caravan.
        rep(3, (i) => `<g fill="#6f4c2c" transform="translate(${400 + i * 44} ${202 - i * 2}) scale(${0.9 - i * 0.12})"><ellipse cx="0" cy="0" rx="16" ry="7"/><ellipse cx="-3" cy="-6" rx="7" ry="5"/><path d="M12 -2 L20 -16 L25 -16 L18 0 Z"/><rect x="-12" y="4" width="3" height="12"/><rect x="-4" y="4" width="3" height="12"/><rect x="5" y="4" width="3" height="12"/><rect x="11" y="4" width="3" height="12"/></g>`) +
        palm(46, 212, 1, '#3f8a4a') +
        palm(86, 216, 0.75, '#4a9a55', -1),
    }),
  },
  moai: {
    name: 'Moai Statues',
    place: 'Easter Island',
    svg: scene({
      sky: ['#f7845f', '#ffb98a', '#ffe0b0'],
      body:
        sun(440, 140, 40, '#ffe1a1') +
        wisp(80, 50, 120, 0.45) +
        wisp(120, 60, 70, 0.35) +
        birds(260, 50, 3, 0.9, '#5a2a2a') +
        water(146, '#3a6fa0', '#28507a', '#ffd7a6') +
        `<rect x="380" y="146" width="120" height="3" fill="#ffe1a1" opacity=".6"/><rect x="396" y="152" width="90" height="2" fill="#ffe1a1" opacity=".5"/>` +
        `<path d="M0 174 Q160 148 320 160 Q440 168 560 154 L560 220 L0 220 Z" fill="#5f8f48"/>` +
        `<path d="M0 196 Q200 182 400 192 Q480 196 560 188 L560 220 L0 220 Z" fill="#4d7d3c"/>` +
        // The ahu platform and seven statues facing inland, backlit by the sunset.
        shadow(240, 176, 170, 6, 0.3) +
        `<rect x="72" y="162" width="336" height="14" fill="#6f655c"/><rect x="72" y="162" width="336" height="3" fill="#8a7f74"/>${rep(14, (i) => `<rect x="${74 + i * 24}" y="166" width="20" height="9" fill="#5f564e" opacity=".5"/>`)}` +
        moai(100, 164, 0.9, false) +
        moai(146, 164, 1.05, true) +
        moai(196, 164, 1.1, false) +
        moai(246, 164, 1.18, true) +
        moai(298, 164, 1.08, false) +
        moai(346, 164, 1.0, true) +
        moai(390, 164, 0.92, false) +
        rep(8, (i) => tuft(30 + i * 70, 214, 1.2, '#3b6a2e')) +
        people(470, 200, 2, 1, 12) +
        // A wild horse grazing.
        `<g fill="#5a3a24" transform="translate(500 206)"><ellipse cx="0" cy="0" rx="14" ry="6"/><path d="M10 -3 L22 8 L18 10 L8 2 Z"/><rect x="-10" y="4" width="2.5" height="10"/><rect x="-4" y="4" width="2.5" height="10"/><rect x="5" y="4" width="2.5" height="10"/><rect x="10" y="4" width="2.5" height="10"/><path d="M-13 -2 Q-20 2 -18 10" stroke="#5a3a24" stroke-width="2" fill="none"/></g>`,
    }),
  },
};

