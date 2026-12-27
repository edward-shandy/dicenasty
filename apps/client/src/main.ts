import type { Gear, PlayerId } from '@dicenasty/engine';
import { CODE_PATTERN } from '@dicenasty/room';
import type { RoomView } from '@dicenasty/room';
import { sound } from './audio/sound';
import { Game } from './game';
import { takeReturn } from './net/google';
import { OnlineRoom, createRoom } from './net/online';
import type { StateMessage } from './net/online';
import { voiceOffered } from './net/voice';
import { MOODS, THEMES, moodAt, moodFor, themeFor } from './three/theme';
import type { Mood, Theme } from './three/theme';
import { webglAvailable } from './three/webgl';
import type { BoardRenderer } from './view/renderer';
import { closeNote, finishSignIn } from './view/account';
import { SPEED, el } from './view/dom';
import type { Seat } from './view/hud';
import { preventPageZoom } from './view/fullscreen';
import { renderHome } from './view/home';
import { preloadHub, renderHub } from './view/hub';
import type { Hub } from './view/hub';
import { closeShop, openSaving, openShop } from './view/shop';
import { wallet } from './net/profile';
import { Lobby } from './view/lobby';
import { Menu } from './view/menu';
import { renderSetup } from './view/setup';
import { nickname, setNickname } from './nickname';
import { Voyage, preloadPicture } from './view/voyage';
import { say, takeLanguageReturn } from './i18n';

const host = document.getElementById('app')!;
document.documentElement.style.setProperty('--hop', `${Math.round(150 / SPEED)}ms`);

/** Back from Google's sign-in page. Read first, as it puts the room back in the address. */
const signedIn = takeReturn();
const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');

const view: '2d' | '3d' = params.get('view') === '2d' || !webglAvailable() ? '2d' : '3d';
let current: Game | null = null;
let room: OnlineRoom | null = null;
const menu = new Menu();

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** In development, ?theme=sakura and ?mood=night show one world and hour whatever the seed. */
const themeParam = import.meta.env.DEV ? THEMES.find((t) => t === params.get('theme')) : undefined;
const themeOf = (seed: number): Theme => themeParam ?? themeFor(seed);
const moodParam = import.meta.env.DEV ? MOODS.find((m) => m === params.get('mood')) : undefined;
const moodOf = (seed: number): Mood => moodParam ?? moodFor(seed);

/** How late the opening shot may start in an online match before it would run into the first turn. */
const INTRO_GRACE_MS = 3_000;

/** How long to wait for the main island before starting without it. Online the turn clock is already running. */
const PATIENCE_MS = 6_000;
const PATIENCE_ONLINE_MS = 2_500;

/** How long the loading screen shows at least, so it never flashes by. Online the others are waiting. */
const TRIP_MS = 3_600;
const TRIP_ONLINE_MS = 2_000;

/** Counts matches being loaded and screens left, so a match that is no longer wanted never opens. */
let trips = 0;

/** The loading screen, while there is one. */
let voyage: Voyage | null = null;

/** Three.js and the models download only for a 3D game, so the home screen and the 2D board stay light. */
async function loadBoard3D(seed: number, patience: number, least: number, gear: (Gear | undefined)[], playIntro: () => boolean): Promise<(() => BoardRenderer) | null> {
  if (view !== '3d') return null;
  const theme = themeOf(seed);
  voyage?.end();
  const trip = (voyage = new Voyage(theme, moodOf(seed), least));
  try {
    await trip.opened;
    const [{ Board3D }, { loadMatch }] = await Promise.all([import('./three/board3d'), import('./three/stages')]);
    trip.codeIsHere();
    const { land, first } = loadMatch(theme, [...new Set(gear.flatMap((g) => g?.hero ?? []))]);
    await land;
    // On a slow connection the match starts anyway, and the islands rise from the sea when they arrive.
    await Promise.race([first, trip.impatience(patience)]);
    await trip.arrive();
    return () => new Board3D({ theme, mood: moodOf(seed), intro: playIntro() });
  } catch (err) {
    console.warn('The 3D board failed to load; playing on the flat one', err);
    return null;
  }
}

/** Starts the downloads while the player is still in the setup screen or the lobby; online the world is only known once the match starts. */
function warmUp(seed?: number): void {
  if (view !== '3d') return;
  if (seed !== undefined) preloadPicture(themeOf(seed));
  void Promise.all([import('./three/stages'), import('./three/board3d')])
    .then(([{ loadMatch }]) => loadMatch(seed === undefined ? null : themeOf(seed)))
    .catch(() => {});
}

const expose = (game: Game) => {
  if (import.meta.env.DEV) (window as unknown as { dicenasty: Game }).dicenasty = game;
};

/** Keeps `?room=CODE` in the address bar while in a room, so a reload or a shared link comes back to it. */
function setRoomParam(code: string | null): void {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

async function startGame(seats: Seat[], seed = randomSeed()): Promise<void> {
  current?.dispose();
  closeShop();
  // The first person at this device plays with this browser's card and die.
  const owner = seats.findIndex((s) => !s.bot);
  seats = seats.map((s, i) => ({ ...s, gear: i === owner ? wallet.gear(s.token) : undefined }));
  const mine = ++trips;
  const make3D = await loadBoard3D(seed, PATIENCE_MS, TRIP_MS, seats.map((s) => s.gear), () => true);
  // The player went somewhere else while the match was loading.
  if (mine !== trips) return;
  const game = new Game(host, seats, seed, make3D, (s, sd) => void startGame(s, sd), showSetup, showHub);
  current = game;
  expose(game);
  menu.setContext({ board: game.boardView, auto: game.auto, leave: { label: say('Leave game'), run: showHub } });
  game.start();
  void voyage?.reveal();
}

/** Drops whatever game or room is running and clears the room from the address bar. */
function leaveAll(): void {
  trips++;
  voyage?.end();
  current?.dispose();
  current = null;
  room?.close();
  room = null;
  menu.setVoice(null);
  setRoomParam(null);
}

/** The island behind the title screen: one per visit, at the player's own time of day. */
const scenery = { theme: themeOf(randomSeed()), mood: moodParam ?? moodAt(new Date().getHours()) };

function showHome(): void {
  leaveAll();
  menu.setContext({ bare: true });
  renderHome(host, scenery.theme, scenery.mood, showHub);
  preloadHub();
}

/** The hub: the player's character, their things, and the way into a match. Leaving a match comes back here. */
function showHub(): void {
  leaveAll();
  menu.setContext({ bare: true });
  renderHub(host, {
    play: () => showSetup(),
    online: () => showSetup(null, undefined, true),
    shop: openShop,
    save: openSaving,
  });
}

function showSetup(previous: Seat[] | null = null, error?: string, online = false): void {
  leaveAll();
  menu.setContext({});
  const seed = seedParam ? Number(seedParam) : randomSeed();
  warmUp(online || error ? undefined : seed);
  const theme = online || error || view !== '3d' ? null : themeOf(seed);
  renderSetup(host, previous, theme, moodOf(seed), (seats) => void startGame(seats, seed), {
    create: (name) =>
      void createRoom()
        .then((code) => joinRoom(code, name))
        .catch(() => showSetup(previous, say("Couldn't reach the game server. Try again in a moment."))),
    join: (code, name) => joinRoom(code, name),
    error,
    focus: online || !!error,
  }, showHub);
}

/** Lobby, then the online game, for one room; the server decides which of the two to show. */
function joinRoom(code: string, name: string): void {
  current?.dispose();
  current = null;
  room?.close();
  setRoomParam(code);
  const net = new OnlineRoom(code, name);
  room = net;
  let you: PlayerId | null = null;
  let lastRoom: RoomView | null = null;
  let lobby: Lobby | null = null;
  /** Up instead of the waiting room while the player looks around the hub; they keep their seat. */
  let hub: Hub | null = null;
  let game: Promise<Game> | null = null;
  /** The match on screen; a state from another one means a rematch has started. */
  let playing: number | null = null;
  const leave = showHub;
  // Coins need a profile to go to, so everyone who sits down gets one.
  net.profile = () => wallet.code;
  void wallet.open().catch(() => {});
  // The room only needs to hear about cards and dice; coins it counts itself.
  let brought = '';
  const tellGear = () => {
    const now = JSON.stringify([wallet.code, wallet.profile?.loadout, wallet.profile?.cards, wallet.profile?.levels]);
    if (now === brought) return;
    brought = now;
    net.sendProfile();
  };
  net.whenClosed(wallet.onChange(tellGear));
  menu.setContext({ leave: { label: say('Leave room'), run: leave }, line: net });
  menu.setVoice(null);

  const endGame = () => {
    if (!game) return;
    void game.then((g) => g.dispose());
    game = null;
    current = null;
    menu.setContext({ leave: { label: say('Leave room'), run: leave }, line: net });
  };

  const showLobby = (view: RoomView, back = false) => {
    endGame();
    warmUp();
    if (hub) return hub.setRoom(view);
    lobby ??= new Lobby(host, code, {
      rename: (n) => {
        setNickname(n);
        net.rename(n);
      },
      setSeats: (count) => net.send({ t: 'seats', count }),
      setTeams: (on) => net.send({ t: 'teams', on }),
      setClassic: (on) => net.send({ t: 'classic', on }),
      wear: () => openShop('cards'),
      sit: (seat) => net.send({ t: 'sit', seat }),
      start: () => net.send({ t: 'start' }),
      hub: lookAround,
      leave,
    }, you && voiceOffered() ? net.voice : null, back);
    lobby.update(view, you);
  };

  /** The hub without giving up the seat: the call goes on, and the match fetches the player when it starts. */
  const lookAround = () => {
    if (!lastRoom || lastRoom.phase !== 'lobby') return;
    lobby = null;
    menu.setContext({ bare: true, leave: { label: say('Leave room'), run: leave } });
    hub = renderHub(host, { play: toRoom, online: toRoom, shop: openShop, save: openSaving, renamed: () => net.rename(nickname()) }, { code, voice: you && voiceOffered() ? net.voice : null, back: toRoom });
    hub.setRoom(lastRoom);
    hub.setCall(net.voice.inCall);
  };
  const toRoom = () => {
    hub = null;
    menu.setContext({ leave: { label: say('Leave room'), run: leave }, line: net });
    if (lastRoom) showLobby(lastRoom, true);
    showCall();
  };

  /** Who dropped out and who is on auto play. */
  const showSeats = (g: Game, view: RoomView) => {
    g.setRoom(view);
    g.setCall(net.voice.inCall);
    for (const s of view.seats) {
      g.setPresence(s.id, s.kind !== 'human' || s.connected);
      g.setAuto(s.id, s.kind === 'human' && !!s.auto);
    }
  };

  const openGame = async (first: StateMessage, rematch: boolean): Promise<Game> => {
    // Coming straight from the lobby or the last match means this one just began; anyone joining later goes straight to the board.
    const fresh = !!lobby || !!hub || rematch;
    lobby = null;
    hub = null;
    closeShop();
    closeNote();
    const make3D = await loadBoard3D(first.state.seed, PATIENCE_ONLINE_MS, TRIP_ONLINE_MS, first.state.players.map((p) => p.gear), () => fresh && performance.now() - first.receivedAt < INTRO_GRACE_MS);
    if (room !== net) return new Promise<never>(() => {});
    const seats: Seat[] = first.state.players.map((p) => {
      const seat = lastRoom?.seats.find((s) => s.id === p.id);
      return { id: p.id, name: p.name, token: p.token, bot: seat?.kind === 'bot', gear: p.gear, you: p.id === you, team: p.team };
    });
    const g = new Game(host, seats, first.state.seed, make3D, () => {}, () => {}, leave, {
      you,
      initial: first.state,
      send: (action) => net.send({ t: 'action', action }),
      setAuto: (on) => net.send({ t: 'auto', on }),
      onAgain: (on) => net.send({ t: 'rematch', on }),
      onRoom: () => net.send({ t: 'lobby' }),
      emote: (emote) => net.send({ t: 'emote', emote }),
      onLeave: leave,
    });
    current = g;
    expose(g);
    menu.setContext({ board: g.boardView, auto: you ? g.auto : null, leave: { label: say('Leave room'), run: leave }, line: net });
    g.start();
    void voyage?.reveal();
    if (lastRoom) showSeats(g, lastRoom);
    return g;
  };

  /** Who is in the call and who is talking, on the cards of whichever screen is up. */
  const showCall = () => {
    lobby?.setCall(net.voice.inCall);
    hub?.setCall(net.voice.inCall);
    current?.setCall(net.voice.inCall);
  };
  net.voice.onSeats = showCall;
  net.onWelcome = (y) => {
    const first = you === null;
    you = y;
    // Voice is for the people at the table; watchers have no seat to talk from.
    menu.setVoice(y && voiceOffered() ? net.voice : null);
    if (first && y) net.voice.rejoin();
  };
  net.onRoom = (view) => {
    lastRoom = view;
    if (view.phase === 'lobby') showLobby(view);
    else void game?.then((g) => showSeats(g, view));
    net.voice.update(view, you);
  };
  net.onState = (msg) => {
    const rematch = !!game && playing !== msg.state.seed;
    if (rematch) endGame();
    playing = msg.state.seed;
    game ??= openGame(msg, rematch);
    void game.then((g) => g.receive(msg));
  };
  net.onEmote = (from, emote) => void game?.then((g) => g.showEmote(from, emote));
  net.onReward = (reward) => {
    wallet.paid(reward);
    void game?.then((g) => g.setReward(reward));
  };
  net.onError = (message) => void game?.then((g) => g.rejected(message));
  net.onLink = (up) => {
    lobby?.setLink(up);
    document.body.classList.toggle('is-offline', !up);
  };
  net.onClosed = (reason) => {
    if (reason === 'not-found') showSetup(null, say`There's no room with the code ${code}.`);
    else {
      current?.dispose();
      current = null;
      host.replaceChildren(
        el('main', { class: 'screen' }, el('div', { class: 'postcard' }, el('h2', { class: 'postcard__title' }, say('Opened in another tab')), el('p', { class: 'postcard__sub' }, say('This room is now playing in a newer tab or window.')))),
      );
    }
  };
}

const languageChanged = takeLanguageReturn();
const roomParam = params.get('room')?.toUpperCase() ?? '';
// Any button press makes a soft click.
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button')) sound.play('click');
});

preventPageZoom();
if (CODE_PATTERN.test(roomParam)) joinRoom(roomParam, nickname());
else if (signedIn || languageChanged) showHub();
else showHome();
if (signedIn) void finishSignIn(signedIn.ticket);
