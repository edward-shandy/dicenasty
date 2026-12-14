import { el } from './dom';

// Same approach as Chef Intern: the Fullscreen API where it exists, and on an iPhone (which only lets videos go
// full screen) a card explaining Add to Home Screen, which opens the game as an app with no browser bars.

type FullscreenDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
};
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const doc = document as FullscreenDocument;

export const isFullscreen = (): boolean => Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);

/** Running from the Home Screen, where there are no browser bars to hide. */
export const installed = (): boolean =>
  matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const supported = (): boolean => Boolean(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
const phone = (): boolean => matchMedia('(pointer: coarse)').matches;

/** Whether the menu should offer a Full screen item at all. */
export const fullscreenOffered = (): boolean => !installed() && (supported() || phone());

export function onFullscreenChange(run: () => void): void {
  document.addEventListener('fullscreenchange', run);
  document.addEventListener('webkitfullscreenchange', run);
}

/** Toggles full screen, or explains the Home Screen route where the browser can't do it. */
export async function toggleFullscreen(): Promise<void> {
  if (!supported()) return showHomeScreenTip();
  try {
    if (isFullscreen()) await (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
    else {
      const root = document.documentElement as FullscreenElement;
      await (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.());
    }
  } catch {
    showHomeScreenTip();
  }
}

const SHARE_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4v16M10 10l6-6 6 6" fill="none" stroke="#2f80ed" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 14H8v14h16V14h-3" fill="none" stroke="#2f80ed" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ADD_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="5" width="22" height="22" rx="6" fill="none" stroke="#1d2b4f" stroke-width="2.8"/><path d="M16 11v10M11 16h10" stroke="#1d2b4f" stroke-width="2.8" stroke-linecap="round"/></svg>';

function showHomeScreenTip(): void {
  document.querySelector('.modal--fs')?.remove();
  const step = (icon: HTMLElement, text: string) => el('li', {}, icon, el('b', {}, text));
  const svgIcon = (markup: string) => {
    const span = el('span', { class: 'fs-tip__icon' });
    span.innerHTML = markup;
    return span;
  };
  const close = el('button', { class: 'btn', type: 'button' }, 'GOT IT');
  const modal = el(
    'div',
    { class: 'modal modal--fs' },
    el(
      'div',
      { class: 'postcard fs-tip', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fs-title' },
      el('div', { class: 'ribbon', id: 'fs-title' }, 'Play full screen'),
      el(
        'ol',
        { class: 'fs-tip__steps' },
        step(svgIcon(SHARE_ICON), 'Tap Share'),
        step(svgIcon(ADD_ICON), 'Add to Home Screen'),
        step(el('span', { class: 'fs-tip__icon' }, el('img', { src: '/apple-touch-icon.png', alt: '' })), 'Open it from your Home Screen'),
      ),
      el('p', { class: 'postcard__sub' }, 'It opens like an app: no address bar, no tabs.'),
      el('div', { class: 'postcard__actions' }, close),
    ),
  );
  const shut = () => modal.remove();
  close.addEventListener('click', shut);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) shut();
  });
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') shut();
  });
  document.body.append(modal);
  close.focus();
}

/** iPhone Safari ignores user-scalable=no, so a double tap or a stray pinch would zoom the page and crop the game. */
export function preventPageZoom(): void {
  const block = (event: Event) => event.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, block, { passive: false });
  let lastTouch = 0;
  document.addEventListener(
    'touchend',
    (event) => {
      const now = performance.now();
      const target = event.target as HTMLElement;
      if (now - lastTouch < 320 && !target.closest('button, input, textarea, a, label, select')) event.preventDefault();
      lastTouch = now;
    },
    { passive: false },
  );
}
