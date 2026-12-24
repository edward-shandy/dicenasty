import { cleanName } from '@dicenasty/room';

const KEY = 'dicenasty:name';
/** Set while the server hasn't got the latest name yet. */
const NEW_KEY = 'dicenasty:name-new';

const read = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};

function write(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Without storage every match asks again.
  }
}

let renamed = (): void => {};
/** Runs after the player has picked another name. */
export const onRename = (run: () => void): void => void (renamed = run);

/** What the player calls themselves. Kept here and with their profile, so it follows them to other devices. Empty until they pick one. */
export const nickname = (): string => read(KEY);

export function setNickname(name: string): void {
  const next = cleanName(name);
  if (next === nickname()) return;
  write(KEY, next);
  write(NEW_KEY, '1');
  renamed();
}

/** Whether the server still has to hear the name. */
export const nameIsNew = (): boolean => !!read(NEW_KEY);
export const nameIsKept = (): void => write(NEW_KEY, '');

/** Takes over the name in the profile. True when the one here has to go there instead: it is newer, or the profile has none. */
export function takeName(kept: string | undefined): boolean {
  if (nameIsNew() || (kept === undefined && nickname())) return true;
  if (kept !== undefined && kept !== nickname()) write(KEY, kept);
  return false;
}

export function forgetName(): void {
  write(KEY, '');
  write(NEW_KEY, '');
}
