import type { Voice, VoiceState } from '../net/voice';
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

/** The lobby's button, beside the invitation. */
export function lobbyMic(voice: Voice): HTMLButtonElement {
  const button = el('button', { class: 'btn btn--small btn--ghost voice-btn', type: 'button' });
  button.addEventListener('click', () => voice.press());
  const draw = () => drawMic(button, voice, true);
  voice.onChange(draw);
  draw();
  return button;
}

/** The small microphone beside the name of someone in the call. */
export const callMark = (): HTMLElement => {
  const mark = el('span', { class: 'call-mark', role: 'img', 'aria-label': say('In voice chat'), title: say('In voice chat') });
  mark.innerHTML = ICON.mic;
  return mark;
};
