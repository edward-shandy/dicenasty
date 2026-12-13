# Dicenasty

> Roll the dice. Rule the board.

An online 2–4 player property-trading board game. Players roll dice around a world map of countries, buy them, build them up to landmarks, take over rivals' countries and race for one of four win conditions.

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

Land prices run from $1,000 (Vietnam) to $4,400 (Indonesia), and Wonders cost $3,000 flat. Players start with $20,000, plus $500 per seat after the first to offset the first-mover advantage. Passing START pays $1,500. Every number lives in [`economy.ts`](packages/engine/src/data/economy.ts).

## Rules

- **Turn:** roll 2 dice and move. Rolling a double gives another roll, and 3 doubles in a row sends you to Stranded Island.
- **Dice gauge:** hold the Roll button and release inside the "even" or "odd" zone to slightly raise the odds of that result. It is a small skill element, not a guarantee.
- **Build ladder (countries):** Land → House → Villa → Hotel → **Landmark**. You can buy a country and build on it in the same popup.
- **Building permits:** before your first lap you can build up to a House, and each lap past START unlocks one more level, up to Hotel. A Landmark needs a later visit to your own Hotel. Landmarks can't be taken over.
- **Rent:** land price × level rate (0.5× land … 6× landmark) × 2 if you own the whole colour group × 2 per Festival stack.
- **Takeover:** after paying rent on a rival's country (not a Landmark), you may force-buy it for 1.5× what they invested. If your laps allow it, you can build on it right away.
- **Wonders:** buy only, no building, and they can't be taken over. Rent grows with how many Wonders the owner holds ($1,000 → $10,000).
- **Fortune Cards:** Tax Refund, Bonus Salary, Travel Ticket (go to Jet Travel), Storm (go to Stranded Island), Shield (blocks one takeover), Free Upgrade, Donation.
- **Bankruptcy:** if you can't pay, your cheapest properties are sold automatically at 50% of what you invested. If that still isn't enough, the creditor gets everything you have left and you're out.

### Win conditions

1. **Last tycoon standing:** every rival is bankrupt.
2. **Triple Crown:** own 3 complete colour groups.
3. **Side Sweep:** own every country and Wonder on one side of the board.
4. **Wonder Collector:** own all 4 Wonders.
5. **Richest:** if none of these happen within 25 rounds, the player with the highest net worth (cash plus invested value) wins.

### Twists

- **World events** every few rounds: *Tourism Boom* (Asian countries pay double rent), *Storm Season* (Jet Travel closed), *Global Sale* (building costs −30%).
- **Explorer tokens** (chibi animals, see the concept art), each with one skill:
  - **Corgi Pilot:** once per game, move 1–2 extra tiles after rolling.
  - **Cat Merchant:** buildings cost 15% less.
  - **Penguin Banker:** +50% START salary.
  - **Turtle Lawyer:** blocks one takeover per game.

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
| Grand Festival / Jet Travel | Pick a tile on the board (highlighted) | tap a tile / **Cancel** |

Each popup has a turn timer (e.g. 15s, after which Pass is picked automatically). The server only accepts the choice from the player whose turn it is.

## Art direction (from the concept)

- Bright, sunny, Mediterranean-coastal cartoon look. The board ring floats over water with small towns around it.
- Tiles are cream with a coloured group strip and bold, slightly rotated name + price labels.
- Chibi animal explorer tokens (corgi, cat, penguin, turtle) on gold bases.
- HUD: player avatars with cash pills on the left, a **YOUR TURN** ribbon, and logo + stats/settings/help icons at the top.
- Flags come from SVG ([`flag-icons`](https://github.com/lipis/flag-icons), MIT), **not emoji**, because Windows doesn't render flag emoji.
- Country art starts as placeholders (flag + landmark icon), then gets an illustration per country in M5.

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
npm run sim         # balance report: 1000 bot games, 4 players
npm run sim -- 2000 2   # 2000 games, 2 players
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
| `src/rules.ts` | Pure calculators: costs, rent, takeover price, build options, win checks |
| `src/engine.ts` | `createGame`, `step`, `legalActions`, `defaultAction` (used on timeouts) |
| `src/bot.ts` | Greedy bot used by simulations (the smarter one comes in M4) |
| `scripts/sim.ts` | Balance report |

### Client (`apps/client`)

Plain TypeScript and DOM, built with Vite, with no framework. The board is a Three.js scene by default; HUD and popups are HTML/CSS laid over it. Both boards implement `BoardRenderer` (`src/view/renderer.ts`), so `Game` never knows which one it drives. The 2D board is used with `?view=2d` or when the browser has no WebGL2.

| File | What's inside |
|---|---|
| `src/game.ts` | Hotseat controller: calls `step()`, plays each event as an animation, shows the popup that `state.pending` asks for, and runs bot seats |
| `src/three/board3d.ts` | 3D board: camera fit around the HUD, tiles, buildings, tokens, 3D dice, coins/confetti/flash, raycast tile picking |
| `src/three/layout.ts` | Tile rectangles in world units (same ring as the 2D grid) |
| `src/three/textures.ts` | Canvas textures: tile faces (flag, name, price, owner tint), die faces, emoji sprites |
| `src/three/kit.ts` | Loads the Kenney GLB models once, fits them to a size, and repaints suburban roofs in the owner's colour |
| `src/three/models.ts` | Buildings per level, wonders, tokens, boats (Kenney models, hand-built fallbacks if a model fails to load) |
| `src/three/water.ts` | Sea shader: swell + wind ripples, colour from a baked sea-depth map (lagoon → turquoise → ocean), caustics in the shallows, broken surf along beaches, sun glints, fresnel and horizon haze; `waveHeight()` is the same swell in JS |
| `src/three/island.ts` | Procedural islands by kind (harbour town, fishing village, resort, jungle, mountain, atoll): blended-lobe coastlines on a jittered flat-shaded grid, low-poly broadleaf/pine/bush vegetation, rocks, terraced town rows facing the sea, stone breakwater + lighthouse, jetties, stilt bungalows, and moored boats that bob on the swell; static parts bake into a few meshes |
| `src/three/labels.ts` | Screen-space HTML tile labels (crisp text over the 3D board) |
| `src/three/sailing.ts` | Boats that steer: wander between sea spots, low-passed steering and a proportional rudder (no left-right wobble), slow in tight turns, avoid islands/board/each other (plus a hard keep-out so hulls never touch land), ride the waves (pitch + roll + bank) and leave a foam wake |
| `src/view/board.ts` | 2D fallback: 9×9 board grid, tile rendering, token walk/fly animations |
| `src/view/popup.ts` | Postcard popups: Buy, Upgrade, Takeover, Stranded, Fortune, Game over, and a tile Detail card (any tile, clicked outside a picking step: landmark, rent/cost table, owner, or what a special tile does) |
| `src/view/landmarks.ts` | Hand-drawn SVG travel-poster scenes of each country's and Wonder's best-known sight (Eiffel Tower, Monas, Fuji…), used as the postcard picture; drawn rather than photos so they match the cartoon look and need no image files |
| `src/view/dice.ts` | Dice and the hold-to-aim Roll gauge |
| `src/view/hud.ts` / `setup.ts` | Player name cards (avatar, cash, net worth, owned countries as group-coloured pips, shield/stranded/jet chips, TURN badge) and the start screen (2–4 seats, human or bot) |
| `src/format.ts` | Money format, colours (saturated group colours, one colour per Wonder, card tints for special tiles), icons and log text |

URL parameters for testing: `?seed=123` replays the same dice, `?speed=4` speeds up every animation (bot-only games are fun to watch at 10), and `?view=2d` forces the flat board. In dev, the running game is on `window.dicenasty`.

Notes:

- Flags are the 20 SVGs we use from `flag-icons`, imported one by one in `src/view/flags.ts` (the package CSS would ship every country). Vite inlines small SVGs as data URIs, so CSS must quote them: `url("…")`.
- Three.js is code-split: it only downloads when a 3D game starts (≈170 kB gzipped JS plus ≈3 MB of models); the setup screen and 2D board stay ≈20 kB.
- 3D animations are driven by `setTimeout` timing (the game flow never waits on `requestAnimationFrame`), so a paused or background tab can't stall a turn.
- The camera looks along the board diagonal from the START corner (azimuth 45°, elevation 38°, narrow 24° FOV), like a tabletop seen from one seat. Player cards sit in the four screen corners the diamond leaves free; the Roll button is pinned to the lagoon by `Board3D.screenPoint`. The game log stays in the DOM for screen readers only in 3D.
- Each tile keeps its building lot on the half farther from the camera (canvas top on rows, canvas left on columns, `awayFromCamera` in `board3d.ts`), so buildings never stand in front of a country name; tokens stand where the lot meets the label. Tile names, flags and prices are HTML over the canvas (`src/three/labels.ts`), laid out as a card (flag or icon, name, price) and mapped flat onto each tile's camera-side half with an affine `matrix()` built from projected tile corners, so text runs along the tile like printed card text; text baked into a texture gets mip-blurred on the tilted board, browser text stays sharp at any DPI. In 3D the roll control sits on the open water inside the ring of tiles: `pinControls` in `game.ts` projects the lagoon's corners to the screen and scales the control down until it fits inside that diamond, so it never covers a tile, and its how-to hint shows only on hover. Hovering a tile lays a pulsing gold frame over it (`hoverFrame` in `board3d.ts`). Tile textures now carry only the card, owner tint and the group strip, which sits on every card's edge farthest from the camera so each card reads strip → flag → name → price from the player's view.
- The archipelago is laid out from measured screen coverage: harbour towns fill the lower corners on desktop, and extra islands far ahead/behind fill the taller portrait view on phones. `water.setLand` bakes every island's height into a 512² depth map, so shallows and surf follow the real coastlines. Haze is measured from the board (not the camera), so the farther phone camera doesn't fog the sea.
- Lighting follows Chef Intern: a `RoomEnvironment` PMREM for soft reflections, a warm key light with soft shadows, a cool fill light and ACES tone mapping.
- The four Wonders are made in Blender by `tools/blender/wonders.py` (run headless: `blender -b --factory-startup --python tools/blender/wonders.py -- apps/client/public/models/wonders [preview_dir]`). Edit the script and re-run it to change them; don't edit the GLBs by hand.
- 3D models are [Kenney](https://kenney.nl) kits (CC0): Pirate Kit (palms, sand, rocks, ships), City Kit Suburban (House, Villa, island towns, trees) and City Kit Commercial (Hotel, Landmark). Only the models we use live in `apps/client/public/models/<kit>/`, each kit with its own `Textures/colormap.png` and `License.txt`. To add one, copy the `.glb` from the kit's `Models/GLB format` and list it in `KIT_MODELS`.
- Suburban roofs read their colour from the green swatch of the colormap (x 0–63, y 128–255); `paintRoofs` copies another swatch over it per owner. Commercial buildings use a different colormap, so ownership shows as a coloured plinth and rooftop pennant instead.
- The 3D dice show exactly the engine's roll: each value maps to a cube face and the tumble ends on that face's quaternion.

### Online (`packages/room`, `apps/server`)

- **Flow:** Start screen → *Online* → *Create a room* (server hands out a 4-letter code without I/O/L) or *Join* with a friend's code; `?room=CODE` links open the room directly. In the lobby the host picks 2–4 players and starts; open seats become bots.
- **Server-authoritative:** one Durable Object per room code (`apps/server/src/index.ts`) wraps `RoomCore` (`packages/room/src/room.ts`). Clients only send intents (`{ t: 'action', action }`); the room checks it is that seat's turn, runs `step()`, and broadcasts the new state. The RNG state is blanked before sending so dice can't be predicted.
- **Playback:** each client queues incoming states and animates their `events` exactly like a local game (`Game.receive` in `game.ts`), so every screen shows the same moves. Join and reconnect send `sync: true` to jump straight to the current state.
- **Timers:** the server estimates each state's animation length (`animationMs`), starts the decision clock after it (`TURN_MS`: 15 s roll, 20 s popups, 25 s tile picks) and plays `defaultAction()` when it runs out. The prompt shows the countdown. Bots move `BOT_THINK_MS` after the animation; the server runs them, not the clients.
- **Reconnect:** each tab keeps a client id per room in `sessionStorage`, so a reload reclaims the same seat while two tabs stay two players. A dropped player's turn waits `GRACE_MS` (10 s) or until its clock runs out, then the bot plays it; after that their turns are played quickly until they return. Leaving the lobby frees the seat; nobody connected pauses the room.
- **Persistence:** the room state is written to Durable Object storage after every change and timers are Durable Object alarms, so rooms survive the object being evicted or hibernating sockets.
- **Deploy:** `npm run deploy -w @dicenasty/server` builds the client and publishes one Worker that serves both the game and the rooms (needs a Cloudflare login via `npx wrangler login`). Wrangler is pinned to 4.76 because newer versions need Node 22.

### Balance snapshot (M0, greedy bots)

2,000 four-bot games: 21.8 rounds on average, 3.1 takeovers and 2.4 bankruptcies per game. Win reasons: Last Standing 49%, Richest 44%, Wonder Collector 5%, Triple Crown 2%, Side Sweep 0.3%.

Known issues for M4:

- **First-mover advantage:** seats win 29% / 27% / 23% / 21% (in 2-player games, 56% / 44%), even with the seat cash bonus.
- **Set wins are rare:** the greedy bot buys whatever it lands on instead of chasing sets, so the win-reason mix still needs a smarter bot before the numbers mean much.

## Roadmap

| Phase | Scope | Done when |
|---|---|---|
| **M0 Engine** ✅ | Board data (table above), economy, all rules, 4 win conditions, `pending` decision flow, unit tests, balance sim | A seeded game can be simulated to a winner in tests |
| **M1 Hotseat 2D** ✅ | Flat 2D board (DOM) + **Buy/Pass popup** and other popups + HUD, 2–4 players on one screen | A full game is playable locally, with every landing flow popup working |
| **M2 3D board** ✅ | Three.js board ring over water, token hop animation, dice roll, build/takeover effects, popup styled like the concept | Looks and feels like the concept art |
| **M3 Online** ✅ (local) | Lobby + room code, Durable Object, reconnect, turn/popup timers | 4 players on different devices finish a game (verified with two tabs against `wrangler dev`; different devices need the deploy) |
| **M4 Bots** | Heuristic bot (buy/build/takeover), bulk sims for balancing | Bots fill empty seats, sims show no runaway strategy |
| **M5 Content** | Explorer skills, world events, Fortune deck, per-country illustrations | Games feel varied |
| **M6 Polish** | Sound, tutorial, mobile layout, deploy | Shareable link for friends |
