import { el } from './dom';
import { say } from '../i18n';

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

/** Whether to offer a Full screen button at all. */
export const fullscreenOffered = (): boolean => !installed() && (supported() || phone());
/** Whether that button really hides the browser bars; on an iPhone it can only explain the Home Screen route. */
export const fullscreenWorks = supported;

/** Chrome's own install prompt, kept for when the player asks for it. Android and desktop Chrome and Edge have one. */
type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let prompt: InstallPrompt | null = null;
const installListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e as InstallPrompt;
    for (const run of installListeners) run();
  });
  addEventListener('appinstalled', () => {
    prompt = null;
    for (const run of installListeners) run();
  });
}

/** Whether the game can still go on this device's Home Screen (or, on a computer, among its apps). */
export const installOffered = (): boolean => !installed() && (prompt !== null || phone());
export const installLabel = (): string => (phone() ? say('Add to Home Screen') : say('Install app'));
/** Tells when `installOffered` may have changed; returns a function that stops it. */
export function onInstallChange(run: () => void): () => void {
  installListeners.add(run);
  return () => installListeners.delete(run);
}

/** Opens the browser's install prompt, or explains the steps where the browser has none. */
export async function install(): Promise<void> {
  if (!prompt) return showHomeScreenTip();
  const asked = prompt;
  // A prompt works only once; the browser sends a new one if the player says no.
  prompt = null;
  await asked.prompt();
  await asked.userChoice;
  for (const run of installListeners) run();
}

/** Returns a function that stops listening. */
export function onFullscreenChange(run: () => void): () => void {
  const events = ['fullscreenchange', 'webkitfullscreenchange'];
  for (const e of events) document.addEventListener(e, run);
  return () => events.forEach((e) => document.removeEventListener(e, run));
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

const DOTS_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="7" r="2.8" fill="#1d2b4f"/><circle cx="16" cy="16" r="2.8" fill="#1d2b4f"/><circle cx="16" cy="25" r="2.8" fill="#1d2b4f"/></svg>';

/** iPads call themselves Macs, but no Mac has a touch screen. */
const apple = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function showHomeScreenTip(): void {
  document.querySelector('.modal--fs')?.remove();
  const step = (icon: HTMLElement, text: string, note?: string) => el('li', {}, icon, el('b', {}, text), note ? el('small', {}, note) : null);
  const svgIcon = (markup: string) => {
    const span = el('span', { class: 'fs-tip__icon' });
    span.innerHTML = markup;
    return span;
  };
  const close = el('button', { class: 'btn', type: 'button' }, say('GOT IT'));
  const modal = el(
    'div',
    { class: 'modal modal--fs' },
    el(
      'div',
      { class: 'postcard fs-tip', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fs-title' },
      el('div', { class: 'ribbon', id: 'fs-title' }, say('Play it like an app')),
      el(
        'ol',
        { class: 'fs-tip__steps' },
        apple() ? step(svgIcon(SHARE_ICON), say('Tap Share'), say('On newer iPhones it is in the menu beside the address')) : step(svgIcon(DOTS_ICON), say('Open the browser menu')),
        step(svgIcon(ADD_ICON), say('Add to Home Screen'), apple() ? say('Behind “View More” if you can\'t see it') : say('Or “Install app”')),
        step(el('span', { class: 'fs-tip__icon' }, el('img', { src: '/apple-touch-icon.png', alt: '' })), say('Open it from your Home Screen')),
      ),
      el('p', { class: 'postcard__sub' }, say('It then opens full screen: no address bar, no tabs, more board.')),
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
