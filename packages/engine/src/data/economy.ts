/** Every tunable number of the game lives here; balance with `npm run sim`. */
export const ECONOMY = {
  startingCash: 20_000,
  /** Extra starting cash per seat after the first, to offset first-mover advantage. */
  seatCashBonus: 2_000,
  /** The same in 2v2, per seat: partners play seats 1 and 3, or 2 and 4. */
  teamSeatCash: [0, 2_000, 2_000, 3_000],
  salary: 1_500,
  bail: 1_000,
  maxRounds: 25,
  /** Tax tile charges this share of the player's property value. */
  taxRate: 0.1,
  /** Forced sales during bankruptcy return this share of what was invested. */
  sellRate: 0.5,
  takeoverMultiplier: 1.5,
  /** Rent multiplier when the owner holds the whole colour group. */
  groupRentMultiplier: 2,
  festivalMaxStacks: 3,
  /** Cost to reach each level from the one below, as a share of the land price. */
  buildCostRate: [0, 0.5, 0.75, 1, 1.5],
  /** Rent at each level, as a share of the land price. */
  rentRate: [0.5, 1.5, 2.7, 4.2, 6],
  /** Wonder rent, indexed by how many Wonders the owner holds. */
  wonderRent: [0, 1_000, 2_500, 5_000, 10_000],
  /** Chance to re-roll once when an aimed roll misses the chosen parity. */
  gaugeRerollChance: 0.5,
  /** Highest level a property can reach on purchase; Landmark needs a later visit. */
  maxBuyLevel: 3,
  /** Highest level buildable before the first lap; each lap unlocks one more. */
  firstLapMaxLevel: 1,
  landmarkLevel: 4,
} as const;
