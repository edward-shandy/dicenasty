import { BOARD, DICE, FORTUNE_TEXT, LUCK_TEXT, SKILL_TEXT, WORLD_TEXT } from '@dicenasty/engine';

/**
 * The game's language. Every text is written in English where it is used, inside `say`; a language file turns that English
 * into another language. Whatever a file lacks stays in English. The player's own language file is the only one fetched,
 * before anything else runs, so changing the language starts the page again.
 */
export const LANGUAGES = { en: 'English', id: 'Bahasa Indonesia', es: 'Español', ja: '日本語', zh: '简体中文' } as const;
export type Language = keyof typeof LANGUAGES;
export type Dictionary = Readonly<Record<string, string>>;

const FILES: Partial<Record<Language, () => Promise<{ default: Dictionary }>>> = {
  id: () => import('./lang/id'),
  es: () => import('./lang/es'),
  ja: () => import('./lang/ja'),
  zh: () => import('./lang/zh'),
};

/** Letters the game's own fonts don't have; the browser only fetches the pieces a screen uses. */
const FONTS: Partial<Record<Language, string>> = {
  ja: 'https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@700;900&display=swap',
  zh: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@700;900&display=swap',
};

const KEY = 'dicenasty:lang';
const BACK_KEY = 'dicenasty:lang-back';

const known = (code: string | null | undefined): code is Language => !!code && Object.hasOwn(LANGUAGES, code);

let current: Language = 'en';
let words: Dictionary = {};

export const language = (): Language => current;

/** English until the player picks something else; `?lang=ja` tries one out. */
function chosen(): Language {
  const asked = new URLSearchParams(location.search).get('lang');
  if (known(asked)) return asked;
  try {
    const saved = localStorage.getItem(KEY);
    return known(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

/** Puts a dictionary to use, and the rule book's own texts with it. */
export function speak(code: Language, dictionary: Dictionary): void {
  current = code;
  words = dictionary;
  type Named = { name?: string; title?: string; text?: string };
  const tell = (entry: Named) => {
    if (entry.name) entry.name = say(entry.name);
    if (entry.title) entry.title = say(entry.title);
    if (entry.text) entry.text = say(entry.text);
  };
  // START is the board's own word in every language, and the texts call it that.
  BOARD.filter((tile) => tile.kind !== 'start').forEach(tell);
  for (const table of [FORTUNE_TEXT, LUCK_TEXT, SKILL_TEXT, WORLD_TEXT]) Object.values<Named>(table).forEach(tell);
  // A die's own name stays as it is, like the characters'.
  for (const die of Object.values(DICE)) {
    if (die.ability) tell(die.ability);
    (die as { luckTitle: string }).luckTitle &&= say(die.luckTitle);
  }
}

export async function loadLanguage(): Promise<void> {
  const code = chosen();
  const file = FILES[code];
  if (!file) return;
  try {
    speak(code, (await file()).default);
  } catch {
    // Without its file the game goes on in English.
    return;
  }
  document.documentElement.lang = code;
  if (FONTS[code]) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS[code] }));
}

/** Starts the page again in another language. Someone past the title screen comes back to the lobby. */
export function setLanguage(code: Language): void {
  try {
    localStorage.setItem(KEY, code);
    if (!document.querySelector('.home')) sessionStorage.setItem(BACK_KEY, '1');
  } catch {
    // Without storage the choice can only live in the address.
  }
  const url = new URL(location.href);
  if (chosen() !== code) url.searchParams.set('lang', code);
  if (url.href === location.href) location.reload();
  else location.replace(url);
}

/** Whether the page has just started again for another language, away from the title screen. */
export function takeLanguageReturn(): boolean {
  try {
    const back = sessionStorage.getItem(BACK_KEY) !== null;
    sessionStorage.removeItem(BACK_KEY);
    return back;
  } catch {
    return false;
  }
}

/** The text a call to `say` looks up: its values become {0}, {1} and so on. */
const keyOf = (parts: TemplateStringsArray): string => parts.reduce((key, part, i) => `${key}{${i - 1}}${part}`);

/**
 * A text in the player's language: say('Buy it?') or say`${name} rolled ${total}`. A language file may put {0}, {1}… in
 * another order. Spaces around a text stay where they are.
 */
export function say(text: string | TemplateStringsArray, ...values: (string | number | undefined)[]): string {
  const key = typeof text === 'string' ? text : keyOf(text);
  const bare = key.trim();
  const said = words[bare];
  const line = said === undefined ? key : key.replace(bare, () => said);
  return typeof text === 'string' ? line : line.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)]));
}
