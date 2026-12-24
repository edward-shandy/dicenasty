import { el } from './dom';
import { say } from '../i18n';

/** Every situation that gets a one-time tip, with its icon and text. */
const TIPS = {
  roll: ['🎲', say('Tap ROLL to move. Hold it and let go over ODD or EVEN to nudge the dice toward that kind of total.')],
  buy: ['🏠', say('Buy just the land, or build right away. Every building raises the rent rivals pay when they land here.')],
  upgrade: ['🏗️', say('Back on your own country: build it up. Each lap past START unlocks one more level, up to Hotel.')],
  takeover: ['💸', say('You paid rent here, so you may buy this country from its owner for 1.5× what they spent. Landmarks are safe.')],
  stranded: ['🏝️', say('Stranded! Try to roll doubles to sail off, or pay bail to leave now.')],
  jet: ['✈️', say('Jet Travel: tap any glowing tile to fly straight there, or roll as usual.')],
  festival: ['🎉', say('Pick one of your countries to host the Grand Festival. Its rent doubles, and doubles again with each stack.')],
  freeUpgrade: ['🎁', say('A free building: pick one of your countries to go up a level.')],
  deal: ['🤝', say("Trade Deal: buy a rival's country at cost, with no markup. The quickest way to finish a colour set.")],
  typhoon: ['🌀', say("Typhoon: knock one building off a rival's country. Pick the one that would cost you most.")],
  rent: ['🧾', say('Rent doubles when the owner has the whole colour group. Collect sets of your own to charge the same.')],
  fortune: ['🎴', say('Fortune cards can help or hurt. A Shield blocks the next takeover of your countries.')],
  world: ['🌍', say('A world event changes the rules for 3 rounds. The banner at the top says what is on.')],
} as const satisfies Record<string, readonly [string, string]>;

export type TipId = keyof typeof TIPS;

const SEEN_KEY = 'dicenasty:tips-seen';
const OFF_KEY = 'dicenasty:tips-off';

const readSeen = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};

/** First-game coaching: each tip shows once per browser, in the popup it explains or as a bubble under the prompt. */
class Tips {
  private seen = readSeen();
  private bubble: HTMLElement | null = null;
  private timer = 0;
  private readonly listeners = new Set<() => void>();

  get on(): boolean {
    return localStorage.getItem(OFF_KEY) !== '1';
  }

  /** Turning tips back on also forgets which were seen, so they all come round again. */
  setOn(on: boolean): void {
    if (on) {
      localStorage.removeItem(OFF_KEY);
      localStorage.removeItem(SEEN_KEY);
      this.seen = new Set();
    } else {
      localStorage.setItem(OFF_KEY, '1');
      this.hide();
    }
    this.listeners.forEach((run) => run());
  }

  onChange(run: () => void): void {
    this.listeners.add(run);
  }

  show(id: TipId): void {
    if (!this.on || this.seen.has(id)) return;
    this.seen.add(id);
    localStorage.setItem(SEEN_KEY, JSON.stringify([...this.seen]));
    const [icon, text] = TIPS[id];
    const card = document.querySelector<HTMLElement>('.modal:not(.modal--help):not(.modal--fs) .postcard');
    const coach = this.coach(icon, text, !card);
    if (card) {
      const actions = card.querySelector('.postcard__actions');
      if (actions) actions.before(coach);
      else card.append(coach);
      return;
    }
    this.hide();
    this.bubble = coach;
    const prompt = document.querySelector('.hud__top, .prompt')?.getBoundingClientRect();
    coach.style.top = `${Math.round((prompt?.bottom ?? 12) + 10)}px`;
    document.body.append(coach);
    // A bubble nobody answers fades after a while so it never sits over the board for long.
    this.timer = window.setTimeout(() => this.hide(), 14_000);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.bubble?.remove();
    this.bubble = null;
  }

  private coach(icon: string, text: string, floating: boolean): HTMLElement {
    const ok = el('button', { class: 'coach__ok', type: 'button' }, say('Got it'));
    const off = el('button', { class: 'coach__off', type: 'button' }, say('No more tips'));
    const box = el(
      'div',
      { class: ['coach', floating && 'coach--float'], role: 'note' },
      el('span', { class: 'coach__icon', 'aria-hidden': 'true' }, icon),
      el('p', { class: 'coach__text' }, text),
      el('div', { class: 'coach__buttons' }, off, ok),
    );
    ok.addEventListener('click', () => (floating ? this.hide() : box.remove()));
    off.addEventListener('click', () => {
      box.remove();
      this.setOn(false);
    });
    return box;
  }
}

export const tips = new Tips();
