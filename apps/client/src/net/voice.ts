import type { PlayerId } from '@dicenasty/engine';
import type { ClientMessage, RoomView } from '@dicenasty/room';
import { sound } from '../audio/sound';

/**
 * Voice chat for an online room. Everyone who joins talks straight to everyone else who did (at most three links),
 * so the audio never passes the game server: the room's socket only carries the few signals two browsers need to
 * find each other. People are told apart by the number the room gives them on joining, which moves along when they
 * change seats. Ported from the kitchen game Chef Intern.
 */

/** What two browsers tell each other through the room. `e` numbers each attempt, so leftovers of an old one are ignored. */
interface Signal {
  e: number;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  /** From the answering side when the link broke: the offering side should start afresh. */
  restart?: true;
}

interface Meter {
  analyser: AnalyserNode;
  source: MediaStreamAudioSourceNode;
  data: Uint8Array<ArrayBuffer>;
  /** Smoothed loudness, so the marks don't flicker between words. */
  level: number;
}

interface Peer {
  id: number;
  pc: RTCPeerConnection;
  epoch: number;
  /** Addresses that arrived before the other side's description, which has to come first. */
  queued: RTCIceCandidateInit[];
  audio: HTMLAudioElement;
  meter: Meter | null;
  retry: number;
}

/** `listening` means in the call without a microphone, because it is missing or was refused. */
export type VoiceState = 'off' | 'connecting' | 'live' | 'muted' | 'listening';

/** What the others hear of someone in the call: nothing (muted, or no microphone), or an open one that may be talking. */
export type Heard = 'muted' | 'open' | 'talking';

const FALLBACK_ICE: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
/** Relay credentials last a day; they are fetched again well before that. */
const ICE_REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = [1_000, 2_500, 5_000, 10_000];
/** Loudness (0 to 1) from which someone counts as talking, and how slowly it fades. */
const TALKING_LEVEL = 0.035;
const LEVEL_DECAY = 0.82;
const METER_MS = 90;
const KEY = 'dicenasty:voice';

/** Browsers only open the microphone on https or localhost; elsewhere the voice chat isn't offered at all. */
export const voiceOffered = (): boolean => 'RTCPeerConnection' in window && !!navigator.mediaDevices?.getUserMedia;

const isSignal = (data: unknown): data is Signal => typeof data === 'object' && data !== null && typeof (data as Signal).e === 'number';

export class Voice {
  /** Something about the call changed; the buttons redraw. */
  private readonly listeners = new Set<() => void>();
  /** Who is in the call and who is talking, by seat. */
  onSeats: () => void = () => {};

  /** What the player asked for, and whether they have really joined (microphone asked for, servers fetched). */
  private wanted = false;
  private on = false;
  /** Counts every switch, so a slow permission prompt can't win over a later choice. */
  private toggles = 0;
  private _muted = false;
  /** Our number in the call, and the others', from the latest room. */
  private me: number | null = null;
  private others = new Set<number>();
  private seats = new Map<number, { seat: PlayerId; muted: boolean }>();
  /** What the room last heard about our microphone. */
  private toldMuted = false;

  /** The open microphone, held only while it is needed, so the phone's recording mark goes out when it isn't. */
  private mic: MediaStream | null = null;
  private micMeter: Meter | null = null;
  private micAllowed = false;
  /** Whether the microphone was ever opened; until then we don't know if we may. */
  private micChecked = false;
  private micOpening = false;

  private context: AudioContext | null = null;
  private ice: { servers: RTCIceServer[]; at: number } | null = null;
  private iceLoading: Promise<RTCIceServer[]> | null = null;
  private nextEpoch = 1;
  private readonly peers = new Map<number, Peer>();
  /** Failed attempts in a row per link, for waiting longer each time. */
  private readonly attempts = new Map<number, number>();
  private readonly loud = new Set<number>();
  private closed = false;
  /** Ends what only runs during a call: the loudness check and waking the sound on a tap. */
  private quiet: () => void = () => {};

  constructor(private readonly send: (msg: ClientMessage) => void) {}

  get state(): VoiceState {
    if (!this.wanted) return 'off';
    if (!this.on) return 'connecting';
    if (!this.micAllowed) return 'listening';
    return this._muted ? 'muted' : 'live';
  }

  /** Someone else is in the call, but no link to anyone works yet. */
  get linking(): boolean {
    return this.on && this.others.size > 0 && ![...this.peers.values()].some((p) => p.pc.connectionState === 'connected');
  }

  /** Returns the way to stop listening. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Seats in the call, and what is heard of each right now. Our own follows the button without waiting for the room. */
  get inCall(): Map<PlayerId, Heard> {
    return new Map([...this.seats].map(([id, { seat, muted }]) => [seat, (id === this.me && this.on ? this.silent : muted) ? 'muted' : this.loud.has(id) ? 'talking' : 'open']));
  }

  /** In the call, but nobody hears us. */
  private get silent(): boolean {
    return this._muted || !this.micAllowed;
  }

  /** The button: joins first, after that it mutes and unmutes. Without a microphone it leaves. */
  press(): void {
    if (!this.wanted) this.join();
    else if (this.state === 'listening') this.leave();
    else if (this.on) this.setMuted(!this._muted);
  }

  join(): void {
    localStorage.setItem(KEY, '1');
    void this.setOn(true);
  }

  leave(): void {
    localStorage.setItem(KEY, '0');
    void this.setOn(false);
  }

  /** Someone who had voice on is back in the call in their next room, but muted: nobody is heard by surprise. */
  rejoin(): void {
    if (voiceOffered() && localStorage.getItem(KEY) === '1') void this.setOn(true, true);
  }

  private async setOn(next: boolean, startMuted = false): Promise<void> {
    if (next === this.wanted || this.closed) return;
    this.wanted = next;
    const turn = ++this.toggles;
    this.changed();
    if (!next) {
      this.send({ t: 'voice', on: false });
      this.hangUp();
      return this.changed();
    }
    // Made during the tap, which is what lets phones play the others' voices.
    this.context ??= new AudioContext();
    this.context.resume().catch(() => {});
    this.attend();
    this._muted = startMuted;
    let stream: MediaStream | null = null;
    if (startMuted) sound.setCall('listening');
    else {
      // Asked now, so the permission prompt comes when the player expects it. Joining muted asks on the first unmute.
      stream = await this.openMic().catch(() => null);
      this.micChecked ||= !!stream;
    }
    await this.iceServers();
    if (turn !== this.toggles) return stream?.getTracks().forEach((t) => t.stop());
    this.micAllowed = startMuted || !!stream;
    this.on = true;
    this.keep(stream);
    this.enter();
    this.changed();
  }

  setMuted(next: boolean): void {
    this._muted = next;
    this.changed();
    void this.syncMic(!next && this.on && !this.micChecked);
  }

  /** A fresh connection to the room: its old links are gone, and the room is told again that voice is on. */
  reconnected(): void {
    this.closeAll();
    if (this.on) this.enter();
  }

  /** Brings the links in line with who is in the call. */
  update(room: RoomView, you: PlayerId | null): void {
    const me = room.seats.find((s) => s.id === you)?.voice ?? null;
    this.seats = new Map(room.seats.flatMap((s) => (s.voice === null ? [] : [[s.voice, { seat: s.id, muted: s.muted }] as const])));
    const next = new Set([...this.seats.keys()].filter((id) => id !== me));
    if (me !== this.me) this.closeAll();
    this.me = me;
    this.others = next;
    this.onSeats();
    if (!this.on || me === null) return;
    void this.syncMic();
    for (const id of [...this.peers.keys()]) if (!next.has(id)) this.closePeer(id);
    for (const id of next) if (!this.peers.has(id) && this.offers(id)) void this.offer(id).catch(() => {});
    this.changed();
  }

  signal(from: number, data: unknown): void {
    if (isSignal(data)) void this.handle(from, data).catch(() => {});
  }

  /** Leaves for good, with the room. The choice is kept for the next one. */
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.wanted = false;
    this.toggles++;
    this.hangUp();
    void this.context?.close().catch(() => {});
    this.listeners.clear();
    this.onSeats = () => {};
  }

  private hangUp(): void {
    if (this.on || this.context) sound.setCall('none');
    this.on = false;
    this.quiet();
    this.closeAll();
    this.releaseMic();
    if (this.loud.size) {
      this.loud.clear();
      this.onSeats();
    }
  }

  private attend(): void {
    this.quiet();
    const over = new AbortController();
    const metering = window.setInterval(() => this.measure(), METER_MS);
    // Phones only let audio start on a gesture, and an iPhone counts a touch once the finger lifts.
    for (const gesture of ['pointerdown', 'pointerup', 'click']) {
      addEventListener(gesture, () => this.wake(), { capture: true, signal: over.signal });
    }
    this.quiet = () => {
      over.abort();
      clearInterval(metering);
    };
  }

  private changed(): void {
    if (this.on && this.silent !== this.toldMuted) {
      this.toldMuted = this.silent;
      this.send({ t: 'mute', on: this.silent });
      this.onSeats();
    }
    for (const l of this.listeners) l();
  }

  /** Tells the room that we are in the call, and whether our microphone is on. */
  private enter(): void {
    this.toldMuted = this.silent;
    this.send({ t: 'voice', on: true, muted: this.silent });
  }

  // ---------------------------------------------------------------- microphone

  private track(): MediaStreamTrack | null {
    return this.mic?.getAudioTracks()[0] ?? null;
  }

  private async openMic(): Promise<MediaStream> {
    // An iPhone refuses the microphone to a page that says it only plays media.
    sound.setCall('talking');
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      if (this.wanted) sound.setCall('listening');
      throw err;
    }
  }

  private get micNeeded(): boolean {
    return this.on && !this._muted && this.micAllowed && this.others.size > 0;
  }

  /** Holds on to a microphone that was just opened, or lets go of it while nobody would hear it. */
  private keep(stream: MediaStream | null): void {
    if (stream && this.micNeeded && !this.mic) return this.useMic(stream);
    stream?.getTracks().forEach((t) => t.stop());
    if (!this.mic && this.wanted) sound.setCall('listening');
  }

  /** Opens the microphone or lets go of it. `ask` opens it even while alone, so the prompt comes with the tap. */
  private async syncMic(ask = false): Promise<void> {
    if (!this.micNeeded && !ask) return this.releaseMic();
    if (this.mic || this.micOpening) return;
    this.micOpening = true;
    let stream: MediaStream | null = null;
    try {
      stream = await this.openMic();
      this.micChecked = true;
    } catch {
      // Refused, or there is none: stay in the call as a listener instead of pretending to send.
      this.micAllowed = false;
      this._muted = false;
    }
    this.micOpening = false;
    this.keep(stream);
    this.changed();
    // Things may have changed during the prompt.
    if (this.micNeeded !== !!this.mic) void this.syncMic();
  }

  private useMic(stream: MediaStream): void {
    this.mic = stream;
    this.micMeter = this.meterFor(stream);
    const track = this.track();
    // The phone can take the microphone away, for a call for instance. That shows as muted; unmuting asks again.
    if (track) {
      track.onended = () => {
        if (this.mic !== stream) return;
        this._muted = true;
        this.releaseMic();
        this.changed();
      };
    }
    this.sendMic();
  }

  private releaseMic(): void {
    if (!this.mic) return;
    for (const t of this.mic.getTracks()) {
      t.onended = null;
      t.stop();
    }
    this.micMeter?.source.disconnect();
    this.micMeter = null;
    this.mic = null;
    this.sendMic();
    if (this.wanted) sound.setCall('listening');
  }

  /** Every link sends the current microphone, or silence; neither needs a new agreement. */
  private sendMic(): void {
    for (const peer of this.peers.values()) this.attach(peer);
  }

  private attach(peer: Peer): void {
    const line = peer.pc.getTransceivers()[0];
    if (!line) return;
    if (line.direction !== 'sendrecv') line.direction = 'sendrecv';
    line.sender.replaceTrack(this.track()).catch(() => {});
  }

  // ---------------------------------------------------------------- who is talking

  private meterFor(stream: MediaStream): Meter | null {
    if (!this.context) return null;
    try {
      const source = this.context.createMediaStreamSource(stream);
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      return { analyser, source, data: new Uint8Array(analyser.fftSize), level: 0 };
    } catch {
      return null;
    }
  }

  private measure(): void {
    const before = [...this.loud].join();
    this.loud.clear();
    const hear = (id: number | null, meter: Meter | null) => {
      if (id === null || !meter) return;
      meter.analyser.getByteTimeDomainData(meter.data);
      let sum = 0;
      for (const v of meter.data) sum += ((v - 128) / 128) ** 2;
      meter.level = Math.max(Math.sqrt(sum / meter.data.length), meter.level * LEVEL_DECAY);
      if (meter.level > TALKING_LEVEL) this.loud.add(id);
    };
    hear(this.me, this.micMeter);
    for (const peer of this.peers.values()) hear(peer.id, peer.meter);
    if ([...this.loud].join() !== before) this.onSeats();
  }

  private wake(): void {
    if (!this.wanted) return;
    if (this.context?.state !== 'running') this.context?.resume().catch(() => {});
    for (const { audio } of this.peers.values()) if (audio.paused && audio.srcObject) audio.play().catch(() => {});
  }

  // ---------------------------------------------------------------- links

  private iceServers(): Promise<RTCIceServer[]> {
    if (this.ice && performance.now() - this.ice.at < ICE_REFRESH_MS) return Promise.resolve(this.ice.servers);
    this.iceLoading ??= fetch('/api/turn')
      .then((res) => (res.ok ? (res.json() as Promise<{ iceServers?: RTCIceServer[] }>) : null))
      .then((body) => {
        const servers = body?.iceServers?.length ? body.iceServers : FALLBACK_ICE;
        this.ice = { servers, at: performance.now() };
        return servers;
      })
      .catch(() => FALLBACK_ICE)
      .finally(() => (this.iceLoading = null));
    return this.iceLoading;
  }

  /** Of two people the one who joined first offers the link, so they never both do. */
  private offers(id: number): boolean {
    return this.me !== null && this.me < id;
  }

  private tell(peer: Peer, data: Omit<Signal, 'e'>): void {
    this.send({ t: 'rtc', to: peer.id, data: { e: peer.epoch, ...data } });
  }

  private closePeer(id: number): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    clearTimeout(peer.retry);
    peer.pc.onicecandidate = peer.pc.ontrack = peer.pc.onconnectionstatechange = null;
    peer.pc.close();
    peer.meter?.source.disconnect();
    peer.audio.srcObject = null;
    peer.audio.remove();
    this.peers.delete(id);
  }

  private closeAll(): void {
    for (const id of [...this.peers.keys()]) this.closePeer(id);
    this.attempts.clear();
  }

  /** Made without waiting for anything, so addresses that follow right behind an offer find their link. */
  private createPeer(id: number, epoch: number): Peer {
    this.closePeer(id);
    void this.iceServers();
    const pc = new RTCPeerConnection({ iceServers: this.ice?.servers ?? FALLBACK_ICE });
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.setAttribute('playsinline', '');
    audio.hidden = true;
    document.body.append(audio);
    const peer: Peer = { id, pc, epoch, queued: [], audio, meter: null, retry: 0 };
    this.peers.set(id, peer);
    pc.onicecandidate = (e) => {
      if (e.candidate) this.tell(peer, { candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      audio.srcObject = stream;
      audio.play().catch(() => {});
      peer.meter?.source.disconnect();
      peer.meter = this.meterFor(stream);
    };
    pc.onconnectionstatechange = () => {
      this.changed();
      if (pc.connectionState === 'connected') this.attempts.delete(id);
      if (pc.connectionState !== 'failed') return;
      if (this.offers(id)) this.retry(peer);
      else this.tell(peer, { restart: true });
    };
    return peer;
  }

  private async offer(id: number): Promise<void> {
    if (!this.on || !this.others.has(id)) return;
    const peer = this.createPeer(id, this.nextEpoch++);
    peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
    this.attach(peer);
    await peer.pc.setLocalDescription();
    if (this.peers.get(id) === peer) this.tell(peer, { sdp: peer.pc.localDescription!.toJSON() });
  }

  /** Tries a broken link again, waiting longer after each failure in a row. */
  private retry(peer: Peer): void {
    const n = this.attempts.get(peer.id) ?? 0;
    this.attempts.set(peer.id, n + 1);
    clearTimeout(peer.retry);
    peer.retry = window.setTimeout(() => void this.offer(peer.id).catch(() => {}), RETRY_MS[Math.min(n, RETRY_MS.length - 1)]);
  }

  private flush(peer: Peer): void {
    for (const c of peer.queued.splice(0)) peer.pc.addIceCandidate(c).catch(() => {});
  }

  private async handle(from: number, data: Signal): Promise<void> {
    if (!this.on || !this.others.has(from)) return;
    if (data.sdp?.type === 'offer') {
      if (this.offers(from)) return;
      // An offer is only sent when starting afresh, so it always replaces the old link.
      const peer = this.createPeer(from, data.e);
      await peer.pc.setRemoteDescription(data.sdp);
      this.attach(peer);
      this.flush(peer);
      await peer.pc.setLocalDescription();
      if (this.peers.get(from) === peer) this.tell(peer, { sdp: peer.pc.localDescription!.toJSON() });
      return;
    }
    const peer = this.peers.get(from);
    if (!peer || peer.epoch !== data.e) return;
    if (data.restart) {
      if (this.offers(from)) this.retry(peer);
    } else if (data.sdp?.type === 'answer' && peer.pc.signalingState === 'have-local-offer') {
      await peer.pc.setRemoteDescription(data.sdp);
      this.flush(peer);
    } else if (data.candidate) {
      if (peer.pc.remoteDescription) peer.pc.addIceCandidate(data.candidate).catch(() => {});
      else peer.queued.push(data.candidate);
    }
  }
}
