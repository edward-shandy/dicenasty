export type FortuneCardId =
  | 'TAX_REFUND'
  | 'BONUS_SALARY'
  | 'TRAVEL_TICKET'
  | 'STORM'
  | 'SHIELD'
  | 'FREE_UPGRADE'
  | 'DONATION';

export const FORTUNE_AMOUNTS = {
  TAX_REFUND: 1_500,
  DONATION: 1_000,
} as const;

/** Each entry is one card in the deck, so duplicates make a card more common. */
export const FORTUNE_DECK: readonly FortuneCardId[] = [
  'TAX_REFUND',
  'TAX_REFUND',
  'BONUS_SALARY',
  'TRAVEL_TICKET',
  'STORM',
  'SHIELD',
  'SHIELD',
  'FREE_UPGRADE',
  'FREE_UPGRADE',
  'DONATION',
];

export const FORTUNE_TEXT: Readonly<Record<FortuneCardId, { title: string; text: string }>> = {
  TAX_REFUND: { title: 'Tax Refund', text: `Collect $${FORTUNE_AMOUNTS.TAX_REFUND.toLocaleString('en-US')}.` },
  BONUS_SALARY: { title: 'Bonus Salary', text: 'Collect your START salary.' },
  TRAVEL_TICKET: { title: 'Travel Ticket', text: 'Go to Jet Travel. Next turn, fly anywhere.' },
  STORM: { title: 'Storm', text: 'Your ship is wrecked. Go to Stranded Island.' },
  SHIELD: { title: 'Shield', text: 'Blocks the next takeover of one of your countries.' },
  FREE_UPGRADE: { title: 'Free Upgrade', text: 'Upgrade one of your countries by one level for free (up to Hotel).' },
  DONATION: { title: 'Donation', text: `Donate $${FORTUNE_AMOUNTS.DONATION.toLocaleString('en-US')} to charity.` },
};
