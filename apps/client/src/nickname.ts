import { NAME_MAX } from '@dicenasty/room';

const KEY = 'dicenasty:name';

/** What the player calls themselves, on this device only: the server keeps no names. Empty until they pick one. */
export function nickname(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function setNickname(name: string): void {
  try {
    localStorage.setItem(KEY, name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX));
  } catch {
    // Without storage every match asks again.
  }
}
