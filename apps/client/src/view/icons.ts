/** Line icons for the round buttons, the menu and its cards. */
const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
export const ICON = {
  bars: svg('<path class="bar bar--top" d="M4 7h16"/><path class="bar bar--mid" d="M4 12h16"/><path class="bar bar--low" d="M4 17h16"/>'),
  speaker: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  muted: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  mic: svg('<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  micOff: svg('<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6M4 4l16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  plus: svg('<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  minus: svg('<path d="M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  music: svg('<path d="M9 18V6l11-2v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" fill="currentColor"/><path d="M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'),
  robot: svg('<path d="M12 3v3M5 8.5h14a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7.5a2 2 0 0 1 2-2zM9 16.5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.6" cy="12.6" r="1.5" fill="currentColor"/><circle cx="15.4" cy="12.6" r="1.5" fill="currentColor"/><circle cx="12" cy="2.6" r="1.4" fill="currentColor"/>'),
  pulse: svg('<path d="M2 13h4l3-8 5 15 3-9 1.5 2H22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  zoom: svg('<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  shrink: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  phone: svg('<rect x="6" y="2.5" width="12" height="19" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v7M8.5 11.5h7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  screen: svg('<rect x="3" y="4.5" width="18" height="12" rx="2.4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 20h7M12 16.5V20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7 13l3-3.6 2.2 2.3 1.7-1.7L17 13z" fill="currentColor"/>'),
  pen: svg('<path d="M4 20l1-4.6L16.2 4.2a1.7 1.7 0 0 1 2.4 0l1.2 1.2a1.7 1.7 0 0 1 0 2.4L8.6 19z" fill="currentColor"/>'),
  friends: svg('<g fill="currentColor"><circle cx="12" cy="8.2" r="3.4"/><path d="M5.6 19c0-3.8 2.8-6 6.4-6s6.4 2.2 6.4 6z"/><circle cx="4.8" cy="9.6" r="2.4"/><path d="M.6 17.4c0-2.9 1.8-4.6 4.2-4.6.8 0 1.5.2 2.1.5-1.7 1.1-2.7 2.6-3 4.1z"/><circle cx="19.2" cy="9.6" r="2.4"/><path d="M23.4 17.4c0-2.9-1.8-4.6-4.2-4.6-.8 0-1.5.2-2.1.5 1.7 1.1 2.7 2.6 3 4.1z"/></g>'),
  next: svg('<path d="M5 5l7 7-7 7M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
  die: svg('<path d="M12 2.300 20.600 7v10L12 21.700 3.400 17V7z" fill="currentColor"/><path d="M3.900 7.200 12 11.800l8.100-4.600M12 11.800v9.400" fill="none" stroke="#5a2f0c" stroke-width="1.300"/><g fill="#5a2f0c"><ellipse cx="12" cy="7" rx="1.700" ry="1"/><circle cx="6.200" cy="12.300" r="1.100"/><circle cx="9.400" cy="16.600" r="1.100"/><circle cx="16.200" cy="14.400" r="1.200"/></g>'),
  crown: svg('<path d="M3 7.5l4.6 4L12 4.500l4.4 7 4.6-4-1.800 10.500H4.800z" fill="currentColor"/><path d="M4.800 20.500h14.400" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  paw: svg('<g fill="currentColor"><ellipse cx="6" cy="11" rx="2" ry="2.700"/><ellipse cx="9.800" cy="6.600" rx="2" ry="2.900"/><ellipse cx="14.200" cy="6.600" rx="2" ry="2.900"/><ellipse cx="18" cy="11" rx="2" ry="2.700"/><path d="M12 11.500c2.700 0 5 3 5 5.300 0 1.700-1.300 2.700-2.800 2.700-.9 0-1.400-.4-2.200-.4s-1.300.4-2.200.4c-1.500 0-2.800-1-2.800-2.700 0-2.300 2.300-5.300 5-5.300z"/></g>'),
  lock: svg('<rect x="5" y="10.500" width="14" height="10" rx="2.400" fill="currentColor"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" fill="none" stroke="currentColor" stroke-width="2.200"/>'),
  chevron: svg('<path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  globe: svg('<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3.5 9h17M3.5 15h17"/></g>'),
  help: svg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.2" fill="currentColor"/>'),
  door: svg('<path d="M14 4H6v16h8M10 12h10m-3-3 3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
};

/** Painted icons for the lobby. */
export const ART = {
  shop: `<svg viewBox="0 0 64 60" aria-hidden="true"><defs>
<linearGradient id="art-wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe9b8"/><stop offset="1" stop-color="#e0a04e"/></linearGradient>
<linearGradient id="art-red" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff7a6a"/><stop offset="1" stop-color="#c22638"/></linearGradient>
<linearGradient id="art-white" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#e6cfd8"/></linearGradient></defs>
<path d="M9 26h46v28a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" fill="url(#art-wall)" stroke="#8a4a18" stroke-width="2"/>
<path d="M14 34h16v13H14z" fill="#4c2a78" stroke="#8a4a18" stroke-width="1.6"/><path d="M16 45l6-9h4l-6 9z" fill="#fff" opacity=".35"/>
<path d="M36 34h13v23H36z" fill="#9a4a22" stroke="#6d3010" stroke-width="1.6"/><circle cx="46" cy="46" r="1.5" fill="#ffe08a"/>
<path d="M12 51h20" stroke="#8a4a18" stroke-width="2.2" stroke-linecap="round"/>
${[0, 1, 2, 3, 4].map((i) => `<path d="M${12 + i * 8} 5h8l${(i - 1.5) * 1.8 + 0.9} 18a5.4 5.4 0 0 1-10.8 0z" transform="translate(${(i - 2) * 1.2} 0)" fill="url(#art-${i % 2 ? 'white' : 'red'})" stroke="#7a1428" stroke-width="1.3"/>`).join('')}
<path d="M10 4h44" stroke="#ffd36e" stroke-width="4" stroke-linecap="round"/></svg>`,
  cards: `<svg viewBox="0 0 64 60" aria-hidden="true"><defs>
<linearGradient id="art-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8fd0ff"/><stop offset=".5" stop-color="#4a6cf0"/><stop offset="1" stop-color="#4a24b0"/></linearGradient>
<linearGradient id="art-pink" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffc0e4"/><stop offset=".5" stop-color="#f060b8"/><stop offset="1" stop-color="#9a3ae0"/></linearGradient></defs>
<g stroke="#fff" stroke-width="2.6"><rect x="10" y="8" width="28" height="42" rx="5" fill="url(#art-blue)" transform="rotate(-14 24 29)"/><rect x="28" y="8" width="28" height="42" rx="5" fill="url(#art-pink)" transform="rotate(10 42 29)"/></g>
<path d="M42 19l2.8 7.200L52 29l-7.2 2.800L42 39l-2.8-7.200L32 29l7.2-2.800z" fill="#fff3c0" transform="rotate(10 42 29)"/></svg>`,
  die: `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#4a2208" stroke-width="2.4" stroke-linejoin="round"><path d="M32 5l24 12-24 13L8 17z" fill="#b8702c"/><path d="M8 17l24 13v29L9 45z" fill="#7a4114"/><path d="M56 17L32 30v29l23-14z" fill="#94531d"/></g>
<g fill="#ffeab8"><ellipse cx="32" cy="17.5" rx="5" ry="2.8"/><ellipse cx="14.5" cy="27" rx="2.4" ry="3.4"/><ellipse cx="25.5" cy="47" rx="2.4" ry="3.4"/><ellipse cx="20" cy="37" rx="2.4" ry="3.4"/><ellipse cx="38.5" cy="35" rx="2.4" ry="3.4"/><ellipse cx="49.5" cy="29" rx="2.4" ry="3.4"/><ellipse cx="38.5" cy="48.5" rx="2.4" ry="3.4"/><ellipse cx="49.5" cy="42" rx="2.4" ry="3.4"/></g></svg>`,
};
