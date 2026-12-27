# Dicenasty

> Roll the dice. Rule the board.

An online 2–4 player property-trading board game, everyone for themselves or 2 vs 2. Players roll dice around a world map of countries, buy them, build them up to landmarks, take over rivals' countries and race for one of four win conditions.

Mechanically it is inspired by mobile "get rich" style board games. Every name, character, board layout and piece of art here is original, so no names, art or screenshots from other games go into this repo.

![Buy popup concept](docs/concept/buy-popup.webp)

## Board

32 tiles: 4 corners, 20 countries in 8 colour groups, 4 Wonders, 3 Fortune Cards and 1 Tax tile. Prices rise as you go round the board, and **Indonesia is the most expensive tile**, right before START. The layout lives in one data file (`packages/engine/src/data/board.ts`), so it is easy to change.

| # | Tile | Type / group |
|---|---|---|
| 0 | **START** | Corner: collect salary when passing |
| 1 | Vietnam | G1 |
| 2 | Philippines | G1 |
| 3 | Fortune Card | Special |
| 4 | India | G2 |
| 5 | Pyramids of Giza | Wonder |
| 6 | Turkey | G2 |
| 7 | Mexico | G2 |
| 8 | **Stranded Island** | Corner: stuck up to 3 turns (roll a double or pay to leave) |
| 9 | Brazil | G3 |
| 10 | Argentina | G3 |
| 11 | Fortune Card | Special |
| 12 | Machu Picchu | Wonder |
| 13 | South Africa | G4 |
| 14 | Spain | G4 |
| 15 | Italy | G4 |
| 16 | **Grand Festival** | Corner: pick one of your countries, its rent is doubled (stacks) |
| 17 | Netherlands | G5 |
| 18 | Switzerland | G5 |
| 19 | Fortune Card | Special |
| 20 | Great Wall | Wonder |
| 21 | Germany | G6 |
| 22 | France | G6 |
| 23 | United Kingdom | G6 |
| 24 | **Jet Travel** | Corner: next turn, fly to any tile |
| 25 | South Korea | G7 |
| 26 | Japan | G7 |
| 27 | Moai Statues | Wonder |
| 28 | Tax | Special: pay 10% of your property value |
| 29 | Australia | G8 |
| 30 | United States | G8 |
| 31 | Indonesia | G8 (most expensive) |

Land prices run from $1,000 (Vietnam) to $4,400 (Indonesia), and Wonders cost $3,000 flat. Players start with $20,000, plus $2,000 per seat after the first to offset the first-mover advantage. Passing START pays $1,500. Every number lives in [`economy.ts`](packages/engine/src/data/economy.ts).

## Rules

- **Turn:** roll 2 dice and move. Rolling a double gives another roll, and 3 doubles in a row sends you to Stranded Island.
- **Dice gauge:** hold the Roll button and release inside the "even" or "odd" zone to slightly raise the odds of that result. It is a small skill element, not a guarantee.
- **Build ladder (countries):** Land → House → Villa → Hotel → **Landmark**. You can buy a country and build on it in the same popup.
- **Building permits:** before your first lap you can build up to a House, and each lap past START unlocks one more level, up to Hotel. A Landmark needs a later visit to your own Hotel. Landmarks can't be taken over.
- **Rent:** land price × level rate (0.5× land … 6× landmark) × 2 if you own the whole colour group × 2 per Festival stack.
- **Takeover:** after paying rent on a rival's country (not a Landmark), you may force-buy it for 1.5× what they invested. If your laps allow it, you can build on it right away.
- **Wonders:** buy only, no building, and they can't be taken over. Rent grows with how many Wonders the owner holds ($1,000 → $10,000).
- **Fortune Cards:** a 20-card deck of 14 kinds (see *Twists*). It reshuffles when it runs out.
- **Bankruptcy:** if you can't pay, your cheapest properties are sold automatically at 50% of what you invested. If even selling everything wouldn't cover it, you're out: the player you owe still gets the whole amount, with the bank adding what you haven't got, and takes over your places as they stand. What you owe the bank (tax, cards) is paid by selling only.

### Win conditions

1. **Last tycoon standing:** every rival is bankrupt.
2. **Triple Crown:** own 3 complete colour groups.
3. **Side Sweep:** own every country on one side of the board. The Wonder there doesn't count.
4. **Wonder Collector:** own all 4 Wonders.
5. **Richest:** if none of these happen within 25 rounds, the player with the highest net worth (cash plus invested value) wins.

**One step away:** when a player or team is one tile from winning, everyone is told how, the card shows *1 TO WIN* and a crown hangs over the tile until it is over. Buying, taking over and flying all say when a tile wins the match or stops a rival.

### 2 vs 2

Four seats, partners across the table: seats 1 and 3 (☀️ Team Sun) against 2 and 4 (🌙 Team Moon), so the teams take turns. The start screen and the online lobby switch between *Solo* and *Duo*; seats can be swapped to choose who plays with whom. Everything not listed here works as in Solo.

- **Own money, own countries.** Partners keep separate cash and pay for their own buildings.
- **Free stay:** landing on your partner's country costs nothing. You may pay for its next building right away, and it stays theirs.
- **Shared sets:** colour groups, Wonder rent and the ownership wins (Triple Crown, Side Sweep, Wonder Collector) count what the team holds together.
- **Festivals** can be hosted in a partner's country too. Takeovers, Trade Deals and Typhoons only ever hit the other team.
- **Lifeline:** once per player and match, a partner who can afford it pays what you are short before your properties are sold.
- **Bankrupt** players are out, and their partner plays on. A team loses when both are bankrupt. After 25 rounds the richer team wins.

In the engine it is `config.teams`; `allied`, `sideOf` and `heldBySide` in `rules.ts` answer who belongs together. In a free-for-all everyone is their own side, so both modes run the same code.

### Twists

Both world events and abilities are on by default. Local games can turn either off on the start screen (remembered per browser). Online, the host can pick *Classic*, which turns off every ability: explorer skills, cards and dice. The looks stay. In the engine they are `config.events` and `config.skills`, and the classic-rules tests turn them off.

**Fortune Cards** (`packages/engine/src/data/fortune.ts`, ×2 means two copies in the deck):

| Card | Effect |
|---|---|
| Tax Refund ×2 / Donation | +$1,500 / −$1,000 |
| Bonus Salary | Collect the START salary (no lap counted) |
| Travel Ticket / Storm | Go to Jet Travel / Stranded Island |
| Shield ×2 | Blocks the next takeover or Trade Deal on one of your countries |
| Free Upgrade ×2 | One of your countries goes up a level, up to Hotel |
| **Trade Deal ×2** | Buy a rival's country in a colour group you already have a country in, for what they invested (no 1.5× markup, Landmarks excluded). The fastest way to finish a set |
| **Typhoon** | A rival's country loses one building level (Landmarks are safe) |
| **Birthday Party** | Every other player gives you $500 |
| **Tailwind** | Sail 3 tiles ahead and land there |
| **Homeward Bound** | Go to START, collect salary and count a lap |
| **Travel Insurance** | Your next rent is waived (stackable; shown as 🧳 on your card) |
| **Street Festival** | Host a Grand Festival in one of your countries |

**World events** (`data/world.ts`): one is drawn at the start of rounds 3, 8, 13, 18 and 23 and lasts 3 rounds (the last one runs to the end). A popup announces it, and a banner under the prompt shows it until it ends. Online clients never see the upcoming order: the room strips both decks from the state it sends.

| Event | Effect |
|---|---|
| Tourist Season | Rent ×2 in one random colour group |
| Gold Rush | START salary ×2 |
| Construction Boom | Buildings cost 40% less (land price unchanged) |
| Market Crash | Takeovers cost what the owner invested, without the 1.5× markup |
| Wonder Week | Wonder rent ×2 |

**Explorer skills** (`SKILL_OF` in `data/world.ts`): a badge on each player's avatar, with the full text on hover.

| Token | Skill | Effect |
|---|---|---|
| Corgi | Homecoming | +$600 every lap past START |
| Cat | Sharp Eye | A missed ODD / EVEN aim re-rolls 75% of the time instead of 50% |
| Penguin | Icebreaker | Never pays Tax; stranded 1 turn instead of 3, with free bail |
| Turtle | Thick Shell | Pays 10% less rent |

### Cards, dice and coins (M9)

Numbers and texts live in `packages/engine/src/data/gear.ts` (abilities) and `packages/room/src/profile.ts` (coins, prices, odds).

**Coins** come only from playing and nothing costs real money: online win 150, online without a win 60 (10 paid matches a day), against bots 20 (5 a day), and 100 more for the first win of the day. Days start at midnight UTC.

**Explorer Pack**, 300 coins, one card: Rare 75%, Epic 20%, Legend 4%, Mythic 1%, with a Mythic within 80 packs at the latest. A card you already have turns into 5 / 20 / 100 / 400 shards, and 30 / 120 / 500 / 2,000 shards buy the card you want.

**Experience and levels** (`EXP` and `levelOf` in `profile.ts`): every finished match brings EXP. Levels show in the hub beside the name and fill up on the result screen; they bring rewards, never an edge in a match.

| Match | EXP |
|---|---|
| Online, won | 100 |
| Online, not won | 50 |
| Against bots, won | 30 |
| Against bots, not won | 20 |

- Level 2 takes 100 EXP and every level after it 25 more than the one before: level 10 is 1,800 EXP in all, level 30 is 13,050.
- Each new level pays 100 coins, and every fifth one an Explorer Pack, which opens before any coins are spent.
- Online matches bring EXP even after the ten that pay coins; against bots both stop after five a day.
- Only the EXP is stored, not the level. When the curve or the amounts change, make sure nobody's level goes down.

**Cards.** The four explorers come as Rare, Epic and Legend, and *Use it* on a card's page picks the one you play: you sit as that explorer, with that card. Until you pick one it is your best. When two people in a room want the same explorer the earlier seat gets it, and the other plays another one with their best card of it. Heroes are Mythic: you bring one instead of the seat's explorer, with a piece of their own, and keep the seat's colour. The skill is the same in every grade; the luck is ⅓, ⅔ or all of the number below. Without a card there is a skill but no luck.

**Card levels** (`cardLevel`, `levelPrice` and `levelUp` in `profile.ts`, `luckChance` in `gear.ts`): every card you own starts at level 1 and goes up to 10, for coins. Only the luck grows, in even steps up to a third more at level 10; the skill stays the same, and a better grade always beats a lower one at the top level.

| Grade | Next level costs | Level 1 to 10 |
|---|---|---|
| Rare | 20 × current level | 900 |
| Epic | 40 × current level | 1,800 |
| Legend | 80 × current level | 3,600 |
| Mythic | 150 × current level | 6,750 |

| Character | Skill | Luck (full strength) |
|---|---|---|
| Corgi, *Raja Corgi* | Homecoming | Royal Payday, 20%: START pays twice |
| Cat, *Fortune Cat* | Sharp Eye | Lucky Paw, 50%: a Fortune Card also pays $1,500 |
| Penguin, *Frost King* | Icebreaker | Slip Away, 8%: no rent |
| Turtle, *Magma Guardian* | Thick Shell | Magma Armor, 35%: a takeover of your country fails |
| **Hana** (Mythic) | Swift Blade: takeovers cost 20% less | Petal Guard, 15%: rent is halved |
| **Captain Kai** (Mythic) | Sea Trade: Wonders cost 50% less | Treasure Tide, 20%: $700 found after a roll |
| **Sari** (Mythic) | Grand Stage: buildings cost 20% less | Encore, 35%: an upgrade is free |
| **Raka** (Mythic) | Dragon Toll: collects 10% more rent | Eruption, 12%: rent ×1.5 |

**Dice** (each player's own dice are thrown on everyone's screen):

| Die | Coins | Ability | A roll turns into a double |
|---|---|---|---|
| Ivory | free | | |
| Jade | 800 | A missed ODD / EVEN aim re-rolls 10% more often | 1% |
| Ice | 1,500 | Half bail | 2% |
| Lava | 3,000 | Every double pays $200 | 3% |
| **Sakura Bloom** | 8,000 | Every double pays $300, and half bail | 4% |
| **Genesis** | 20,000 | Every double pays $400, and three doubles in a row no longer strand you | 5% |
| **Dynasty Star** | not for sale | Every double pays $1,000, three in a row never strand you, bail is free, and a missed ODD / EVEN aim re-rolls 25% more often. Only the game master has it | 12% |

Every throw is real physics, worked out before it is shown and then turned so that the rolled numbers land on top (`three/tumble.ts`). The dearer the die, the grander its throw: trail, waves, emblem and landing are written down per die in `three/throwlooks.ts`.

## Popups (landing flow)

Every landing opens a centred card over the board in the style of the concept art: cream panel with gold trim, a country illustration, a name ribbon with the flag, a price line, a teal primary button and a red secondary button.

| Landed on | Popup | Buttons |
|---|---|---|
| Unowned country | Country art + flag + **"Buy Indonesia for $4,400?"** + level picker (Land / +House / +Villa / +Hotel, with the total price) | **Buy** / **Pass** |
| Your own country | "Upgrade Japan?" + next level and cost (Landmark only after Hotel) | **Build** / **Skip** |
| Rival's country | "Pay rent $X to Penguin" | **Pay** (sell-assets flow if broke) |
| ↳ after paying (not a Landmark) | "Take over France for $Y?" | **Take over** / **Pass** |
| Unowned Wonder | Wonder art + "Buy Great Wall for $3,000?" | **Buy** / **Pass** |
| Fortune Card | Card flip + effect text | **OK** |
| Your partner's country (2 vs 2) | "Free stay" + the next level, which you may pay for | **Build** / **Skip** |
| Stranded Island (your turn there) | Castaway picture + turns so far and left | **Roll for doubles** (1 in 6) / **Pay bail** |
| Jet Travel (next turn) | Boarding pass + the four most tempting places to fly to, and why | tap a place / **Pick on the board** / **Roll instead** |
| Grand Festival | Your team's countries with their rent now and after, best one chosen | **Throw the party** / **Skip** |

Whenever tiles are picked on the board (Jet Travel, a free upgrade, Trade Deal, Typhoon), the view zooms out, the other tiles dim, and an arrow bounces over each tile on offer. A click picks at once. A finger first names the tile it hit, and a second tap or the button settles it; a near miss counts for the closest tile on offer.

Landing on a corner also sends its picture across the screen with who it happened to, for everyone at the table. Tapping a corner on the board tells what it does and who it touches right now (laps, castaways, running festivals, waiting passengers).

A match ends on a full-screen result: **Victory** with the winners on a podium, **Defeat** with your own explorer in the rain, or simply the winner's name when several people share the screen. Beside it are the reason, everyone's standing and up to three awards from the match (top landlord, biggest bill, raider, builder, globetrotter). Going bankrupt while others play on shows a smaller card that lets you keep watching.

Online, *PLAY AGAIN* means "I'm ready": the button counts who is, ready players are ticked in the standings, and the next match starts when everyone is, or 20 s after the first (`REMATCH_MS`; people who said nothing start on auto). The host can take everyone back to the room instead (*TO ROOM*). *TO LOBBY* leaves the match and its room for the player's own lobby, the hub; it is there after matches on one device too.

Each popup has a turn timer (e.g. 15s, after which Pass is picked automatically). The server only accepts the choice from the player whose turn it is.

## Art direction (from the concept)

- A toy-like cartoon world with realistic materials and water. The board floats in open sea next to one large, detailed island, and each match has its own world (Nusantara, Sakura Bay, Olive Coast, the Alps or the volcano) and its own hour: day, sunset or night.
- Tiles are cream with a coloured group strip and bold, slightly rotated name + price labels.
- Chibi animal explorer tokens (corgi, cat, penguin, turtle) on gold bases.
- HUD: player avatars with cash pills on the left, a **YOUR TURN** ribbon, and logo + stats/settings/help icons at the top.
- Flags come from SVG ([`flag-icons`](https://github.com/lipis/flag-icons), MIT), **not emoji**, because Windows doesn't render flag emoji.
- Every country and Wonder has its own landmark picture, shown in the Buy and Detail popups. All 24 are 3D renders made in Blender (`apps/client/src/assets/landmarks`, each under 160 kB, with a small copy that stands in while it loads).

## Tech stack

```
dicenasty/
├─ packages/engine/   # rules: pure TS reducer(state, action) → state, seeded RNG, board data, Vitest
├─ packages/room/     # online room logic + wire protocol (lobby, seats, timers, autopilot), free of server APIs
├─ apps/client/       # Vite + TS; Three.js board (2D DOM fallback), popups/HUD as HTML/CSS
├─ apps/server/       # Cloudflare Worker + one Durable Object per room (server-authoritative, owns the RNG)
├─ e2e/               # Playwright: 2–4 browser contexts playing one game
└─ docs/concept/      # concept art
```

- The client and server run the same engine code. The client only sends intents (`ROLL`, `BUY`, `PASS`, `TAKEOVER`, …) and renders the state it receives.
- Popups are driven by `state.pending` (`{ type: 'BUY' | 'UPGRADE' | 'TAKEOVER' | …, playerId, … }`), so the same popup logic works for bots and for tests. The server adds the deadline and calls `defaultAction()` when it expires.

## Development

Needs Node 20+.

```bash
npm install
npm run dev         # client at http://localhost:5520 (hotseat works on its own)
npm run dev:server  # room server (wrangler dev) at http://localhost:8787, needed for Online
npm test            # engine, room and client unit tests, full-game simulations
npm run typecheck
npm run build -w @dicenasty/client # static build in apps/client/dist
npm run sim         # balance report: 1000 bot games, 4 normal bots
npm run sim -- 2000 2   # 2000 games, 2 players
npm run sim -- 800 4 hard,easy,easy,easy   # mixed levels rotate seats each game and report wins per level
npm run sim -- 2000 4 normal teams      # 2 vs 2
npm run sim -- 4000 4 normal gear=legend+star   # one seat (rotating) brings gear: rare, epic, legend, a hero (hana, kai, sari, raka), and/or a die
npx tsx packages/engine/scripts/tune.ts '[{}, {"reserveScale":0.3}]' 400   # grid-search BOT_TUNING against easy bots
```

### Engine (`packages/engine`)

A pure, deterministic rules engine. The state is plain JSON, and all randomness comes from a seeded RNG stored inside the state, so the same seed and the same actions always replay the same game.

```ts
import { createGame, step, legalActions, botAction } from '@dicenasty/engine';

let game = createGame({ seed: 42, players: [{ id: 'a', name: 'Ed', token: 'corgi' }, { id: 'b', name: 'Bot', token: 'cat' }] });
game.pending;           // { type: 'ROLL', playerId: 'a' }  -> what the UI should show
game = step(game, { type: 'ROLL', playerId: 'a' });
game.pending;           // e.g. { type: 'BUY', tile: 31, options: [{ level: 0, cost: 4400 }, ...] }  -> Buy/Pass popup
game.events;            // what just happened, for animations: ROLLED, MOVED, SALARY, ...
legalActions(game);     // every valid choice; step() throws RuleError on anything else
```

| File | What's inside |
|---|---|
| `src/data/board.ts` | The 32 tiles, colour groups and board sides |
| `src/data/economy.ts` | Every tunable number (prices, rent, salary, limits) |
| `src/data/fortune.ts` | Fortune deck and card texts |
| `src/data/world.ts` | World events and explorer skills: decks, numbers and texts |
| `src/data/gear.ts` | Heroes, card grades, luck and dice: every number and text |
| `src/rules.ts` | Pure calculators: costs, rent, takeover price, build options, win checks |
| `src/engine.ts` | `createGame`, `step`, `legalActions`, `defaultAction` (used on timeouts) |
| `src/bot.ts` | Bots at three levels (see *Bots* below); `BOT_TUNING` holds the knobs `scripts/tune.ts` searches |
| `scripts/sim.ts` / `tune.ts` | Balance report, and a grid search over the bot's tuning |
| `scripts/tokens.ts` / `seats.ts` | Skill balance (tokens rotated through the seats, skills off vs on) and seat fairness per rule set (skills / events on and off) |

### Client (`apps/client`)

Plain TypeScript and DOM, built with Vite, with no framework. The board is a Three.js scene by default; HUD and popups are HTML/CSS laid over it. Both boards implement `BoardRenderer` (`src/view/renderer.ts`), so `Game` never knows which one it drives. The 2D board is used with `?view=2d` or when the browser has no WebGL2.

| File | What's inside |
|---|---|
| `src/game.ts` | Hotseat controller: calls `step()`, plays each event as an animation, shows the popup that `state.pending` asks for, and runs bot seats |
| `src/three/board3d.ts` | 3D board: camera fit around the HUD, tiles, buildings, tokens, 3D dice, coins/confetti/flash, raycast tile picking |
| `src/three/release.ts` | Frees everything a finished board drew. Models and materials are shared by all matches and would otherwise keep every old board in memory |
| `src/three/layout.ts` | Tile rectangles in world units (same ring as the 2D grid) |
| `src/three/textures.ts` | Canvas textures: tile faces (flag, name, price, owner tint), emoji sprites, and where a die's pips sit |
| `src/three/loader.ts` | The one GLB loader: meshopt decoding and versioned model addresses |
| `src/three/stages.ts` | The order in which a match's models are downloaded |
| `src/three/downloads.ts` | Bytes received so far, for the loading screen |
| `src/three/kit.ts` | Loads the building and Wonder models once, joins their parts into one mesh per material, fits them to a size, and repaints suburban roofs in the owner's colour |
| `src/three/models.ts` | Buildings per level, wonders, tokens (hand-built fallbacks if a model fails to load) |
| `src/three/dice.ts` | The seven dice in 3D and their jewelled frames; what their throws stir up, and what they do while they wait, is in `throwlooks.ts` and `show.ts` |
| `src/three/dieskin.ts` | What each die is made of: painted faces with relief, an inside that moves when the die turns (`INSIDE`, in GLSL), reflections and a gleam that crosses it |
| `src/three/brush.ts` | Canvas brushes the dice and emblems share: clouds, blossoms, petals, crowns |
| `src/three/diestage.ts` / `src/view/livedie.ts` | The turning dice in the shop: one WebGL context draws into every canvas on screen. Still pictures on Low graphics, with reduced motion, and where it would be too slow |
| `src/three/hero.ts` | The heroes' pieces: their models, painted shading and outline, and the clips for standing, hopping, winning and being sad |
| `src/three/water.ts` | The sea: swell that bends, steepens and breaks over a baked sea bed, short waves from a wind spectrum rendered into two textures, light absorbed with depth, caustics, foam, sun glints and boat wakes; also the lagoon inside the board. `waveHeight()` is the same swell in JS |
| `src/three/theme.ts` | The five worlds and three hours of the day, and `themeFor(seed)` / `moodFor(seed)`, which pick the ones a match gets |
| `src/three/lights.ts` | Lamps after dark: finds the windows, lanterns and lava on the islands, bakes the light they throw on the ground and the sea, and draws their halos, the fireflies and the floating lanterns |
| `src/three/world.ts` | Everything around the board: loads one theme's islands and the shared props, lays them out for wide and upright screens, and animates clouds, balloons, gulls, dolphins, the plane, cable cars and the volcano's smoke |
| `src/three/marks.ts` | Light on the board: the tile a roll leads to, the edge of full colour sets, the arrows over tiles a player may pick, and beams that shoot up from a tile |
| `src/three/labels.ts` | Screen-space HTML tile labels (crisp text over the 3D board) |
| `src/three/corners.ts` / `cornerFaces.ts` | What stands on the four corner tiles and moves there (Ferris wheel, balloons, campfire, radar, the jet that carries a token away), and the painted faces under them |
| `src/three/sailing.ts` | Boats that steer: wander between sea spots, low-passed steering and a proportional rudder (no left-right wobble), slow in tight turns, avoid islands/board/each other (plus a hard keep-out so hulls never touch land), ride the waves with inertia and leave a Kelvin wake |
| `src/view/board.ts` | 2D fallback: 9×9 board grid, tile rendering, token walk/fly animations |
| `src/view/popup.ts` | Postcard popups: Buy, Upgrade, Takeover, Stranded, Jet Travel, Grand Festival, Fortune, and a tile Detail card (any tile, clicked outside a picking step: landmark, rent/cost table, owner, or what a special tile does). A landmark picture is preloaded while the player is still walking; its labels stand above it on narrow screens, and on low screens the picture stands beside the facts |
| `src/view/corners.ts` | The insides of the four corners' popups (boarding pass, festival hosts, castaway's days) and the banner for landing on one |
| `src/view/feelings.ts` / `emotes.ts` | How each event makes the explorers look on their cards, and the faces players send online |
| `src/view/card.ts` / `shop.ts` | The cards themselves (one size and one gold frame for every grade and for the dice, with the foil shine), and the shop: packs, collection, dice and the recovery code. The dice have a list, and a page for each die with its painting, abilities and price |
| `src/view/shelf.ts` / `cards.ts` / `price.ts` | The shelves with their filters that cards and dice share; the page of each card with its level, abilities and story over a painting of its home; and the price button |
| `src/view/luck.ts` | The ribbon that crosses the screen when luck strikes |
| `src/net/profile.ts` | This browser's wallet: its recovery code and the last profile the server sent |
| `src/net/google.ts`, `src/view/account.ts` | The way to Google's sign-in page and back, and the notes and buttons around it |
| `src/view/reach.ts` | Who is one tile from winning: the alarm, the crowns over tiles, and what a purchase would decide |
| `src/view/results.ts` / `tally.ts` | The result screen and the knocked-out card; `Tally` follows the events of a match for the awards |
| `src/view/teams.ts` | 2 vs 2: names, badges and the bar that weighs both teams |
| `src/view/home.ts` | Title screen: the crew's boat in front of an island, the game's name, START, and Google sign-in while nothing is saved yet. Guests go straight in |
| `src/view/hub.ts` | The hub between matches: before a town by the sea, the player's character (the hero or companion card in use) and die, their level, coins and shards, Shop / Cards / Dice, PLAY and ONLINE. Its styles measure in `--u`, one pixel of the 1672 × 941 design, so everything grows and shrinks together. Leaving a match or a room comes back here. The waiting room's *Lobby* button opens it with the seat kept: the corner then shows the room's code, who is in it and the microphone, and *TO ROOM*; when the host starts, the match fetches the player from here |
| `src/view/menu.ts` / `help.ts` | Edge controls (menu and auto play in a game; menu, mute and full screen elsewhere) mounted on `body` so they survive screen changes, the menu card (all sound, music, sound effects, tips, ping & FPS, zoom slider, full screen, how to play, leave) and the rules card |
| `src/view/pulse.ts` | The small readout by the edge controls: ping in an online room, frames per second over a 3D board. On by default, switched off in the menu |
| `src/view/fullscreen.ts` | Full screen toggle, the iPhone Add to Home Screen card, and the double-tap / pinch page-zoom guard |
| `src/view/tips.ts` | One-time tips for first games (see *Phones, tips and sharing*) |
| `scripts/make_icons.mjs` | Draws the app icons and `favicon.ico` in pure Node (`node apps/client/scripts/make_icons.mjs`) |
| `src/audio/sound.ts` / `ambience.ts` | Web Audio music, effects and the sound of the sea and shore, no audio files (see Sound below) |
| `src/view/landmarks.ts` | The landmark list (`LANDMARKS`), `landmarkUrl(id, small)` and `preloadLandmark(id)` |
| `src/view/auto.ts` | Auto play for someone who walked away: the idle clock, the warning and the "I'm back" card |
| `src/view/moments.ts` | What the board announces: the landing marker, money rising from a tile, a colour set completed or broken |
| `src/view/dice.ts` | Dice and the roll control: a round gold arcade button in a half-moon SVG dial whose track is a 12-level rainbow (red far left to violet far right), with ODD (left, pink) and EVEN (right, teal) zones on it: each zone has an underline arc, white end bars and an upright pill badge on the outer ring, drawn above the needle so it is never hidden. Tap to roll; hold and a marker sweeps the dial while the levels light up to it like a power meter, and letting go while it is in a zone (its badge turns gold and grows) aims the roll. `--u` scales the whole control |
| `src/view/wordmark.ts` | The crowned *Dicenasty* wordmark: each letter is an ink outline layer under a gold gradient layer, tilted and bounced off the baseline |
| `src/view/hud.ts` | Player name cards (avatar, cash, net worth, owned countries as group-coloured pips, shield/stranded/jet chips, TURN badge) |
| `src/view/crew.ts` / `setup.ts` / `lobby.ts` | The page the start screen and the online lobby share: the coming island as backdrop and one card per explorer with a 3D portrait; the start screen adds seats (human, bot, off), bot level and rules, the lobby the room code and who has joined |
| `src/format.ts` | Money format, colours (saturated group colours, one colour per Wonder, card tints for special tiles), icons and log text |

URL parameters for testing: `?seed=123` replays the same dice, `?speed=4` speeds up every animation (bot-only games are fun to watch at 10), and `?view=2d` forces the flat board. In dev, the running game is on `window.dicenasty`. Also in dev only, `?theme=nusantara|sakura|mediterranean|alpine|volcano` picks the world and `?mood=day|sunset|night` the hour.

Notes:

- Flags are the 20 SVGs we use from `flag-icons`, imported one by one in `src/view/flags.ts` (the package CSS would ship every country). Vite inlines small SVGs as data URIs, so CSS must quote them: `url("…")`.
- Three.js is code-split: it downloads for a 3D game only, so the home screen and 2D board stay ≈20 kB. The setup screen and the lobby start the download early (`warmUp` in `main.ts`). A match loads one theme: 1.8 to 2.1 MB of models in all. The board frame's file holds one side only, which `buildBoard` turns four times.
- **Models download in order of importance** (`src/three/stages.ts`): the shape of the land, then what the opening shot shows (board, Wonders, main island), then buildings, islets, boats and birds. The match starts after the second group. On a slow connection it starts without it, after `PATIENCE_MS` (or up to half as long again when the rest is nearly here; much sooner online, where the turn clock is running). Whatever comes later fills its place through `prop()` in `world.ts`: islands rise from the sea, small things pop up, and hand-built stand-ins give way to the real Wonders and buildings. If the 3D code itself can't be downloaded, the match is played on the 2D board.
- **Loading screen** (`src/view/voyage.ts`): shows before every match, for at least 3.6 s (2 s online, where others are waiting), also when everything is already downloaded. The bar follows real bytes but never runs ahead of a steady pace (`pace` and `advance`), so it always fills gradually, and the match opens once it has reached 100%. The scene is a Blender render of the theme's own island, one picture for wide screens and one for tall ones, with the boat and its crew as a second layer so it can rock on the waves. After changing an island, make them again with `tools/blender/voyage/build.sh` (`crew.py` is the boat and the four characters, `voyage.py` the sea, sky and camera).
- 3D animations are driven by `setTimeout` timing (the game flow never waits on `requestAnimationFrame`), so a paused or background tab can't stall a turn.
- The camera looks along the board diagonal from the START corner (azimuth 45°, elevation 38°, narrow 24° FOV), like a tabletop seen from one seat. Player cards sit in the four screen corners the diamond leaves free; the Roll button is pinned to the lagoon by `Board3D.screenPoint`. The game log stays in the DOM for screen readers only in 3D.
- Each tile keeps its building lot on the half farther from the camera (canvas top on rows, canvas left on columns, `awayFromCamera` in `board3d.ts`), so buildings never stand in front of a country name; tokens stand where the lot meets the label. Tile names, flags and prices are HTML over the canvas (`src/three/labels.ts`), laid out as a card (flag or icon, name, price) and mapped flat onto each tile's camera-side half with an affine `matrix()` built from projected tile corners, so text runs along the tile like printed card text; text baked into a texture gets mip-blurred on the tilted board, browser text stays sharp at any DPI. In 3D the roll control sits on the open water inside the ring of tiles: `pinControls` in `game.ts` projects the lagoon's corners to the screen and scales the control down until its outline (an ellipse, since the control is round) fits inside that diamond, so it never covers a tile. When that would make it smaller than 0.6×, as on phones, it docks under the board at the bottom edge instead, sized to the space left, and its how-to hint shows only on hover. Hovering a tile lays a pulsing gold frame over it (`hoverFrame` in `board3d.ts`). Tile textures now carry only the card, owner tint and the group strip, which sits on every card's edge farthest from the camera so each card reads strip → flag → name → price from the player's view.
- **One match, one world.** `themeFor(seed)` picks one of five themes, so everyone in an online room sees the same one and the server needs no extra data. The main island is large and runs off the edge of the screen; two islets of the same theme balance it. `LAYOUTS` in `world.ts` holds one layout for wide screens and one for upright phones, and turning the phone switches between them. An island that fails to download is left out.
- **Day, sunset and night.** `moodFor(seed)` picks the hour like `themeFor` picks the world, so a room shares it too: half the matches are by day, a quarter at sunset and a quarter at night. `lights.ts` reads the lamps from the islands' own glowing surfaces and bakes their light into one map around the board, so a town full of windows costs no more to draw than a dark one. The setup and loading screens show the same hour.
- **Auto play.** The *AUTO* button beside the board hands your turns to a bot and back at any moment, also while a popup is open. A bot also takes the seat of someone who doesn't roll within 20 s (`TURN_MS.ROLL`, shown as a ring around ROLL and in the prompt), or who leaves any other choice untouched for 30 s, after a 10 s warning. On one device both clocks stand still while the page is hidden, and the time to roll also while the menu or the rules are open. *I'm back* returns the seat too. For online rooms see *Online*.
- **Loading screen.** `Voyage` paints its two pictures to canvases once, with the hour's colours in them, opens only when both are ready, and gives way only when the board draws steadily. Don't lay blend modes over the moving boat, and don't start heavy work before `opened`: both showed as flicker.
- **After a roll** the tile it leads to is lit and gets a pin with the number, the country and what waits there (for sale, yours, or the rent), and the tiles on the way glow until the token has passed them.
- **Passing START** pays on the spot: the token stops there for a moment while coins burst out and the amount rises, then it walks on. The rules still pay it as one move, so `walk` in `game.ts` shows it early.
- **A full colour set** doubles its rent. When a purchase, takeover or Trade Deal completes one, its tiles light up in turn with the old and new rent, a banner shows the ×2 and how many of the three sets for a Triple Crown that player holds, and the tiles keep a glowing edge and a ×2 on their price until the set is broken.
- **Opening shot.** A match opens on the main island and pulls back to the board in 3 seconds. A tap skips it, and it doesn't play with reduced motion or when joining a match already under way. `Game` waits for `board.opened` before the first turn; online the room allows for it with `OPENING_MS`.
- `water.setLand` bakes every island's height into the sea bed, so waves bend around the real coastlines and break on their beaches. Haze is measured from the board (not the camera), so the farther phone camera doesn't fog the sea.
- Lighting follows Chef Intern: a `RoomEnvironment` PMREM for soft reflections, a warm key light with soft shadows, a cool fill light and neutral tone mapping, which keeps the toy-like colours. The sun direction matches the shade baked into the islands.
- The landmark pictures are made in Blender by `tools/blender/landmarks` (`landmarks.py`, `pacific.py`, `europe.py`, `americas.py` and `wonders.py` are the scenes, `extras.py` their shared props, `stage.py` the picture size and quality). `tools/blender/landmarks/build.sh [name …]` renders and packs all of them or just the ones named; `DRAFT=1` makes quick previews. The explorers' portraits, also cheering and defeated, and their seven faces for cards and emotes (`src/assets/crew/faces`) come from `tools/blender/voyage/portraits.py`. The four corners' pictures (`corners.py`, run with `corners.sh`) are built from the board's own models: `voyage/glb.py` brings a game model into a render.
- The paintings behind the dice in the shop (`src/assets/scenes`, a wide one, and a small upright `-tile` for its card, cut out by `node tools/dice-grounds.mjs`) are made in Blender by `tools/blender/scenes`: one file per die, with the shared sky, water, plants and light effects in `lib.py` and `flora.py`. `blender -b -P tools/blender/scenes/paint.py -- <die> <out.webp> 1.2 128` renders one; `1 24` instead gives a quick draft, and `0` samples redoes only the finishing touches. `coast.py` and `isles.py` in the same folder paint the backdrops of the Cards tab.
- The hub's painting (`src/assets/lobby`, wide and tall) comes from the same folder: `lobby.py` and `lobby_tall.py` put the game's own Olive Coast on a cliff. Make the raw town with `blender -b --factory-startup -P tools/blender/world/islands.py -- <dir> mediterranean`, then run `paint.py -- lobby <out.webp> 1.35 110` (`lobby_tall` at `1.2`) with `LOBBY_TOWN=<dir>/mediterranean.glb` in the environment. The result screen's paintings (`src/assets/results`) are made the same way from `evening`, `evening_tall` (win), `storm` and `storm_tall` (defeat).
- The islands, boats, board frame and sky traffic are our own, made in Blender by `tools/blender/world` (`lib.py` is the mesh toolkit, `islands.py` the islands and vehicles, `board.py` the board frame and the four Wonders, `corners.py` the four corner scenes). Run `tools/blender/world/build.sh [name …]` to rebuild and pack all of them or just the ones named; don't edit the GLBs by hand. Each island also gets a `.json` height map for the sea and the boats.
- The buildings on the board are [Kenney](https://kenney.nl) kits (CC0): City Kit Suburban (House, Villa) and City Kit Commercial (Hotel, Landmark). Only the models we use live in `apps/client/public/models/<kit>/`, each kit with its own `Textures/colormap.png` and `License.txt`. To add one, copy the `.glb` from the kit's `Models/GLB format`, pack it and list it in `BUILDINGS`.
- **Every model is packed** with `node tools/pack-glb.mjs <dir> <dir>` (meshopt, about a quarter of the size), because Cloudflare doesn't compress `.glb` files. `src/three/loader.ts` is the one place that loads them. Browsers keep models and `/assets` for good (`public/_headers`); `vite.config.ts` puts a hash of the models folder in their addresses, so a changed model is fetched again. `test/models.test.ts` guards the packing and the size.
- Suburban roofs read their colour from the green swatch of the colormap (x 0–63, y 128–255); `paintRoofs` copies another swatch over it per owner. Commercial buildings use a different colormap, so ownership shows as a coloured plinth and rooftop pennant instead.
- The 3D dice show exactly the engine's roll: each value maps to a cube face and the tumble ends on that face's quaternion. They are rounded boxes whose faces are worked in `dieskin.ts`. On your turn they hover over the board at their own size and turn slowly until you throw. A throw comes in from the camera side: the dice fall, bounce three times (`BOUNCES` in `board3d.ts`) while sliding and rolling forward, then rock once as they settle.

### Sound, menu and zoom

- **Music** is an original loop composed in code (`src/audio/sound.ts`): F–Dm–B♭–C at 104 BPM, a steel-drum melody over eight bars, then an eight-bar breakdown of marimba arpeggios and a soft pad, with calypso bass, off-beat chord stabs and a shaker throughout. Notes are scheduled 120 ms ahead on the audio clock, so busy frames don't make it stutter. **Effects** (dice rattle, landing marker, hops, coins, salary, colour set, buy, rent, takeover, fortune, festival, stranded, bankrupt, your turn, win, lose, button clicks) are synthesised too.
- **The sea** (`src/audio/ambience.ts`) is three slow swells of filtered noise that never line up twice. Every 7 to 16 s something sounds from the shore: gulls by day, crickets by night, or something of the match's own world (bronze kettles, a wind chime, a church bell, cowbells, a rumble from the volcano). It belongs to the sound effects switch and stops with the match.
- Browsers only allow audio after a gesture, so the audio context starts on the first tap or key press. iPhones also mute web pages in silent mode, so while music or effects are on the game asks for the `playback` audio session, as a video does (this pauses the player's own music; muting the game gives it back). Any later tap restarts audio that a call or another app stopped. The mute button on the setup and lobby screens and the menu's Sound switch silence everything; the menu also switches music and effects separately. All three are remembered in `localStorage`, and a hidden tab goes quiet.
- **Edge controls:** top-right on the setup and lobby screens; the title screen and the hub keep only the menu. In a game only the menu and AUTO stay, on the right edge (bottom-right on upright phones, where the board spans the width), and the menu holds the rest; popups on phones cover them. Leaving a game from the menu takes two taps.
- **Performance:** leaving a game ends it for good (`dispose` in `game.ts`): bots, animations, sounds, listeners and graphics memory. The shadow map is only redrawn while something on the board moves, because the islands' shadows are baked. Screens faster than 100 Hz draw every other frame, and a hidden page suspends its audio.
- **Zoom** (3D board, 1×–2.6×): the menu slider with its + / − buttons, the mouse wheel, a two-finger pinch, or the + and − keys. Past 1× the camera aims at the current player's token and follows it as it moves. Dragging the board pans, until the next turn starts following again. While zoomed, the roll control docks at the bottom edge, because the lagoon may be off screen. `placeCamera` in `board3d.ts` moves the camera; tile labels are only re-measured when the board is resized, not on every zoom frame.

### Languages

English (the default), Bahasa Indonesia, Español, 日本語 and 简体中文, picked on the title screen or in the menu; `?lang=id|es|ja|zh` opens one directly. The code is written in English inside `say('…')`, and `apps/client/src/lang/*.ts` maps those texts to each language. Only the language in use is downloaded. `lang.test.ts` fails when a text has no translation or a translation drops a value such as `{0}`.

### Phones, tips and sharing (M6)

Phone handling follows the rules already proven in Chef Intern:

- **Viewport:** `viewport-fit=cover` with `user-scalable=no`, plus `preventPageZoom()` because iPhone Safari ignores that flag (a quick double tap or a pinch outside the board would zoom the page). Buttons use `touch-action: manipulation`, so taps never wait for a double tap.
- **Safe areas:** corner cards, the edge buttons, the menu, popups and full-screen screens keep clear of the notch, the Dynamic Island and the home bar with `env(safe-area-inset-*)`.
- **Upright phones** (`max-width: 900px` and portrait) stack the four player cards above the board, and the roll control docks under it. **Phones on their side** (`max-height: 500px`) keep the desktop corner layout with smaller cards; the roll control moves into the open water left of the diamond, because the lagoon is too small to thumb. Popups shrink their picture and buttons so they fit 375 px of height, and scroll if they ever have to.
- **Full screen:** the menu item uses the Fullscreen API where it exists (Android, iPad, desktop). iPhone Safari only allows it for videos, so there it shows how to add the game to the Home Screen; `public/manifest.webmanifest` and the Apple meta tags then open it like an app. Opened that way iOS makes the page shorter by the status bar's height and leaves a white strip at the bottom, so `style.css` adds that height back.
- **Graphics:** the menu offers Auto (the default), High, Medium and Low, also in the middle of a match. `three/graphics.ts` holds the choice and what each grade draws: pixel ratio 2 / 1.5 / 1, a smaller shadow map below High, simpler sea shading on a coarser mesh with a lighter wave simulation (`surf-sim.ts`: 112² cells at 30 steps a second instead of 168² at 60), and on Low also no wakes, gusts, far islet or spare clouds. On Auto, a device that stays under ~42 fps for two seconds goes down a grade (`Board3D.adaptQuality`), and one under ~26 fps goes straight to Low. The grade it found is remembered for two weeks; picking Auto again measures afresh. A grade the player picked is never changed.
- **Tips:** the first time a player meets a situation (first roll, buy, build, rent, takeover, stranded, Jet Travel, festival, Fortune card, Trade Deal, Typhoon, world event), a short tip appears once: inside the popup it explains, or as a bubble under the prompt. They only show for players at this screen (local humans, or your own seat online), are remembered per browser, and can be turned off ("No more tips" or the menu switch). Turning them back on shows them all again.
- **Keyboard:** Space rolls (hold to aim) even when focus is on the board; Enter and Space work on every button.
- **Invites:** on phones the lobby's button opens the share sheet (WhatsApp, LINE…); on desktop it copies the link. Link previews use `public/og.jpg` (1,200 × 630, a capture of the first title screen). Chat apps need absolute image URLs, so the Worker sees `/` first (`run_worker_first`) and `withLinkPreview` rewrites the Open Graph tags with the real origin; an invite link's preview reads "Join my Dicenasty game · room CODE".

### Online (`packages/room`, `apps/server`)

- **Bad connections:** the client asks for a sign of life every 2.5 s. After 8 s of silence (3 s when the page has just come back) `OnlineRoom` drops the socket and opens another instead of waiting for the browser to notice. Moves that piled up meanwhile are not played one by one: `net/catchup.ts` decides which are old news, and the game goes straight to the latest one.

- **Nickname:** picked in the lobby (the pen beside it) and used in every match, on this device and online. It is kept in the browser (`src/nickname.ts`) and with the profile, so it follows the player to every device they sign in on. A name picked without a connection is sent the next time the profile loads.
- **Emotes:** your own card, marked 💬, opens six faces of your explorer (`src/view/emotes.ts`). Everyone in the room sees the face in a bubble beside your card; the server passes on one per player every 1.2 s (`EMOTE_GAP_MS`).
- **Profiles** (`packages/room/src/profile.ts`, the `PlayerProfile` Durable Object): coins, cards, dice and experience are kept on the server, one small object per player. The only name in it is the nickname the player picked. A 16-letter recovery code, made on the first visit and kept in the browser, opens it; without a Google sign-in, losing both the browser and the code loses the profile. The server draws the packs, checks every purchase and pays for online matches itself; the room never shows a player's code to the others. Matches against bots are reported by the browser, which is why they pay little: at most 5 a day, 90 s apart. Without the server the game plays as before, with plain explorers and ivory dice.
- **Google sign-in** (`packages/room/src/account.ts`, `apps/server/src/google.ts`, `src/net/google.ts`, the `Account` Durable Object): optional, and off while `GOOGLE_CLIENT_ID` is empty. The page goes to Google and comes back with an ID token; the server checks its signature, audience, age and nonce, and keeps a hash of the account number with the recovery code of that player's profile. The game asks for `openid` only, so it never gets a name or an address, and there is no client secret. The first sign-in takes along what the device has. If both sides already have something, the player picks one; they are never added together, and the recovery code of the other set is shown. A profile that belongs to one account is not handed to another on a shared phone. Google refuses to sign people in inside other apps' browsers, so those get a hint to open Safari or Chrome. **Set up** (free): in the Google Cloud console create a *Web application* OAuth client with `https://<the game's address>/` and `http://localhost:5520/` as authorised redirect URIs, publish the app under *Audience*, and put the client ID in `GOOGLE_CLIENT_ID`. It is public, not a secret.
- **Game master:** open the game with `?gm` in the address, go to the shop's *Pack* tab and press *Game master* to give the player on that device coins, or *Dynasty Star*: the game master's own die, the strongest in the game (`GM_DIE`), which the shop shows only to whoever has it and which can't be bought (whoever bought it while it was on sale has Genesis instead, see `upgradeProfile`). The server only does it for the right key: a secret called `GM_KEY`, at least 16 characters, set in the Cloudflare dashboard (*Workers → dicenasty → Settings → Variables and Secrets*) or with `npx wrangler secret put GM_KEY`; locally it goes in `.dev.vars`. Without that secret nobody can give anything.
- **Rematch:** the same room starts a new match with a new seed; see *Popups* for how it begins.
- **Voice chat** (`src/net/voice.ts`, ported from Chef Intern): *Join voice* in the lobby, or the switch in the menu, joins the call; it lasts through the match, the rematch and back in the lobby. During a call a microphone button sits beside the board to mute (or press `M`), everyone in the call has a small microphone by their name (green, or red and crossed out while nobody hears them; the room passes that on with `mute`), and a green ring shows who is talking. The choice is remembered, and the next room is joined muted.
  - Voices go straight from player to player (WebRTC, at most three links each); the room only passes on the signals browsers need to find each other (`voice` and `rtc` messages, at most `MAX_SIGNAL` characters). Whoever refuses the microphone still hears the others. The microphone is open only while someone can hear it, and the music plays more softly during a call.
  - Browsers allow the microphone only on `https://` and `localhost`, so a phone opening the dev server by its network address sees no voice chat.
  - Direct links fail on some phone networks and office firewalls. A free Cloudflare TURN key fixes that by relaying the sound: create one under *Realtime → TURN* in the Cloudflare dashboard, then run `npx wrangler secret put TURN_KEY_ID` and `npx wrangler secret put TURN_KEY_API_TOKEN` (locally, put both in `.dev.vars` beside `wrangler.jsonc`). `GET /api/turn` then hands out relay credentials for a day. Without the key everything else works the same.
- **Flow:** Start screen → *Online* → *Create a room* (server hands out a 4-letter code without I/O/L) or *Join* with a friend's code; `?room=CODE` links open the room directly. In the lobby the host picks 2–4 players or 2 vs 2 and starts, and everyone can move to a free seat; open seats become bots.
- **Server-authoritative:** one Durable Object per room code (`apps/server/src/index.ts`) wraps `RoomCore` (`packages/room/src/room.ts`). Clients only send intents (`{ t: 'action', action }`); the room checks it is that seat's turn, runs `step()`, and broadcasts the new state. The RNG state is blanked before sending so dice can't be predicted.
- **Playback:** each client queues incoming states and animates their `events` exactly like a local game (`Game.receive` in `game.ts`), so every screen shows the same moves. Join and reconnect send `sync: true` to jump straight to the current state.
- **Timers:** the server estimates each state's animation length (`animationMs`), starts the decision clock after it (`TURN_MS`: 20 s to roll and for popups, 25 s tile picks) and plays `defaultAction()` when it runs out. The prompt shows the countdown. Bots move `BOT_THINK_MS` after the animation; the server runs them, not the clients.
- **Reconnect:** each tab keeps a client id per room in `sessionStorage`, so a reload reclaims the same seat while two tabs stay two players. A dropped player's turn waits `GRACE_MS` (10 s) or until its clock runs out, then the bot plays it; after that their turns are played quickly until they return. Leaving the lobby frees the seat; nobody connected pauses the room.
- **Auto play:** a connected player who doesn't roll in time, or lets two other decisions in a row run out (`MISSES_TO_AUTO`), goes on auto: the bot plays the seat at bot speed, everyone sees an AUTO tag, and the others no longer wait for the clock. The player takes the seat back with *I'm back* (`{ t: 'auto', on }`) and gets a fresh clock if it is their turn.
- **Ping:** once a second the client sends the bare text `ping` and times the `pong`. The Durable Object answers through `setWebSocketAutoResponse`, so it doesn't wake a sleeping room. Nothing is sent while the readout is off or the page is hidden.
- **Persistence:** the room state is written to Durable Object storage after every change and timers are Durable Object alarms, so rooms survive the object being evicted or hibernating sockets.
- **Deploy:** one Worker serves both the game and the rooms. `wrangler.jsonc` sits at the repo root, and its `build.command` builds the client first, so a plain `npx wrangler deploy` from the root works. That is the default deploy command of Cloudflare Workers Builds (Git-connected deploys): leave the dashboard's root directory empty and its build command blank. Locally, `npm run deploy` does the same after `npx wrangler login`. The Worker in the dashboard must be named `dicenasty`, the `name` in the config. Wrangler is pinned to 4.76 because newer versions need Node 22.
  - Why the root: with the config only in `apps/server`, `wrangler deploy` at the root finds no config, falls back to auto-detecting a framework, and stops with "application detection logic has been run in the root of a workspace".

## Bots

`botAction(state, level)` in `packages/engine` picks a move for whoever the pending decision belongs to. It is a pure function of the state (any variety comes from hashing the state, never from the game's RNG), so local games, the room server and simulations all share it.

| Level | How it plays | Wins vs three Easy bots |
|---|---|---|
| **Easy** | The M0 greedy bot plus whims: skips one buy in five, rarely takes over, picks festival and free-upgrade tiles at random | 1.0× (baseline) |
| **Normal** | Values each tile by what it means: completing or blocking a colour group, collecting Wonders, nearing a Side Sweep, or stopping a rival's ownership win (worth going nearly broke for). Keeps a cash reserve sized to the rival rents within one roll, builds harder on full sets, takes over to break up a rival's set, puts festivals where rivals are about to land, and sits tight on the island late in the game | 1.4× its fair share |
| **Hard** | Normal, and it aims each roll with the ODD / EVEN gauge when one parity's likely landings are clearly better | 1.6× (1.26× vs Normal bots) |

Local games pick the level on the start screen (saved per browser); online rooms use Normal for empty seats and for players who are away.

### Balance snapshot (M9, normal bots)

4,000 games per row, one seat with gear against the same bots without; ±0.7 points. Gear makes games no shorter or longer (20.5 against 20.2 rounds).

| Gear | Wins, 4 players (fair 25%) | Wins, 2 vs 2 (fair 50%) |
|---|---|---|
| none | 24.2% | 50.0% |
| Rare / Epic / Legend card | 25.6% / 26.1% / 26.7% | Legend 50.8% |
| Legend card at level 10 | 27.3% | |
| Genesis | 26.7% | |
| Dynasty Star (game master) | 30.7% | |
| Legend + Genesis | 29.1% | 54.1% |

**Heroes, after their buff.** The heroes used to be left out of the luck in this report (`gear=hana` brought no grade), which made them look weaker than they were; `sim.ts` now gives them their Mythic card. Measured afresh with the explorers rotated through the seats as well, 5,000 to 28,000 games per number (±0.3 to ±0.7 points). The goal: a little above a Legend card, and never close to the game master's die.

| Card | Wins, 4 players | At level 10 | Wins, 2 players (fair 50%) | Wins, 2 vs 2 |
|---|---|---|---|---|
| Legend | 26.8% | 27.6% | 51.7% | 50.6% |
| Hana | 28.0% | 29.4% | 51.1% | 52.3% |
| Captain Kai | 28.0% | 30.1% | 55.1% | 50.9% |
| Sari | 27.9% | 28.4% | 52.6% | 51.9% |
| Raka | 28.6% | 29.9% | 51.8% | 52.3% |

Captain Kai's cash counts most with two players, so any further buff to that card should leave Treasure Tide alone.

### Balance snapshot (M8, normal bots)

Since a bankrupt player's places go to the creditor and a Side Sweep needs countries only, matches are more often won by a collection. Measured again with the bank completing a bankrupt player's rent (4,000 matches with four players, 3,000 for the others):

| Players | Rounds | Last Standing | Triple Crown | Wonder Collector | Side Sweep | Richest | Warnings per game |
|---|---|---|---|---|---|---|---|
| 4 | 20.4 | 34.4% | 16.8% | 10.5% | 6.0% | 32.4% | 1.1 |
| 3 | 19.7 | 51.6% | 8.1% | 7.3% | 4.2% | 28.8% | 0.8 |
| 2 | 18.5 | 65.5% | 1.3% | 4.0% | 1.1% | 28.2% | 0.4 |
| 2 vs 2 | 14.0 | 27.1% | 35.3% | 17.8% | 12.0% | 7.8% | 1.6 |

Teams win 49.8% / 50.2%. With two players a collection is still rare: each can block the other. The older snapshots below are from before this change.

### Balance snapshot (2 vs 2, before M8, normal bots)

5,000 games: 15.7 rounds on average, and the teams win 50.4% / 49.6% (49.6% / 50.4% with Hard bots). Win reasons: Last Standing 42%, Triple Crown 26%, Wonder Collector 16%, Richest 13%, Side Sweep 2.8%. Sets are much easier to finish together, which makes these games shorter. Seats start with $20,000 / $22,000 / $22,000 / $23,000 (`teamSeatCash`).

### Balance snapshot (M5, normal bots, skills and events on)

3,000 four-bot games: 21.5 rounds on average, 4.8 takeovers and 2.3 bankruptcies per game. Win reasons: Last Standing 45%, Richest 40%, Wonder Collector 9%, Triple Crown 5% (up from 3%, mostly thanks to Trade Deals), Side Sweep 0.4%.

- **Seats:** 26% / 26% / 23% / 25% with 4 players, 35% / 34% / 32% with 3, 50% / 50% with 2.
- **Skills** (`scripts/tokens.ts`, tokens rotated through the seats, Hard bots so every skill gets used): Corgi 26%, Cat 24%, Penguin 24%, Turtle 27%. With Normal bots, which never aim, a Normal Cat aims only when one parity is worth $3,000 more (`catAimMargin`), otherwise Cat vs Corgi in 2-player games went 45 / 55. Penguin stays a little behind (22% on Normal) and is the first candidate for a buff.
- **Strength:** Hard still wins 1.7× its fair share against three Easy bots.

### Balance snapshot (M4, normal bots)

1,000 four-bot games: 21.7 rounds on average, 3.9 takeovers and 2.4 bankruptcies per game. Win reasons: Last Standing 46%, Richest 43%, Wonder Collector 8%, Triple Crown 3%, Side Sweep 0.4%.

- **Seat fairness:** `seatCashBonus` went from 500 to 2,000 per later seat. Seats now win 25% / 25% / 25% / 26% (2 players: 50% / 50%); at 500 it was 30% / 25% / 24% / 21% (55% / 45%).

## Roadmap

| Phase | Scope | Done when |
|---|---|---|
| **M0 Engine** ✅ | Board data (table above), economy, all rules, 4 win conditions, `pending` decision flow, unit tests, balance sim | A seeded game can be simulated to a winner in tests |
| **M1 Hotseat 2D** ✅ | Flat 2D board (DOM) + **Buy/Pass popup** and other popups + HUD, 2–4 players on one screen | A full game is playable locally, with every landing flow popup working |
| **M2 3D board** ✅ | Three.js board ring over water, token hop animation, dice roll, build/takeover effects, popup styled like the concept | Looks and feels like the concept art |
| **M3 Online** ✅ (local) | Lobby + room code, Durable Object, reconnect, turn/popup timers | 4 players on different devices finish a game (verified with two tabs against `wrangler dev`; different devices need the deploy) |
| **M4 Bots** ✅ | Heuristic bot at three levels (buy/build/takeover/jet/festival/aim), bulk sims for balancing, seat-fairness fix | Bots fill empty seats, sims show no runaway strategy |
| **M5 Content** ✅ | Explorer skills, world events, Fortune deck 7 → 14 kinds, per-country illustrations | Games feel varied; sims show no runaway card, event or skill |
| **M6 Polish** ✅ (local) | Sound, first-game tips, phone layout (portrait and landscape, safe areas, full screen / Home Screen), share sheet + link previews, app icons, deploy config | Shareable link for friends (verified with two phone-sized tabs against the production build in `wrangler dev`; the live link needs the push) |
| **M7 World** | One themed world per match with a realistic sea; lighter downloads and a low-power mode for phones; realistic landmark pictures for all 24 tiles; effects for landing, colour sets and START; sunset and night; sea and shore sounds; auto play for players who are away. All built; still to do: a check on a real mid-range phone | All five worlds run smoothly on a mid-range phone and every Buy popup has its new picture |
| **M8 Drama** | Collection wins within reach and a warning one step before; 3D faces that react on the player cards; emotes and play again in the same room; voice chat | Two people play two matches in a row in one room |
| **M9 Collection** | Coins, levels, Explorer Packs, cards with grades and luck, seven dice, a shop, profiles with a recovery code or a Google sign-in, and four heroes (Hana, Captain Kai, Sari, Raka) with a card and a 3D piece each. All built; still to do: a check on real phones | A player earns coins online, opens a pack and brings what they got into the next match |
| **2 vs 2 and corners** | Team mode on one device and online, bots that play for the team, new result and knocked-out screens, 3D corner tiles with their own pictures, popups and banners. All built; still to do: online on different devices | Two friends on their own phones win a match together |
