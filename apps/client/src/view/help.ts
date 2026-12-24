import { ECONOMY } from '@dicenasty/engine';
import { money } from '../format';
import { el } from './dom';
import { say } from '../i18n';

const STEPS: [string, string, string][] = [
  ['🎲', say('Roll and sail'), say('Roll two dice and hop around 32 tiles. Doubles roll again, but three in a row strands you on the island.')],
  ['🏠', say('Buy and build'), say('Land on a free country to buy it, then build House → Villa → Hotel. Each lap past START unlocks one more level, and a Landmark tops a Hotel you visit again.')],
  ['💸', say('Rent and takeovers'), say('Rivals who land on your country pay rent, doubled if you own its whole colour group. After paying rent you may take over a rival\'s country for 1.5× its cost. Landmarks are safe. A rent that ruins someone hands all their places to the owner.')],
  ['🗿', say('Wonders'), say('A Wonder rises on the board when someone buys it, and nobody can take it over. With every Wonder you add, all of yours grow and charge more rent. Four make a Tourism Monopoly, and you win.')],
  ['🎴', say('Fortune and world events'), say('Fortune tiles draw a card: cash, shields, a Trade Deal to buy a rival\'s country at cost, a Typhoon to knock down a rival\'s building and more. From round 3, a world event such as Tourist Season or Market Crash changes the rules for 3 rounds.')],
  ['🃏', say('Cards and dice'), say('Play to earn coins, then open packs or buy dice. A card adds luck to the character you play, a die has an ability of its own, and a hero brings their own piece. Abilities can be switched off for a Classic match.')],
  ['🎒', say('Explorer skills'), say('Corgi earns a bonus at START, Cat aims dice better, Penguin never pays Tax and escapes the island fast, Turtle pays 10% less rent. Turn them off on the start screen.')],
  ['🤝', say('Duo (2 vs 2)'), say("Partners stay free at each other's places, can build there, and share colour sets, Wonders and the win. Once a match a partner covers what you can't pay. If you go bankrupt, your partner plays on for both of you.")],
  ['🏆', say('How to win'), say('Bankrupt every rival, own three colour groups, every country on one side of the board, or all four Wonders. A crown marks any tile that would win someone the match. Otherwise the richest player after 25 rounds wins.')],
];

/** The rules on one postcard, opened from the home screen or the menu. */
export function showHelp(): void {
  document.querySelector('.modal--help')?.remove();
  const close = el('button', { class: 'btn', type: 'button' }, say('GOT IT'));
  const modal = el(
    'div',
    { class: 'modal modal--help' },
    el(
      'div',
      { class: 'postcard help', role: 'dialog', 'aria-modal': 'true', 'aria-label': say('How to play') },
      el('div', { class: 'ribbon' }, say('How to play')),
      el(
        'ol',
        { class: 'help__steps' },
        ...STEPS.map(([icon, title, text]) => el('li', {}, el('span', { class: 'help__icon', 'aria-hidden': 'true' }, icon), el('div', {}, el('b', {}, title), el('p', {}, text)))),
      ),
      el('p', { class: 'help__tip' }, say`Tip: hold ROLL (or Space) and let go over ODD or EVEN to nudge the dice. Passing START pays ${money(ECONOMY.salary)}. Tips for first-timers can be switched back on in the menu.`),
      el('div', { class: 'postcard__actions' }, close),
    ),
  );
  const shut = () => modal.remove();
  close.addEventListener('click', shut);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) shut();
  });
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') shut();
  });
  document.body.append(modal);
  close.focus();
}
