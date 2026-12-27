import type { Heard, Voice, VoiceState } from '../net/voice';
import { ICON } from './icons';
import { el } from './dom';
import { say } from '../i18n';

/** What a tap on the button does, and the word beside it where there is room. */
const LABEL: Record<VoiceState, [action: string, word: string]> = {
  off: [say('Join voice chat'), say('Join voice')],
  connecting: [say('Connecting voice chat'), say('Connecting…')],
  live: [say('Mute microphone'), say('Mic on')],
  muted: [say('Unmute microphone'), say('Mic off')],
  listening: [say('The microphone is blocked, so you only listen. Leave voice chat'), say('Listen only')],
};

/** Shows the call on a button: grey while out of it, green while others can hear you, red while muted. */
export function drawMic(button: HTMLButtonElement, voice: Voice, withWord = false): void {
  const [action, word] = LABEL[voice.state];
  button.dataset.voice = voice.state;
  button.classList.toggle('is-linking', voice.linking);
  button.setAttribute('aria-label', action);
  button.title = action;
  button.innerHTML = voice.state === 'live' || voice.state === 'connecting' ? ICON.mic : ICON.micOff;
  if (withWord) button.append(el('span', {}, voice.linking ? LABEL.connecting[1] : word));
}

/** A microphone button for one screen; it stops listening once that screen is gone. */
function micButton(voice: Voice, className: string, withWord: boolean): HTMLButtonElement {
  const button = el('button', { class: className, type: 'button' });
  button.addEventListener('click', () => voice.press());
  let shown = false;
  const off = voice.onChange(() => {
    if (shown && !button.isConnected) return off();
    shown ||= button.isConnected;
    drawMic(button, voice, withWord);
  });
  drawMic(button, voice, withWord);
  return button;
}

/** The waiting room's button, beside the invitation. */
export const lobbyMic = (voice: Voice): HTMLButtonElement => micButton(voice, 'btn btn--small btn--ghost voice-btn', true);

/** The round one beside the party in the hub. */
export const partyMic = (voice: Voice): HTMLButtonElement => micButton(voice, 'hub__mic', false);

/** The small microphone beside the name of someone in the call; `showHeard` keeps it true. */
export const callMark = (): HTMLElement => {
  const mark = el('span', { class: 'call-mark', role: 'img' });
  showHeard(mark, 'open');
  return mark;
};

/** Green while the others can hear them, red and crossed out while their microphone is off. */
export function showHeard(mark: HTMLElement, heard: Heard): void {
  if (mark.dataset.heard === heard) return;
  mark.dataset.heard = heard;
  const label = heard === 'muted' ? say('Microphone off') : say('In voice chat');
  mark.title = label;
  mark.setAttribute('aria-label', label);
  mark.innerHTML = heard === 'muted' ? ICON.micOff : ICON.mic;
}
