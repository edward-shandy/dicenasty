import { DICE, DIE_IDS, GRADES, HERO_IDS } from '@dicenasty/engine';
import type { DieId, Grade } from '@dicenasty/engine';
import { CARDS, DIE_PRICE, EARN, GIFT_MAX, PACK, SHARDS, TOKEN_IDS, TOKEN_NAME, owns, showProfileCode, splitCard } from '@dicenasty/room';
import type { CardId, Profile, ProfileReply, Pull } from '@dicenasty/room';
import { sound } from '../audio/sound';
import { failureText, wallet } from '../net/profile';
import { GRADE_NAME, abilities, amount, cardName, cardView, characterName, coin, dieAbilities, diePicture, isHero, luckByGrade, outfitUrl, shard, stars } from './card';
import { el, reducedMotion, sleep } from './dom';
import { backdrop } from './voyage';

export type ShopTab = 'pack' | 'cards' | 'dice';
const TABS: { id: ShopTab; label: string }[] = [
  { id: 'pack', label: 'Pack' },
  { id: 'cards', label: 'Cards' },
  { id: 'dice', label: 'Dice' },
];
/** Dearest first: the shop window. */
const SHELF: readonly DieId[] = [...DIE_IDS].reverse();
/** `?gm` in the address shows the game master's button. It opens nothing by itself: the server asks for the key. */
const GM = new URLSearchParams(location.search).has('gm');
/** How long a buy button waits for the second tap that confirms it. */
const SURE_MS = 3_500;

const button = (label: string | Node[], kind: string, run: () => void, disabled = false): HTMLButtonElement => {
  const b = el('button', { class: ['btn', kind], type: 'button' }, ...[label].flat());
  b.disabled = disabled;
  b.addEventListener('click', run);
  return b;
};

/** A price that asks once more before it takes the money. */
function priceButton(price: number, money: () => HTMLElement, have: number, buy: () => void): HTMLButtonElement {
  const label = () => [money(), document.createTextNode(amount(price))];
  let sure = 0;
  const b = button(label(), 'btn--small shop__buy', () => {
    if (sure) {
      clearTimeout(sure);
      return buy();
    }
    b.replaceChildren('Buy it?');
    b.classList.add('is-sure');
    sure = window.setTimeout(() => {
      sure = 0;
      b.classList.remove('is-sure');
      b.replaceChildren(...label());
    }, SURE_MS);
  }, have < price);
  b.title = have < price ? `${amount(price - have)} more to go` : '';
  return b;
}

/**
 * Packs, cards and dice, over whatever screen opened it, so a room stays connected underneath.
 * Everything here comes from playing; the server draws the cards and keeps the coins.
 */
class Shop {
  private readonly root: HTMLElement;
  private readonly body = el('div', { class: 'shop__body' });
  private readonly coins = el('b', { class: 'num' });
  private readonly shards = el('b', { class: 'num' });
  private readonly shardPill = el('span', { class: 'shop__pill', title: 'Shards' }, shard(), this.shards);
  private readonly note = el('p', { class: 'shop__note', role: 'status', hidden: true });
  private readonly tabs: HTMLButtonElement[];
  private readonly off: () => void;
  private readonly before = document.activeElement as HTMLElement | null;
  private tab: ShopTab;
  private busy = false;
  /** The card or reveal lying over the shelves. */
  private sheet: HTMLElement | null = null;

  constructor(tab: ShopTab) {
    this.tab = tab;
    const back = button('← Back', 'btn--small btn--ghost', () => this.close());
    this.tabs = TABS.map(({ id, label }) => {
      const b = el('button', { type: 'button', role: 'tab' }, label);
      b.addEventListener('click', () => this.show(id));
      return b;
    });
    this.root = el(
      'div',
      { class: 'shop', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Cards and dice' },
      el('div', { class: 'play__bg', 'data-mood': 'day', 'aria-hidden': 'true' }, backdrop('sakura', 'day')),
      el(
        'div',
        { class: 'shop__page' },
        el(
          'header',
          { class: 'shop__top' },
          back,
          el('div', { class: 'play__mode', role: 'tablist', 'aria-label': 'Shop' }, ...this.tabs),
          el('div', { class: 'shop__purse' }, this.shardPill, el('span', { class: 'shop__pill', title: 'Coins' }, coin(), this.coins)),
        ),
        this.note,
        this.body,
      ),
    );
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (this.sheet) this.closeSheet();
      else this.close();
    });
    document.body.append(this.root);
    this.off = wallet.onChange(() => this.render());
    this.show(tab);
    back.focus({ preventScroll: true });
    void this.load();
  }

  close(): void {
    this.off();
    this.closeSheet();
    this.root.remove();
    if (current === this) current = null;
    this.before?.focus?.({ preventScroll: true });
  }

  private async load(): Promise<void> {
    try {
      await wallet.open();
      this.say(null);
    } catch (err) {
      this.say(failureText(err), () => void this.load());
    }
  }

  private say(text: string | null, retry?: () => void): void {
    this.note.hidden = !text;
    this.note.replaceChildren(text ?? '', ...(retry ? [button('Try again', 'btn--small btn--ghost', retry)] : []));
  }

  private show(tab: ShopTab): void {
    this.tab = tab;
    this.tabs.forEach((b, i) => b.setAttribute('aria-selected', String(TABS[i].id === tab)));
    this.render();
    this.body.scrollTop = 0;
  }

  /** One request at a time; the shelves redraw themselves when the profile changes. */
  private async run(op: Parameters<typeof wallet.run>[0], req: Parameters<typeof wallet.run>[1] = {}): Promise<ProfileReply | null> {
    if (this.busy) return null;
    this.busy = true;
    this.root.classList.add('is-busy');
    this.say(null);
    try {
      return await wallet.run(op, req);
    } catch (err) {
      this.say(failureText(err));
      this.closeSheet();
      return null;
    } finally {
      this.busy = false;
      this.root.classList.remove('is-busy');
      this.render();
    }
  }

  private render(): void {
    const p = wallet.profile;
    this.coins.textContent = p ? amount(p.coins) : '–';
    this.shards.textContent = p ? amount(p.shards) : '';
    this.shardPill.hidden = !p?.shards;
    const top = this.body.scrollTop;
    this.body.dataset.tab = this.tab;
    this.body.replaceChildren(...{ pack: () => this.packTab(p), cards: () => this.cardsTab(p), dice: () => this.diceTab(p) }[this.tab]());
    this.body.scrollTop = top;
  }

  // ---------------------------------------------------------------- pack

  private packTab(p: Profile | null): HTMLElement[] {
    const have = p?.coins ?? 0;
    const open = button([coin(), document.createTextNode(`${PACK.price} · OPEN`)], 'shop__open', () => void this.openPack(), have < PACK.price);
    const left = PACK.mythicWithin - (p?.dry ?? 0);
    const earn: [string, number][] = [
      ['Win online', EARN.onlineWin],
      ['Online without a win', EARN.onlineFinish],
      ['First win of the day', EARN.firstWin],
      [`Against bots, ${EARN.soloADay} a day`, EARN.solo],
    ];
    return [
      el(
        'section',
        { class: 'shop__pack' },
        packArt(),
        el('h2', {}, 'Explorer Pack'),
        el('p', {}, 'One card inside. Cards you already have turn into shards, and shards buy the card you want.'),
        open,
        have < PACK.price ? el('small', {}, `${amount(PACK.price - have)} more coins to go`) : null,
      ),
      el(
        'section',
        { class: 'shop__side' },
        el('h3', {}, "What's inside"),
        el('ul', { class: 'odds' }, ...[...GRADES].reverse().map((g) => el('li', { 'data-grade': g }, el('span', {}, GRADE_NAME[g], el('i', { 'aria-hidden': 'true' }, stars(g))), el('b', { class: 'num' }, `${Math.round(PACK.odds[g] * 100)}%`)))),
        el('p', { class: 'shop__fine' }, left <= 1 ? 'Your next pack holds a Mythic for sure.' : `A Mythic comes within ${left} packs at the latest.`),
        el('h3', {}, 'How you earn coins'),
        el('ul', { class: 'earn' }, ...earn.map(([label, coins]) => el('li', {}, label, el('b', { class: 'num' }, `+${coins}`)))),
        el('p', { class: 'shop__fine' }, `Online, ${EARN.onlineADay} matches a day pay. Coins only come from playing: nothing here costs real money.`),
        button('🔑 Save or restore my things', 'btn--small btn--ghost', () => this.codeSheet()),
        GM ? button('👑 Game master', 'btn--small btn--ghost', () => this.gmSheet()) : null,
      ),
    ];
  }

  private async openPack(): Promise<void> {
    const sheet = this.openSheet('reveal is-shaking', 'Opening a pack', packArt());
    sound.play('fortune');
    const [reply] = await Promise.all([this.run('pack'), sleep(reducedMotion() ? 200 : 1_100)]);
    if (!reply?.pull || this.sheet !== sheet) return;
    this.reveal(reply.pull);
  }

  private reveal({ card, shards }: Pull): void {
    const { character, grade } = splitCard(card);
    const p = wallet.profile!;
    const isNew = !shards;
    const wear = isNew && isHero(character) ? button(`PLAY AS ${cardName(character, grade).toUpperCase()}`, '', () => void this.run('equip', { loadout: { hero: character } }).then(() => this.closeSheet())) : null;
    const again = p.coins >= PACK.price ? button([coin(), document.createTextNode(`${PACK.price} · AGAIN`)], wear ? 'btn--ghost' : '', () => void this.openPack()) : null;
    const done = button('DONE', 'btn--ghost', () => this.closeSheet());
    const sheet = this.openSheet(
      'reveal is-open',
      `${GRADE_NAME[grade]}: ${cardName(character, grade)}`,
      el('h2', { class: 'reveal__word' }, grade === 'rare' ? 'Rare' : `${GRADE_NAME[grade].toUpperCase()}!`),
      cardView(character, grade, isNew ? { badge: 'NEW' } : {}),
      el('p', { class: 'reveal__text' }, isNew ? (isHero(character) ? 'A hero with a piece of their own.' : `Yours whenever you sit as ${characterName(character)}.`) : el('span', {}, 'You have this one, so it became ', shard(), el('b', {}, `${shards} shards`))),
      el('div', { class: 'reveal__buttons' }, wear, again, done),
    );
    sheet.dataset.grade = grade;
    sound.play(grade === 'mythic' ? 'win' : grade === 'legend' ? 'set' : grade === 'epic' ? 'salary' : 'coin');
    (wear ?? again ?? done).focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- cards

  private cardsTab(p: Profile | null): HTMLElement[] {
    const mine = p ? CARDS.filter((c) => owns(p, c)).length : 0;
    const slot = (id: CardId) => {
      const { character, grade } = splitCard(id);
      const has = !!p && owns(p, id);
      const worn = has && isHero(character) && p.loadout.hero === character;
      const b = el('button', { class: ['shop__slot', worn && 'is-worn'], type: 'button' }, cardView(character, grade, { missing: !has }), worn ? el('span', { class: 'shop__worn' }, 'Playing ✓') : null);
      b.addEventListener('click', () => this.cardSheet(id));
      return b;
    };
    const heroes = HERO_IDS.map((h) => {
      const id: CardId = `${h}-mythic`;
      if (CARDS.includes(id)) return slot(id);
      return el('div', { class: 'shop__slot is-soon' }, cardView(h, 'mythic', { missing: true }), el('span', { class: 'shop__worn' }, 'Coming soon'));
    });
    return [
      el('section', { class: 'shop__row' }, el('h3', {}, 'Heroes', el('small', {}, `${mine} of ${CARDS.length} cards`)), el('div', { class: 'shop__cards' }, ...heroes)),
      ...TOKEN_IDS.map((t) => el('section', { class: 'shop__row shop__row--three' }, el('h3', {}, TOKEN_NAME[t]), el('div', { class: 'shop__cards' }, ...(['legend', 'epic', 'rare'] as const).map((g) => slot(`${t}-${g}`))))),
    ];
  }

  private cardSheet(id: CardId): void {
    const { character, grade } = splitCard(id);
    const p = wallet.profile;
    const has = !!p && owns(p, id);
    const actions: HTMLElement[] = [];
    let how = '';
    if (has && isHero(character)) {
      const worn = p.loadout.hero === character;
      actions.push(button(worn ? 'PLAY AS AN EXPLORER' : `PLAY AS ${cardName(character, grade).toUpperCase()}`, worn ? 'btn--ghost' : '', () => void this.run('equip', { loadout: { hero: worn ? null : character } }).then((ok) => ok && this.closeSheet())));
      how = worn ? 'You bring them to every match, whichever seat you take.' : 'They come along whichever seat you take.';
    } else if (has) how = `Yours whenever you sit as ${characterName(character)}. Your best card counts.`;
    else {
      const cost = SHARDS.craft[grade];
      how = 'In Explorer Packs, or for shards.';
      actions.push(priceButton(cost, shard, p?.shards ?? 0, () => void this.run('craft', { card: id }).then((ok) => {
        if (!ok) return;
        sound.play('set');
        this.cardSheet(id);
      })));
    }
    this.openSheet(
      'detail',
      cardName(character, grade),
      cardView(character, grade),
      el(
        'div',
        { class: 'detail__text' },
        el('h2', {}, cardName(character, grade)),
        abilities(character, grade),
        isHero(character) ? null : el('h3', {}, 'Luck grows with the grade'),
        isHero(character) ? null : luckByGrade(character, grade),
        el('p', {}, how),
        el('div', { class: 'reveal__buttons' }, ...actions, button('CLOSE', 'btn--ghost', () => this.closeSheet())),
      ),
    );
  }

  // ---------------------------------------------------------------- dice

  private diceTab(p: Profile | null): HTMLElement[] {
    // The game master's die is not for sale, so only its owner sees it.
    return SHELF.filter((die) => die !== 'gm' || p?.dice.includes(die)).map((die) => {
      const has = p ? p.dice.includes(die) : die === 'ivory';
      const used = (p?.loadout.die ?? 'ivory') === die;
      const action = used
        ? el('span', { class: 'shop__used' }, 'In use ✓')
        : has
          ? button('Use it', 'btn--small', () => void this.run('equip', { loadout: { die } }))
          : priceButton(DIE_PRICE[die as keyof typeof DIE_PRICE], coin, p?.coins ?? 0, () => void this.run('die', { die }).then((ok) => ok && this.newDie(die)));
      return el('section', { class: 'shop__die', 'data-die': die }, diePicture(die), el('div', { class: 'shop__about' }, el('h3', {}, DICE[die].name), dieAbilities(die), action));
    });
  }

  private newDie(die: DieId): void {
    sound.play(die === 'star' || die === 'gm' ? 'win' : 'set');
    const inHand = wallet.profile?.loadout.die === die;
    const use = button(inHand ? 'NICE!' : 'USE IT', '', () => void this.run('equip', { loadout: { die } }).then(() => this.closeSheet()));
    const sheet = this.openSheet('reveal is-open', DICE[die].name, el('h2', { class: 'reveal__word' }, `${DICE[die].name}!`), diePicture(die, { class: 'reveal__die' }), el('div', { class: 'reveal__buttons' }, use, inHand ? null : button('LATER', 'btn--ghost', () => this.closeSheet())));
    sheet.dataset.grade = ({ gm: 'mythic', star: 'mythic', lava: 'legend', ice: 'rare', jade: 'epic', ivory: 'rare' } as Record<DieId, Grade>)[die];
    use.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- the recovery code

  private codeSheet(): void {
    const code = wallet.code ? showProfileCode(wallet.code) : null;
    const copy = button('COPY CODE', '', () => {
      void navigator.clipboard?.writeText(code!).then(() => (copy.textContent = 'COPIED!'), () => {});
      setTimeout(() => (copy.textContent = 'COPY CODE'), 1_600);
    });
    const input = el('input', { class: 'code__input', type: 'text', maxlength: 24, placeholder: 'XXXX-XXXX-XXXX-XXXX', 'aria-label': 'Recovery code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const says = el('p', { class: 'code__says', role: 'status' });
    const form = el('form', { class: 'code__form' }, input, el('button', { class: 'btn btn--small btn--gold', type: 'submit' }, 'RESTORE'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      wallet.restore(input.value).then(
        () => this.closeSheet(),
        (err: unknown) => (says.textContent = failureText(err)),
      );
    });
    this.openSheet(
      'code',
      'Your recovery code',
      el('h2', {}, 'Your recovery code'),
      el('p', {}, 'There is no login. This code is the only way back to your coins, cards and dice on another phone or after clearing the browser, so keep a copy and keep it to yourself.'),
      code ? el('b', { class: 'code__key num' }, code) : el('p', { class: 'code__says' }, 'It appears here once the game server answers.'),
      el('div', { class: 'reveal__buttons' }, code ? copy : null, button('CLOSE', 'btn--ghost', () => this.closeSheet())),
      el('h3', {}, 'Have a code from another device?'),
      el('p', {}, 'It replaces what this device has now.'),
      form,
      says,
    );
  }

  // ---------------------------------------------------------------- the game master

  private gmSheet(): void {
    const key = el('input', { class: 'code__input', type: 'password', maxlength: 200, placeholder: 'Game master key', 'aria-label': 'Game master key', autocomplete: 'off' });
    const says = el('p', { class: 'code__says', role: 'status' });
    const ask = (label: string | Node[], request: () => Promise<void>, done: () => void) =>
      button(label, 'btn--small btn--gold', () => {
        if (this.busy) return;
        this.busy = true;
        says.textContent = '';
        says.classList.remove('is-good');
        request()
          .then(done, (err: unknown) => (says.textContent = failureText(err)))
          .finally(() => (this.busy = false));
      });
    const give = (coins: number) =>
      ask([coin(), document.createTextNode(`+${amount(coins)}`)], () => wallet.gift(key.value.trim(), coins), () => {
        sound.play('salary');
        says.classList.add('is-good');
        says.textContent = `Done. You have ${amount(wallet.profile!.coins)} coins now.`;
      });
    this.openSheet(
      'code',
      'Game master',
      el('h2', {}, 'Game master'),
      el('p', {}, 'Gives coins, or the game master\'s own dice, to the player on this device. The key is checked by the server and not kept here.'),
      key,
      el('div', { class: 'reveal__buttons' }, ...[1_000, 25_000, GIFT_MAX].map(give)),
      el('div', { class: 'reveal__buttons' }, ask([diePicture('gm', { class: 'gm__die' }), document.createTextNode('GET MY DICE')], () => wallet.gmDie(key.value.trim()), () => this.newDie('gm'))),
      says,
      el('div', { class: 'reveal__buttons' }, button('CLOSE', 'btn--ghost', () => this.closeSheet())),
    );
  }

  private openSheet(kind: string, label: string, ...children: (HTMLElement | null)[]): HTMLElement {
    this.closeSheet();
    const sheet = el('div', { class: `shop__sheet ${kind}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: -1 }, el('div', { class: 'shop__sheetbody' }, ...children));
    sheet.addEventListener('click', (e) => {
      if (e.target === sheet && !this.busy) this.closeSheet();
    });
    this.sheet = sheet;
    this.root.append(sheet);
    sheet.focus({ preventScroll: true });
    return sheet;
  }

  private closeSheet(): void {
    this.sheet?.remove();
    this.sheet = null;
  }
}

/** A foil bag with a hero on the front. */
const packArt = (): HTMLElement =>
  el('div', { class: 'pack', 'aria-hidden': 'true' }, el('i', { class: 'pack__rays' }), el('img', { src: outfitUrl('hana')!, alt: '', draggable: 'false' }), el('b', {}, 'EXPLORER'), el('span', { class: 'pack__stars' }, '★★★★'), el('i', { class: 'pack__shine' }));

let current: Shop | null = null;

export function openShop(tab: ShopTab = 'pack'): void {
  current?.close();
  current = new Shop(tab);
}

/** Leaves the shop, for when a match starts underneath it. */
export const closeShop = (): void => current?.close();
