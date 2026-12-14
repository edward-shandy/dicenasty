import './style.css';
import type { PlayerId } from '@dicenasty/engine';
import { CODE_PATTERN } from '@dicenasty/room';
import type { RoomView } from '@dicenasty/room';
import { sound } from './audio/sound';
import { Game } from './game';
import { OnlineRoom, createRoom } from './net/online';
import type { StateMessage } from './net/online';
import { webglAvailable } from './three/webgl';
import type { BoardRenderer } from './view/renderer';
import { SPEED, el } from './view/dom';
import type { Seat } from './view/hud';
import { preventPageZoom } from './view/fullscreen';
import { showHelp } from './view/help';
import { renderHome } from './view/home';
import { Lobby } from './view/lobby';
import { Menu } from './view/menu';
import { renderSetup, savedName } from './view/setup';

const host = document.getElementById('app')!;
document.documentElement.style.setProperty('--hop', `${Math.round(150 / SPEED)}ms`);

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');

const view: '2d' | '3d' = params.get('view') === '2d' || !webglAvailable() ? '2d' : '3d';
let current: Game | null = null;
let room: OnlineRoom | null = null;
const menu = new Menu();

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** Three.js only downloads once a 3D game starts, so the setup screen and the 2D board stay light. */
const loadBoard3D = (): Promise<(() => BoardRenderer) | null> =>
  view === '3d'
    ? Promise.all([import('./three/board3d'), import('./three/kit')]).then(async ([{ Board3D }, { preloadKit }]) => {
        await preloadKit();
        return () => new Board3D();
      })
    : Promise.resolve(null);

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
  const make3D = await loadBoard3D();
  const game = new Game(host, seats, seed, make3D, (s, sd) => void startGame(s, sd), showSetup);
  current = game;
  expose(game);
  menu.setContext({ board: game.boardView, leave: { label: 'Leave game', run: () => showHome() } });
  game.start();
}

/** Drops whatever game or room is running and clears the room from the address bar. */
function leaveAll(): void {
  current?.dispose();
  current = null;
  room?.close();
  room = null;
  setRoomParam(null);
}

function showHome(): void {
  leaveAll();
  menu.setContext({});
  renderHome(host, {
    play: () => showSetup(),
    online: () => showSetup(null, undefined, true),
    help: showHelp,
  });
}

function showSetup(previous: Seat[] | null = null, error?: string, online = false): void {
  leaveAll();
  menu.setContext({});
  renderSetup(host, previous, (seats) => void startGame(seats, seedParam ? Number(seedParam) : undefined), {
    create: (name) =>
      void createRoom()
        .then((code) => joinRoom(code, name))
        .catch(() => showSetup(previous, "Couldn't reach the game server. Try again in a moment.")),
    join: (code, name) => joinRoom(code, name),
    error,
    focus: online || !!error,
  }, showHome);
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
  let game: Promise<Game> | null = null;
  const leave = () => showHome();
  menu.setContext({ leave: { label: 'Leave room', run: leave } });

  const showLobby = (view: RoomView) => {
    if (game) {
      void game.then((g) => g.dispose());
      game = null;
      current = null;
      menu.setContext({ leave: { label: 'Leave room', run: leave } });
    }
    lobby ??= new Lobby(host, code, {
      rename: (n) => {
        localStorage.setItem('dicenasty:name', n);
        net.rename(n);
      },
      setSeats: (count) => net.send({ t: 'seats', count }),
      start: () => net.send({ t: 'start' }),
      leave,
    });
    lobby.update(view, you);
  };

  const openGame = async (first: StateMessage): Promise<Game> => {
    lobby = null;
    const make3D = await loadBoard3D();
    const seats: Seat[] = first.state.players.map((p) => {
      const seat = lastRoom?.seats.find((s) => s.id === p.id);
      return { id: p.id, name: p.name, token: p.token, bot: seat?.kind === 'bot', you: p.id === you };
    });
    const g = new Game(host, seats, first.state.seed, make3D, () => {}, () => {}, {
      you,
      initial: first.state,
      send: (action) => net.send({ t: 'action', action }),
      onAgain: () => net.send({ t: 'rematch' }),
      onLeave: leave,
    });
    current = g;
    expose(g);
    menu.setContext({ board: g.boardView, leave: { label: 'Leave room', run: leave } });
    g.start();
    if (lastRoom) for (const s of lastRoom.seats) g.setPresence(s.id, s.kind !== 'human' || s.connected);
    return g;
  };

  net.onWelcome = (y) => (you = y);
  net.onRoom = (view) => {
    lastRoom = view;
    if (view.phase === 'lobby') showLobby(view);
    else void game?.then((g) => view.seats.forEach((s) => g.setPresence(s.id, s.kind !== 'human' || s.connected)));
  };
  net.onState = (msg) => {
    game ??= openGame(msg);
    void game.then((g) => g.receive(msg));
  };
  net.onError = (message) => void game?.then((g) => g.rejected(message));
  net.onLink = (up) => {
    lobby?.setLink(up);
    document.body.classList.toggle('is-offline', !up);
  };
  net.onClosed = (reason) => {
    if (reason === 'not-found') showSetup(null, `There's no room with the code ${code}.`);
    else {
      current?.dispose();
      current = null;
      host.replaceChildren(
        el('main', { class: 'screen' }, el('div', { class: 'postcard setup' }, el('h2', { class: 'postcard__title' }, 'Opened in another tab'), el('p', { class: 'postcard__sub' }, 'This room is now playing in a newer tab or window.'))),
      );
    }
  };
}

const roomParam = params.get('room')?.toUpperCase() ?? '';
// Any button press makes a soft click.
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button')) sound.play('click');
});

preventPageZoom();
if (CODE_PATTERN.test(roomParam)) joinRoom(roomParam, savedName());
else showHome();
