import type { Voice, VoiceState } from '../net/voice';
import { ICON } from './icons';
import { el } from './dom';

/** What a tap on the button does, and the word beside it where there is room. */
const LABEL: Record<VoiceState, [action: string, word: string]> = {
  off: ['Join voice chat', 'Join voice'],
  connecting: ['Connecting voice chat', 'Connecting…'],
  live: ['Mute microphone', 'Mic on'],
  muted: ['Unmute microphone', 'Mic off'],
  listening: ['The microphone is blocked, so you only listen. Leave voice chat', 'Listen only'],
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
  const mark = el('span', { class: 'call-mark', role: 'img', 'aria-label': 'In voice chat', title: 'In voice chat' });
  mark.innerHTML = ICON.mic;
  return mark;
};
