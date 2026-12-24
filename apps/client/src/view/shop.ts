import { DICE, DIE_IDS, GRADES, HERO_IDS } from '@dicenasty/engine';
import type { DieId, Grade } from '@dicenasty/engine';
import { CARDS, DIE_PRICE, EARN, EXP, GIFT_MAX, GM_DIE, PACK, SHARDS, TOKEN_IDS, TOKEN_NAME, owns, showProfileCode, splitCard } from '@dicenasty/room';
import type { CardId, DieForSale, Profile, ProfileReply, Pull } from '@dicenasty/room';
import { sound } from '../audio/sound';
import { failureText, wallet } from '../net/profile';
import { DIE_SCENE, GRADE_NAME, abilities, amount, cardName, cardView, characterName, coin, dieAbilities, diePicture, dieScene, loadDieArt, dieTile, isHero, luckByGrade, outfitUrl, shard, stars } from './card';
import { googlePart } from './account';
import { liveDie } from './livedie';
import { el, reducedMotion, sleep } from './dom';
import { backdrop } from './voyage';
import { say } from '../i18n';

export type ShopTab = 'pack' | 'cards' | 'dice';
const TABS: { id: ShopTab; label: string }[] = [
  { id: 'pack', label: say('Pack') },
  { id: 'cards', label: say('Cards') },
  { id: 'dice', label: say('Dice') },
];
/** Dearest first: the shop window. */
const SHELF: readonly DieId[] = [...DIE_IDS].reverse();
const DIE_GRADE: Readonly<Record<DieId, Grade>> = { star: 'mythic', genesis: 'mythic', sakura: 'epic', lava: 'legend', ice: 'rare', jade: 'epic', ivory: 'rare' };
/** The game master's die is on the shelf of whoever has it, and nowhere else. */
const shelf = (p: Profile | null): readonly DieId[] => SHELF.filter((die) => die !== GM_DIE || p?.dice.includes(die));
/** `?gm` in the address shows the game master's button. It opens nothing by itself: the server asks for the key. */
const GM = new URLSearchParams(location.search).has('gm');
/** How long a buy button waits for the second tap that confirms it. */
const SURE_MS = 3_500;

const dieGrade = (die: DieId): HTMLElement => el('b', { class: 'shop__grade', 'data-grade': DIE_GRADE[die] }, die === GM_DIE ? say('Game master') : GRADE_NAME[DIE_GRADE[die]]);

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
    b.replaceChildren(say('Buy it?'));
    b.classList.add('is-sure');
    sure = window.setTimeout(() => {
      sure = 0;
      b.classList.remove('is-sure');
      b.replaceChildren(...label());
    }, SURE_MS);
  }, have < price);
  b.title = have < price ? say`${amount(price - have)} more to go` : '';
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
  private readonly shardPill = el('span', { class: 'shop__pill', title: say('Shards') }, shard(), this.shards);
  private readonly note = el('p', { class: 'shop__note', role: 'status', hidden: true });
  private readonly tabs: HTMLButtonElement[];
  private readonly off: () => void;
  private readonly before = document.activeElement as HTMLElement | null;
  private tab: ShopTab;
  private readonly back: HTMLButtonElement;
  /** The die whose page is open; none shows them all. */
  private die: DieId | null = null;
  private scene: { die: DieId; view: HTMLElement } | null = null;
  private listTop = 0;
  private busy = false;
  /** The card or reveal lying over the shelves. */
  private sheet: HTMLElement | null = null;
  /** Opened for the saving sheet alone, so closing that closes everything. */
  private brief = false;

  constructor(tab: ShopTab) {
    this.tab = tab;
    const back = (this.back = button(say('← Back'), 'btn--small btn--ghost', () => this.leave()));
    this.tabs = TABS.map(({ id, label }) => {
      const b = el('button', { type: 'button', role: 'tab' }, label);
      b.addEventListener('click', () => this.show(id));
      return b;
    });
    this.root = el(
      'div',
      { class: 'shop', tabindex: '-1', role: 'dialog', 'aria-modal': 'true', 'aria-label': say('Cards and dice') },
      el('div', { class: 'play__bg', 'data-mood': 'day', 'aria-hidden': 'true' }, backdrop('sakura', 'day')),
      el(
        'div',
        { class: 'shop__page' },
        el(
          'header',
          { class: 'shop__top' },
          back,
          el('div', { class: 'play__mode', role: 'tablist', 'aria-label': say('Shop') }, ...this.tabs),
          el('div', { class: 'shop__purse' }, this.shardPill, el('span', { class: 'shop__pill', title: say('Coins') }, coin(), this.coins)),
        ),
        this.note,
        this.body,
      ),
    );
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (this.sheet) this.closeSheet();
      else this.leave();
    });
    document.body.append(this.root);
    this.off = wallet.onChange(() => this.render());
    this.show(tab);
    back.focus({ preventScroll: true });
    void this.load();
  }

  /** One step back: from a die to all dice, from there out of the shop. */
  private leave(): void {
    if (this.tab === 'dice' && this.die) this.look(null);
    else this.close();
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
    this.note.replaceChildren(text ?? '', ...(retry ? [button(say('Try again'), 'btn--small btn--ghost', retry)] : []));
  }

  private show(tab: ShopTab): void {
    this.tab = tab;
    this.die = null;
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
    const one = this.tab === 'dice' && !!this.die;
    this.body.dataset.tab = one ? 'die' : this.tab;
    this.back.textContent = one ? say('← All dice') : say('← Back');
    this.body.replaceChildren(...{ pack: () => this.packTab(p), cards: () => this.cardsTab(p), dice: () => this.diceTab(p) }[this.tab]());
    this.body.scrollTop = top;
    // The button that was pressed is gone now: keep the keyboard, and Escape, in the shop.
    if (this.root.isConnected && !this.root.contains(document.activeElement)) this.root.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- pack

  private packTab(p: Profile | null): HTMLElement[] {
    const have = p?.coins ?? 0;
    const free = p?.freePacks ?? 0;
    const open = button(free ? say('OPEN FOR FREE') : [coin(), document.createTextNode(say`${PACK.price} · OPEN`)], ['shop__open', free && 'btn--gold'].filter(Boolean).join(' '), () => void this.openPack(), !free && have < PACK.price);
    const left = PACK.mythicWithin - (p?.dry ?? 0);
    const earn: [string, number][] = [
      [say('Win online'), EARN.onlineWin],
      [say('Online without a win'), EARN.onlineFinish],
      [say('First win of the day'), EARN.firstWin],
      [say`Against bots, ${EARN.soloADay} a day`, EARN.solo],
      [say('Every new level'), EXP.levelCoins],
    ];
    return [
      el(
        'section',
        { class: 'shop__pack' },
        packArt(),
        el('h2', {}, say('Explorer Pack')),
        el('p', {}, say('One card inside. Cards you already have turn into shards, and shards buy the card you want.')),
        open,
        free ? el('small', {}, free === 1 ? say('1 free pack from your levels') : say`${free} free packs from your levels`) : have < PACK.price ? el('small', {}, say`${amount(PACK.price - have)} more coins to go`) : null,
      ),
      el(
        'section',
        { class: 'shop__side' },
        el('h3', {}, say("What's inside")),
        el('ul', { class: 'odds' }, ...[...GRADES].reverse().map((g) => el('li', { 'data-grade': g }, el('span', {}, GRADE_NAME[g], el('i', { 'aria-hidden': 'true' }, stars(g))), el('b', { class: 'num' }, `${Math.round(PACK.odds[g] * 100)}%`)))),
        el('p', { class: 'shop__fine' }, left <= 1 ? say('Your next pack holds a Mythic for sure.') : say`A Mythic comes within ${left} packs at the latest.`),
        el('h3', {}, say('How you earn coins')),
        el('ul', { class: 'earn' }, ...earn.map(([label, coins]) => el('li', {}, label, el('b', { class: 'num' }, `+${coins}`)))),
        el('p', { class: 'shop__fine' }, say`Online, ${EARN.onlineADay} matches a day pay. Coins only come from playing: nothing here costs real money.`),
        el('p', { class: 'shop__fine' }, say`Every match also brings EXP: ${EXP.onlineWin} for an online win, ${EXP.onlineFinish} without one, and up to ${EXP.soloWin} against bots. Every ${EXP.packEvery} levels bring a free pack.`),
        button(say('🔑 Save or restore my things'), 'btn--small btn--ghost', () => this.codeSheet()),
        GM ? button(say('👑 Game master'), 'btn--small btn--ghost', () => this.gmSheet()) : null,
      ),
    ];
  }

  private async openPack(): Promise<void> {
    const sheet = this.openSheet('reveal is-shaking', say('Opening a pack'), packArt());
    sound.play('fortune');
    const [reply] = await Promise.all([this.run('pack'), sleep(reducedMotion() ? 200 : 1_100)]);
    if (!reply?.pull || this.sheet !== sheet) return;
    this.reveal(reply.pull);
  }

  private reveal({ card, shards }: Pull): void {
    const { character, grade } = splitCard(card);
    const p = wallet.profile!;
    const isNew = !shards;
    const wear = isNew && isHero(character) ? button(say`PLAY AS ${cardName(character, grade).toUpperCase()}`, '', () => void this.run('equip', { loadout: { hero: character } }).then(() => this.closeSheet())) : null;
    const again = p.freePacks || p.coins >= PACK.price ? button(p.freePacks ? say('OPEN FOR FREE') : [coin(), document.createTextNode(say`${PACK.price} · AGAIN`)], wear ? 'btn--ghost' : '', () => void this.openPack()) : null;
    const done = button(say('DONE'), 'btn--ghost', () => this.closeSheet());
    const sheet = this.openSheet(
      'reveal is-open',
      `${GRADE_NAME[grade]}: ${cardName(character, grade)}`,
      el('h2', { class: 'reveal__word' }, grade === 'rare' ? say('Rare') : `${GRADE_NAME[grade].toUpperCase()}!`),
      cardView(character, grade, isNew ? { badge: say('NEW') } : {}),
      el('p', { class: 'reveal__text' }, isNew ? (isHero(character) ? say('A hero with a piece of their own.') : say`Yours whenever you sit as ${characterName(character)}.`) : el('span', {}, say('You have this one, so it became '), shard(), el('b', {}, say`${shards} shards`))),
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
      const b = el('button', { class: ['shop__slot', worn && 'is-worn'], type: 'button' }, cardView(character, grade, { missing: !has }), worn ? el('span', { class: 'shop__worn' }, say('Playing ✓')) : null);
      b.addEventListener('click', () => this.cardSheet(id));
      return b;
    };
    return [
      el('section', { class: 'shop__row' }, el('h3', {}, say('Heroes'), el('small', {}, say`${mine} of ${CARDS.length} cards`)), el('div', { class: 'shop__cards' }, ...HERO_IDS.map((h) => slot(`${h}-mythic`)))),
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
      actions.push(button(worn ? say('PLAY AS AN EXPLORER') : say`PLAY AS ${cardName(character, grade).toUpperCase()}`, worn ? 'btn--ghost' : '', () => void this.run('equip', { loadout: { hero: worn ? null : character } }).then((ok) => ok && this.closeSheet())));
      how = worn ? say('You bring them to every match, whichever seat you take.') : say('They come along whichever seat you take.');
    } else if (has) how = say`Yours whenever you sit as ${characterName(character)}. Your best card counts.`;
    else {
      const cost = SHARDS.craft[grade];
      how = say('In Explorer Packs, or for shards.');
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
        isHero(character) ? null : el('h3', {}, say('Luck grows with the grade')),
        isHero(character) ? null : luckByGrade(character, grade),
        el('p', {}, how),
        el('div', { class: 'reveal__buttons' }, ...actions, button(say('CLOSE'), 'btn--ghost', () => this.closeSheet())),
      ),
    );
  }

  // ---------------------------------------------------------------- dice

  private diceTab(p: Profile | null): HTMLElement[] {
    const dice = shelf(p);
    if (this.die && dice.includes(this.die)) return [this.dieDetail(p, this.die, dice)];
    return dice.map((die) => {
      const used = (p?.loadout.die ?? 'ivory') === die;
      const has = p ? p.dice.includes(die) : die === 'ivory';
      const tile = el(
        'button',
        { class: ['shop__tile', used && 'is-used'], type: 'button', 'data-die': die, 'data-grade': DIE_GRADE[die] },
        dieTile(die),
        dieGrade(die),
        el('b', { class: 'shop__name' }, DICE[die].name),
        used
          ? el('span', { class: 'shop__state is-used' }, say('In use ✓'))
          : has
            ? el('span', { class: 'shop__state' }, say('Yours ✓'))
            : el('span', { class: ['shop__state', 'is-price', !!p && p.coins < DIE_PRICE[die as DieForSale] && 'is-dear'] }, coin(), el('span', { class: 'num' }, amount(DIE_PRICE[die as DieForSale]))),
      );
      for (const soon of ['pointerenter', 'pointerdown', 'focus']) tile.addEventListener(soon, () => loadDieArt(die), { once: true });
      tile.addEventListener('click', () => this.look(die));
      return tile;
    });
  }

  /** Opens the page of one die, or goes back to the list of all. */
  private look(die: DieId | null): void {
    const from = this.die;
    if (!from) this.listTop = this.body.scrollTop;
    this.die = die;
    this.render();
    this.body.scrollTop = die ? 0 : this.listTop;
    if (!die && from) this.body.querySelector<HTMLElement>(`[data-die="${from}"]`)?.focus({ preventScroll: true });
    else if (!from) this.back.focus({ preventScroll: true });
  }

  /** A die in its painting, with everything about it and what can be done with it. */
  /** The painting of the die on show. It stays the same one while only the words or the button change. */
  private sceneOf(die: DieId): HTMLElement {
    const old = this.scene;
    if (old?.die === die && old.view.isConnected) {
      old.view.classList.add('is-still');
      return old.view;
    }
    const before = old?.view.isConnected ? old.view.querySelector('.shop__painting:last-child:not(.is-waiting)') : null;
    const view = dieScene(die, liveDie(die, true), before);
    this.scene = { die, view };
    return view;
  }

  private dieDetail(p: Profile | null, die: DieId, dice: readonly DieId[]): HTMLElement {
    const has = p ? p.dice.includes(die) : die === 'ivory';
    const used = (p?.loadout.die ?? 'ivory') === die;
    const price = die === GM_DIE ? 0 : DIE_PRICE[die];
    const short = p && !has ? price - p.coins : 0;
    const action = used
      ? el('span', { class: 'shop__plate' }, say('In use ✓'))
      : has
        ? button(say('Use it'), 'shop__plate', () => void this.run('equip', { loadout: { die } }))
        : priceButton(price, coin, p?.coins ?? 0, () => void this.run('die', { die }).then((ok) => ok && this.newDie(die)));
    action.classList.add('shop__plate');
    const turn = (by: 1 | -1, label: string) => {
      const b = el('button', { class: ['shop__turn', by < 0 ? 'is-prev' : 'is-next'], type: 'button', 'aria-label': label }, by < 0 ? '‹' : '›');
      b.addEventListener('click', () => {
        this.look(dice[(dice.indexOf(die) + by + dice.length) % dice.length]);
        this.body.querySelector<HTMLElement>(by < 0 ? '.is-prev' : '.is-next')?.focus({ preventScroll: true });
      });
      return b;
    };
    const { icon, line } = DIE_SCENE[die];
    // The next ones along, so the arrows never open an empty page.
    void loadDieArt(die).done.then(() => [1, -1].forEach((by) => loadDieArt(dice[(dice.indexOf(die) + by + dice.length) % dice.length])));
    return el(
      'section',
      { class: 'shop__die', 'data-die': die, 'aria-label': DICE[die].name },
      this.sceneOf(die),
      el(
        'div',
        { class: 'shop__about' },
        el('span', { class: 'shop__brand', 'aria-hidden': 'true' }, 'DICENASTY'),
        el('h3', {}, el('i', { 'aria-hidden': 'true' }, icon), el('span', {}, DICE[die].name)),
        dieGrade(die),
        el('p', { class: 'shop__line' }, line),
        el('i', { class: 'shop__rule', 'aria-hidden': 'true' }),
        dieAbilities(die),
      ),
      el('div', { class: 'shop__deal' }, action, short > 0 ? el('small', {}, coin(), say`${amount(short)} more to go`) : null),
      el('i', { class: 'shop__frame', 'aria-hidden': 'true' }),
      turn(-1, say('Previous die')),
      turn(1, say('Next die')),
    );
  }

  private newDie(die: DieId): void {
    sound.play(die === 'genesis' || die === GM_DIE ? 'win' : 'set');
    const use = button(say('USE IT'), '', () => void this.run('equip', { loadout: { die } }).then(() => this.closeSheet()));
    const sheet = this.openSheet('reveal is-open', DICE[die].name, el('h2', { class: 'reveal__word' }, `${DICE[die].name}!`), liveDie(die, false, { class: 'reveal__die' }), el('div', { class: 'reveal__buttons' }, use, button(say('LATER'), 'btn--ghost', () => this.closeSheet())));
    sheet.dataset.grade = DIE_GRADE[die];
    use.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- saving

  /** Goes straight to the saving sheet; a new player's code has to come from the server first. */
  async saving(): Promise<void> {
    if (!wallet.code) await wallet.open().catch(() => {});
    if (current !== this || this.sheet) return;
    this.codeSheet();
    this.brief = true;
  }

  private codeSheet(): void {
    const google = googlePart(() => this.closeSheet());
    const code = wallet.code ? showProfileCode(wallet.code) : null;
    const copy = button(say('COPY CODE'), '', () => {
      void navigator.clipboard?.writeText(code!).then(() => (copy.textContent = say('COPIED!')), () => {});
      setTimeout(() => (copy.textContent = say('COPY CODE')), 1_600);
    });
    const input = el('input', { class: 'code__input', type: 'text', maxlength: 24, placeholder: 'XXXX-XXXX-XXXX-XXXX', 'aria-label': say('Recovery code'), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const says = el('p', { class: 'code__says', role: 'status' });
    const form = el('form', { class: 'code__form' }, input, el('button', { class: 'btn btn--small btn--gold', type: 'submit' }, say('RESTORE')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      wallet.restore(input.value).then(
        () => this.closeSheet(),
        (err: unknown) => (says.textContent = failureText(err)),
      );
    });
    this.openSheet(
      'code',
      say('Save your things'),
      el('h2', {}, say('Save your things')),
      ...google,
      google.length ? el('h3', {}, say('Your recovery code')) : null,
      el('p', {}, (google.length ? say('Another way back to your coins, cards and dice on another phone or after clearing the browser.') : say('This code is the only way back to your coins, cards and dice on another phone or after clearing the browser.')) + ' ' + say('Keep a copy, and keep it to yourself.')),
      code ? el('b', { class: 'code__key num' }, code) : el('p', { class: 'code__says' }, say('It appears here once the game server answers.')),
      el('div', { class: 'reveal__buttons' }, code ? copy : null, button(say('CLOSE'), 'btn--ghost', () => this.closeSheet())),
      el('h3', {}, say('Have a code from another device?')),
      el('p', {}, say('It replaces what this device has now.')),
      form,
      says,
    );
  }

  // ---------------------------------------------------------------- the game master

  private gmSheet(): void {
    const key = el('input', { class: 'code__input', type: 'password', maxlength: 200, placeholder: say('Game master key'), 'aria-label': say('Game master key'), autocomplete: 'off' });
    const says = el('p', { class: 'code__says', role: 'status' });
    const ask = (gift: Parameters<typeof wallet.gift>[1], given: () => void) => {
      if (this.busy) return;
      this.busy = true;
      says.textContent = '';
      says.classList.remove('is-good');
      wallet
        .gift(key.value.trim(), gift)
        .then(given, (err: unknown) => (says.textContent = failureText(err)))
        .finally(() => (this.busy = false));
    };
    const give = (coins: number) =>
      button([coin(), document.createTextNode(`+${amount(coins)}`)], 'btn--small btn--gold', () =>
        ask({ coins }, () => {
          sound.play('salary');
          says.classList.add('is-good');
          says.textContent = say`Done. You have ${amount(wallet.profile!.coins)} coins now.`;
        }),
      );
    const die = button([diePicture(GM_DIE), document.createTextNode(say`GET THE ${DICE[GM_DIE].name.toUpperCase()} DIE`)], 'gm__die', () => ask({ die: true }, () => this.newDie(GM_DIE)));
    this.openSheet(
      'code',
      say('Game master'),
      el('h2', {}, say('Game master')),
      el('p', {}, say('Gives coins or the game master\'s own die to the player on this device. The key is checked by the server and not kept here.')),
      key,
      el('div', { class: 'reveal__buttons' }, ...[1_000, 25_000, GIFT_MAX].map(give)),
      el('div', { class: 'reveal__buttons' }, die),
      says,
      el('div', { class: 'reveal__buttons' }, button(say('CLOSE'), 'btn--ghost', () => this.closeSheet())),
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
    if (!this.brief) return;
    this.brief = false;
    this.close();
  }
}

/** A foil bag with a hero on the front. */
const packArt = (): HTMLElement =>
  el('div', { class: 'pack', 'aria-hidden': 'true' }, el('i', { class: 'pack__rays' }), el('img', { src: outfitUrl('hana')!, alt: '', draggable: 'false' }), el('b', {}, say('EXPLORER')), el('span', { class: 'pack__stars' }, '★★★★'), el('i', { class: 'pack__shine' }));

let current: Shop | null = null;

export function openShop(tab: ShopTab = 'pack'): void {
  current?.close();
  current = new Shop(tab);
}

/** The sheet about keeping one's things, without a visit to the shelves. */
export function openSaving(): void {
  openShop();
  void current?.saving();
}

/** Leaves the shop, for when a match starts underneath it. */
export const closeShop = (): void => current?.close();
