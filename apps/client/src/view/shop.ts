import { DICE, DIE_IDS, GRADES } from '@dicenasty/engine';
import type { CharacterId, DieId } from '@dicenasty/engine';
import { DIE_PRICE, EARN, EXP, GIFT_MAX, GM_DIE, PACK, cardInUse, loadoutFor, showProfileCode, splitCard } from '@dicenasty/room';
import type { CardId, DieForSale, Profile, ProfileReply, Pull } from '@dicenasty/room';
import { sound } from '../audio/sound';
import { failureText, wallet } from '../net/profile';
import { DIE_SCENE, GRADE_NAME, WORLD_SCENE, amount, cardName, cardView, coin, DIE_GRADE, dieAbilities, dieCard, dieGradeName, diePicture, dieScene, loadDieArt, isHero, outfitUrl, sceneUrl, shard, stars, worldOf } from './card';
import { cardPage, cardShelves } from './cards';
import { picks, shelf as shelfOf, slot } from './shelf';
import type { Pick } from './shelf';
import { googlePart } from './account';
import { liveDie } from './livedie';
import { el, reducedMotion, sleep } from './dom';
import { ART, ICON } from './icons';
import { button, priceButton } from './price';
import { graphics } from '../three/graphics';
import { air } from './voyage';
import { say } from '../i18n';

export type ShopTab = 'pack' | 'cards' | 'dice';
const TABS: { id: ShopTab; label: string }[] = [
  { id: 'pack', label: say('Pack') },
  { id: 'cards', label: say('Cards') },
  { id: 'dice', label: say('Dice') },
];
/** Dearest first: the shop window. */
const SHELF: readonly DieId[] = [...DIE_IDS].reverse();
/** The game master's die is on the shelf of whoever has it, and nowhere else. */
const shelf = (p: Profile | null): readonly DieId[] => SHELF.filter((die) => die !== GM_DIE || p?.dice.includes(die));
/** `?gm` in the address shows the game master's button. It opens nothing by itself: the server asks for the key. */
const GM = new URLSearchParams(location.search).has('gm');

const dieGrade = (die: DieId): HTMLElement => el('b', { class: 'shop__grade', 'data-grade': DIE_GRADE[die] }, dieGradeName(die));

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
  /** The card whose page is open; none shows the shelves. */
  private card: CardId | null = null;
  /** What the shelves of cards and of dice show. */
  private readonly pick: Pick = { grade: 'all', mine: false };
  private readonly dicePick: Pick = { grade: 'all', mine: false };
  private raised: CardId | null = null;
  /** The painting behind everything, and which one it is. */
  private readonly sky = el('div', { class: 'shop__sky', 'aria-hidden': 'true' });
  private painted = '';
  private readonly title = el('b');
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
    const icon = el('i', { 'aria-hidden': 'true' });
    icon.innerHTML = ART.shop;
    const title = el('span', { class: 'shop__title' }, icon, this.title);
    this.root = el(
      'div',
      { class: ['shop', graphics.grade === 'low' && 'is-plain'], tabindex: '-1', role: 'dialog', 'aria-modal': 'true', 'aria-label': say('Cards and dice') },
      this.sky,
      el(
        'div',
        { class: 'shop__page' },
        el(
          'header',
          { class: 'shop__top' },
          el('div', { class: 'shop__way' }, back, title),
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

  /** One step back: from a die or card to all of them, from there out of the shop. */
  private leave(): void {
    if (this.tab === 'dice' && this.die) this.look(null);
    else if (this.tab === 'cards' && this.card) this.lookAt(null);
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
    this.die = this.card = null;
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
    const page = this.tab === 'dice' && this.die ? 'die' : this.tab === 'cards' && this.card ? 'card' : null;
    this.root.dataset.tab = this.body.dataset.tab = page ?? this.tab;
    this.back.textContent = page === 'die' ? say('← All dice') : page === 'card' ? say('← Cards') : say('← Back');
    this.title.textContent = page === 'card' ? say('Card details') : say('Shop');
    this.paint(page === 'card' ? splitCard(this.card!).character : null);
    this.body.replaceChildren(...{ pack: () => this.packTab(p), cards: () => this.cardsTab(p), dice: () => this.diceTab(p) }[this.tab]());
    this.body.scrollTop = top;
    // The button that was pressed is gone now: keep the keyboard, and Escape, in the shop.
    if (this.root.isConnected && !this.root.contains(document.activeElement)) this.root.focus({ preventScroll: true });
  }

  /** Puts the home of a character behind the page, or the coast at dusk behind the shelves. */
  private paint(who: CharacterId | null): void {
    const world = who && worldOf(who);
    const scene = world ? WORLD_SCENE[world] : 'coast';
    const key = `${scene} ${!!world}`;
    if (key === this.painted) return;
    this.painted = key;
    const img = el('img', { src: sceneUrl(scene), alt: '', draggable: 'false' });
    const layer = el('div', { class: ['shop__layer', world && 'is-page'] }, img, world && graphics.grade !== 'low' ? el('div', { class: 'shop__air', 'data-theme': world }, air()) : null);
    // The one before stays until the new one is there to cover it.
    void img
      .decode()
      .catch(() => {})
      .then(() => {
        if (key !== this.painted) return;
        const before = [...this.sky.children];
        this.sky.append(layer);
        setTimeout(() => before.forEach((old) => old.remove()), 600);
      });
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
    const wear = isNew && cardInUse(p) !== card ? button(say`PLAY AS ${cardName(character, grade).toUpperCase()}`, '', () => void this.run('equip', { loadout: loadoutFor(card) }).then(() => this.closeSheet())) : null;
    const again = p.freePacks || p.coins >= PACK.price ? button(p.freePacks ? say('OPEN FOR FREE') : [coin(), document.createTextNode(say`${PACK.price} · AGAIN`)], wear ? 'btn--ghost' : '', () => void this.openPack()) : null;
    const done = button(say('DONE'), 'btn--ghost', () => this.closeSheet());
    const sheet = this.openSheet(
      'reveal is-open',
      `${GRADE_NAME[grade]}: ${cardName(character, grade)}`,
      el('h2', { class: 'reveal__word' }, grade === 'rare' ? say('Rare') : `${GRADE_NAME[grade].toUpperCase()}!`),
      cardView(character, grade, isNew ? { badge: say('NEW') } : {}),
      el('p', { class: 'reveal__text' }, isNew ? (isHero(character) ? say('A hero with a piece of their own.') : say('A companion to play as.')) : el('span', {}, say('You have this one, so it became '), shard(), el('b', {}, say`${shards} shards`))),
      el('div', { class: 'reveal__buttons' }, wear, again, done),
    );
    sheet.dataset.grade = grade;
    sound.play(grade === 'mythic' ? 'win' : grade === 'legend' ? 'set' : grade === 'epic' ? 'salary' : 'coin');
    (wear ?? again ?? done).focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- cards

  private cardsTab(p: Profile | null): HTMLElement[] {
    const { card } = this;
    if (!card) return cardShelves(p, this.pick, { open: (id) => this.lookAt(id), changed: () => this.render() });
    return [
      cardPage(p, card, this.raised === card, {
        open: (id) => this.lookAt(id),
        craft: () => void this.run('craft', { card }).then((ok) => ok && this.raise(card, 'set')),
        level: () => void this.run('level', { card }).then((ok) => ok && this.raise(card, 'salary')),
        play: (on) => void this.run('equip', { loadout: on ? loadoutFor(card) : { hero: null } }),
      }),
    ];
  }

  /** Shows a card in a burst of light: it is new, or a level higher. */
  private raise(id: CardId, cue: Parameters<typeof sound.play>[0]): void {
    sound.play(cue);
    this.raised = id;
    this.render();
    this.raised = null;
  }

  /** Opens the page of one card, or goes back to the shelves. */
  private lookAt(id: CardId | null): void {
    const from = this.card;
    if (!from) this.listTop = this.body.scrollTop;
    this.card = id;
    this.render();
    this.body.scrollTop = id ? 0 : this.listTop;
    if (!id && from) this.body.querySelector<HTMLElement>(`[data-card="${from}"]`)?.focus({ preventScroll: true });
    else if (id) this.body.querySelector<HTMLElement>('.thumbs [aria-current]')?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- dice

  private diceTab(p: Profile | null): HTMLElement[] {
    const dice = shelf(p);
    if (this.die && dice.includes(this.die)) return [this.dieDetail(p, this.die, dice)];
    const has = (die: DieId) => (p ? p.dice.includes(die) : die === 'ivory');
    const used = p?.loadout.die ?? 'ivory';
    const price = (die: DieForSale) => el('span', { class: ['slot__state', 'is-price', !!p && p.coins < DIE_PRICE[die] && 'is-dear'] }, coin(), el('span', { class: 'num' }, amount(DIE_PRICE[die])));
    const all = shelfOf(this.dicePick, {
      title: say('Dice'),
      art: ICON.die,
      all: dice,
      grade: (die) => DIE_GRADE[die],
      mine: has,
      count: (mine, of) => say`${mine} of ${of} dice`,
      slot: (die, i) => slot({ 'data-die': die }, i, dieCard(die), used === die ? 'used' : has(die) ? 'mine' : price(die as DieForSale), () => void loadDieArt(die), () => this.look(die)),
    });
    return [picks(this.dicePick, () => this.render()), ...(all ? [all] : [])];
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
