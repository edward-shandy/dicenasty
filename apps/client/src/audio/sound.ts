/**
 * Music and sound effects, all synthesised with Web Audio, so there are no audio files to download.
 * The music is an original island-pop loop: steel-drum melody, marimba arpeggios, off-beat chord stabs,
 * bass and shaker, scheduled a little ahead of time so it stays in step even when the page is busy.
 */

import type { DieId } from '@dicenasty/engine';
import { Ambience, type Place } from './ambience';

const MUTE_KEY = 'dicenasty:muted';
const MUSIC_KEY = 'dicenasty:music-off';
const SFX_KEY = 'dicenasty:sfx-off';

const BPM = 104;
const STEP = 60 / BPM / 4;
const BAR = 16;
const LOOKAHEAD = 0.12;
const MUSIC_LEVEL = 0.2;
/** How much of the music is left while people talk. */
const MUSIC_IN_CALL = 0.4;
const SFX_LEVEL = 0.55;
const SEA_LEVEL = 0.45;

/** What each kind of die is made of, by ear: how high it knocks, and the note that rings on after it. */
const KNOCK: Record<DieId, { pitch: number; ring: number }> = {
  ivory: { pitch: 1, ring: 0 },
  jade: { pitch: 1.2, ring: 1_480 },
  ice: { pitch: 1.55, ring: 2_640 },
  lava: { pitch: 0.7, ring: 0 },
  sakura: { pitch: 1.35, ring: 1_760 },
  star: { pitch: 1.25, ring: 1_976 },
  genesis: { pitch: 1.4, ring: 2_349 },
};

export type Effect = 'click' | 'dice' | 'hop' | 'coin' | 'buy' | 'rent' | 'takeover' | 'fortune' | 'festival' | 'bankrupt' | 'turn' | 'win' | 'lose' | 'stranded' | 'fly' | 'target' | 'salary' | 'set' | 'reach' | 'emote';

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);
const read = (key: string): boolean => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const write = (key: string, on: boolean): void => {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    // The choice still holds for this visit.
  }
};

// F – Dm – B♭ – C, the progression every bar of the loop follows.
const CHORDS = [
  { bass: 41, stab: [57, 60, 65], arp: [53, 57, 60, 65, 69, 72] },
  { bass: 38, stab: [57, 62, 65], arp: [50, 53, 57, 62, 65, 69] },
  { bass: 34, stab: [58, 62, 65], arp: [46, 50, 53, 58, 62, 65] },
  { bass: 36, stab: [55, 60, 64], arp: [48, 52, 55, 60, 64, 67] },
];

/** Eight bars of melody: [step in bar, note, length in steps]. */
const MELODY: [number, number, number][][] = [
  [[0, 72, 2], [2, 74, 2], [4, 72, 2], [6, 69, 4], [12, 65, 2], [14, 67, 2]],
  [[0, 69, 3], [3, 67, 1], [4, 65, 2], [6, 62, 6], [14, 65, 2]],
  [[0, 67, 2], [2, 69, 2], [4, 70, 2], [6, 74, 4], [10, 72, 2], [12, 70, 2], [14, 69, 2]],
  [[0, 67, 6], [8, 64, 2], [10, 65, 2], [12, 67, 4]],
  [[0, 72, 2], [2, 74, 2], [4, 77, 4], [8, 76, 2], [10, 74, 2], [12, 72, 4]],
  [[0, 74, 3], [3, 72, 1], [4, 69, 4], [8, 65, 2], [10, 67, 2], [12, 69, 4]],
  [[0, 70, 2], [2, 69, 2], [4, 67, 2], [6, 65, 2], [8, 62, 4], [12, 67, 4]],
  [[0, 64, 4], [4, 67, 4], [8, 72, 8]],
];
const ARP_ORDER = [0, 2, 1, 3, 2, 4, 3, 5];
const SHAKER = [0.5, 0.15, 0.3, 0.15];

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  /** The sea and the shore; it follows the sound effects switch, but fades like music. */
  private seaBus!: GainNode;
  private place: Place | null = null;
  private ambience: Ambience | null = null;
  private noise!: AudioBuffer;
  private step = 0;
  private nextTime = 0;
  private _muted = read(MUTE_KEY);
  private _music = !read(MUSIC_KEY);
  private _sfx = !read(SFX_KEY);
  private readonly listeners = new Set<() => void>();

  constructor() {
    // Tests import this module outside a browser; there is nothing to listen to there.
    if (typeof window === 'undefined') return;
    // Browsers only allow audio after a gesture, and an iPhone counts a touch only once the finger lifts. A call or
    // another app can also stop the sound at any time, so every gesture checks, not just the first.
    const wake = () => {
      if (this.ctx?.state !== 'running') this.start();
    };
    for (const gesture of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(gesture, wake, true);
    document.addEventListener('visibilitychange', () => {
      // Out of sight the audio stops for good, not just silent: it would keep the phone's processor awake.
      if (document.hidden) void this.ctx?.suspend();
      else this.resume();
      this.apply();
    });
  }

  private call: 'none' | 'listening' | 'talking' = 'none';

  get muted(): boolean {
    return this._muted;
  }
  get musicOn(): boolean {
    return this._music;
  }
  get sfxOn(): boolean {
    return this._sfx;
  }

  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  toggleMute(): void {
    this._muted = !this._muted;
    write(MUTE_KEY, this._muted);
    this.changed();
  }
  toggleMusic(): void {
    this._music = !this._music;
    write(MUSIC_KEY, !this._music);
    this.changed();
  }
  toggleSfx(): void {
    this._sfx = !this._sfx;
    write(SFX_KEY, !this._sfx);
    this.changed();
  }

  private changed(): void {
    this.claimSpeaker();
    this.apply();
    for (const l of this.listeners) l();
  }

  /** Runs again after a pause, whoever caused it: Safari calls a pause by the phone "interrupted". */
  private resume(): void {
    // Refused without a gesture; the next one tries again.
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  /**
   * An iPhone in silent mode mutes web pages unless they say they play media, as a video does. That also pauses the
   * player's own music, so the game only says so while it has something to play.
   */
  private claimSpeaker(): void {
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    // The microphone only opens for a page that says it records too.
    const plays = this.call !== 'none' || (!this._muted && (this._music || this._sfx));
    if (session) session.type = this.call === 'talking' ? 'play-and-record' : plays ? 'playback' : 'ambient';
  }

  /** The voice chat: the music steps back during a call, and an iPhone is told whether the microphone is on. */
  setCall(call: 'none' | 'listening' | 'talking'): void {
    if (this.call === call) return;
    this.call = call;
    this.claimSpeaker();
    this.apply();
  }

  private start(): void {
    this.claimSpeaker();
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 3;
      this.master.connect(comp).connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.seaBus = ctx.createGain();
      this.seaBus.gain.value = 0;
      this.seaBus.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.nextTime = ctx.currentTime + 0.1;
      window.setInterval(() => this.schedule(), 25);
      this.setPlace(this.place);
    }
    this.resume();
    this.apply();
  }

  /** The match's world and hour, or null when no match is on. */
  setPlace(place: Place | null): void {
    this.place = place;
    this.ambience?.stop();
    this.ambience = null;
    if (!place || !this.ctx) return;
    this.ambience = new Ambience(this.ctx, this.seaBus, place);
    this.ambience.live(() => this.ctx?.state === 'running' && !this._muted && this._sfx && !document.hidden);
  }

  /** Fades the buses to match the switches; hidden pages go quiet. */
  private apply(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const audible = !this._muted && !document.hidden;
    const now = ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(audible && this._music ? MUSIC_LEVEL * (this.call === 'none' ? 1 : MUSIC_IN_CALL) : 0, now, 0.25);
    this.sfxBus.gain.setTargetAtTime(audible && this._sfx ? SFX_LEVEL : 0, now, 0.02);
    this.seaBus.gain.setTargetAtTime(audible && this._sfx ? SEA_LEVEL : 0, now, 0.4);
  }

  // ---------------------------------------------------------------- music

  private schedule(): void {
    const ctx = this.ctx!;
    if (document.hidden) return;
    if (this.musicBus.gain.value < 0.001 && !(this._music && !this._muted)) {
      // Silent: keep the clock moving without scheduling notes.
      this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.05);
      return;
    }
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % (BAR * 16);
    }
  }

  private playStep(step: number, t: number): void {
    const bar = Math.floor(step / BAR);
    const s = step % BAR;
    const chord = CHORDS[bar % 4];
    const breakdown = bar >= 8;
    const out = this.musicBus;

    // Bass: calypso push on 1, the "and" of 2, and 4.
    if (s === 0 || s === 6 || s === 12) this.tone(out, midi(chord.bass + (s === 6 ? 7 : 0)), t, STEP * (s === 6 ? 2 : 3), 'triangle', 0.5, 0.01);
    // Off-beat chord stabs.
    if (s % 4 === 2) for (const n of chord.stab) this.tone(out, midi(n), t, STEP * 0.8, 'triangle', 0.05, 0.005);
    // Marimba arpeggio on eighths, busier in the breakdown.
    if (s % 2 === 0 || breakdown) {
      const i = ARP_ORDER[(breakdown ? s : s / 2) % ARP_ORDER.length];
      this.marimba(out, midi(chord.arp[i] + 12), t, breakdown ? 0.11 : 0.08);
    }
    // Shaker on sixteenths.
    this.hat(out, t, SHAKER[s % 4] * 0.12);
    // Steel-drum melody over the first eight bars.
    if (!breakdown) for (const [at, note, len] of MELODY[bar]) if (at === s) this.steel(out, midi(note), t, len * STEP);
    // A soft pad holds the chord through the breakdown.
    if (breakdown && s === 0) for (const n of chord.stab) this.tone(out, midi(n - 12), t, STEP * 15, 'sine', 0.05, 0.4);
  }

  private tone(out: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, level: number, attack: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setTargetAtTime(0, t + Math.max(attack, dur * 0.6), dur * 0.25 + 0.02);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.6);
  }

  private marimba(out: AudioNode, freq: number, t: number, level: number): void {
    const ctx = this.ctx!;
    for (const [mult, amp, decay] of [
      [1, 1, 0.35],
      [4, 0.25, 0.06],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = freq * mult;
      g.gain.setValueAtTime(level * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    }
  }

  private steel(out: AudioNode, freq: number, t: number, dur: number): void {
    const ctx = this.ctx!;
    const decay = Math.min(1.2, dur + 0.35);
    for (const [mult, amp] of [
      [1, 0.2],
      [2, 0.09],
      [3.01, 0.05],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = freq * mult;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay * (mult === 1 ? 1 : 0.5));
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    }
  }

  private hat(out: AudioNode, t: number, level: number, dur = 0.05, freq = 7_000): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp).connect(g).connect(out);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  // ---------------------------------------------------------------- effects

  play(effect: Effect): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this._sfx || this._muted) return;
    const t = ctx.currentTime + 0.01;
    const out = this.sfxBus;
    const notes = (list: number[], gap: number, fn: (f: number, at: number) => void) => list.forEach((n, i) => fn(midi(n), t + i * gap));
    switch (effect) {
      case 'click':
        this.tone(out, 1_300, t, 0.04, 'sine', 0.25, 0.002);
        return;
      case 'hop':
        this.marimba(out, midi(79), t, 0.18);
        return;
      case 'dice':
        for (let i = 0; i < 9; i++) this.hat(out, t + i * 0.055 + Math.random() * 0.02, 0.5 * (1 - i / 10), 0.03, 2_500 + Math.random() * 2_000);
        return;
      case 'coin':
        notes([83, 88], 0.07, (f, at) => this.tone(out, f, at, 0.18, 'square', 0.07, 0.003));
        return;
      case 'target':
        notes([76, 83], 0.08, (f, at) => this.marimba(out, f, at, 0.26));
        return;
      case 'salary':
        // A purse emptied onto the table: a rising run with coins ringing over it.
        notes([72, 76, 79, 84, 88], 0.06, (f, at) => this.steel(out, f, at, 0.28));
        for (let i = 0; i < 9; i++) this.tone(out, midi(91 + ((i * 5) % 9)), t + 0.12 + i * 0.065, 0.12, 'square', 0.035, 0.002);
        return;
      case 'set':
        notes([60, 67, 72, 76, 79, 84], 0.09, (f, at) => this.steel(out, f, at, 0.45));
        notes([60, 64, 67, 72], 0.0, (f, at) => this.tone(out, f, at + 0.54, 1.1, 'triangle', 0.13, 0.02));
        this.hat(out, t + 0.54, 0.45, 0.6, 5_000);
        return;
      case 'buy':
        notes([72, 76, 79, 84], 0.07, (f, at) => this.steel(out, f, at, 0.3));
        return;
      case 'rent':
        notes([88, 83, 79], 0.06, (f, at) => this.tone(out, f, at, 0.14, 'square', 0.06, 0.003));
        return;
      case 'takeover':
        notes([55, 58, 62], 0.0, (f, at) => this.tone(out, f, at, 0.5, 'sawtooth', 0.06, 0.02));
        notes([67, 70, 74], 0.0, (f, at) => this.tone(out, f, at + 0.18, 0.6, 'sawtooth', 0.05, 0.02));
        return;
      case 'fortune':
        notes([84, 88, 91, 96, 100], 0.045, (f, at) => this.marimba(out, f, at, 0.2));
        return;
      case 'festival':
        notes([72, 76, 79, 84, 79, 84, 88], 0.06, (f, at) => this.steel(out, f, at, 0.25));
        this.hat(out, t, 0.4, 0.4, 4_000);
        return;
      case 'bankrupt':
        notes([67, 63, 60, 55], 0.16, (f, at) => this.tone(out, f, at, 0.3, 'triangle', 0.25, 0.01));
        return;
      case 'stranded':
        notes([72, 67, 64], 0.12, (f, at) => this.steel(out, f, at, 0.3));
        return;
      case 'fly':
        notes([60, 64, 67, 72, 76], 0.05, (f, at) => this.tone(out, f, at, 0.15, 'sine', 0.2, 0.01));
        return;
      case 'turn':
        notes([79, 84], 0.11, (f, at) => this.marimba(out, f, at, 0.3));
        return;
      case 'reach':
        // An alarm bell with a drum roll under it.
        for (let i = 0; i < 3; i++) notes([88, 81], 0.13, (f, at) => this.steel(out, f, at + i * 0.3, 0.24));
        notes([45, 52, 57], 0.0, (f, at) => this.tone(out, f, at, 1.1, 'sawtooth', 0.05, 0.05));
        for (let i = 0; i < 14; i++) this.hat(out, t + i * 0.065, 0.08 + i * 0.016, 0.05, 3_000);
        return;
      case 'emote':
        notes([79, 86], 0.06, (f, at) => this.marimba(out, f, at, 0.3));
        return;
      case 'win':
        notes([72, 76, 79, 84, 79, 84, 88], 0.11, (f, at) => this.steel(out, f, at, 0.5));
        notes([48, 55, 60], 0.0, (f, at) => this.tone(out, f, at + 0.66, 1.4, 'triangle', 0.15, 0.02));
        return;
      case 'lose':
        // The same steel drum, walking down and settling on a warm chord rather than a sour one.
        notes([76, 74, 72, 67, 69, 65], 0.2, (f, at) => this.steel(out, f, at, 0.4));
        notes([41, 48, 57, 64], 0.0, (f, at) => this.tone(out, f, at + 1.25, 1.6, 'triangle', 0.11, 0.05));
        return;
    }
  }

  /** Two dice rattling in a closed hand, just before the throw. */
  rattle(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this._sfx || this._muted) return;
    for (let i = 0; i < 4; i++) this.hat(this.sfxBus, ctx.currentTime + i * 0.05 + Math.random() * 0.015, 0.16 + i * 0.03, 0.025, 3_000 + Math.random() * 1_500);
  }

  /** One die knocking on the table (a click with a low thud under it) or on the other die (a bright clack). */
  knock(power: number, table: boolean, kind: DieId): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this._sfx || this._muted) return;
    const t = ctx.currentTime;
    const { pitch, ring } = KNOCK[kind];
    const level = 0.1 + 0.55 * power;
    const wobble = 0.92 + Math.random() * 0.16;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = (table ? 1_900 : 3_600) * pitch * wobble;
    band.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level * 1.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035 + 0.03 * power);
    src.connect(band).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 0.5, 0.1);
    if (table) this.tone(this.sfxBus, 165 * pitch * wobble, t, 0.05 + 0.06 * power, 'sine', level * 0.7, 0.001);
    if (ring || !table) this.tone(this.sfxBus, (ring || 2_300 * pitch) * wobble, t, ring ? 0.22 : 0.03, 'sine', level * (ring ? 0.12 : 0.2), 0.001);
  }

  /** The landing, in the die's own voice; the dearer the die, the fuller it sounds. */
  settle(kind: DieId): void {
    const ctx = this.ctx;
    if (kind === 'ivory' || !ctx || ctx.state !== 'running' || !this._sfx || this._muted) return;
    const out = this.sfxBus;
    const t = ctx.currentTime + 0.01;
    if (kind === 'jade') [79, 86].forEach((n, i) => this.marimba(out, midi(n), t + i * 0.08, 0.26));
    if (kind === 'ice') {
      [91, 96, 100, 103].forEach((n, i) => this.tone(out, midi(n), t + i * 0.05, 0.4, 'sine', 0.09, 0.002));
      this.hat(out, t, 0.22, 0.4, 7_500);
    }
    if (kind === 'lava') {
      this.tone(out, 62, t, 0.7, 'sine', 0.5, 0.005);
      this.tone(out, 41, t, 0.9, 'triangle', 0.3, 0.01);
      this.hat(out, t, 0.4, 0.7, 700);
    }
    if (kind === 'sakura') {
      // A koto run on the Japanese scale, and a breeze.
      [74, 75, 79, 81, 86, 87].forEach((n, i) => this.marimba(out, midi(n), t + i * 0.06, 0.22));
      this.tone(out, midi(62), t, 0.9, 'triangle', 0.14, 0.02);
      this.hat(out, t, 0.12, 1, 4_200);
    }
    if (kind === 'star') {
      // A blow on a great drum, a royal fanfare, and starlight running up out of it.
      this.tone(out, 41, t, 1.6, 'sine', 0.55, 0.004);
      this.tone(out, 82, t, 0.9, 'triangle', 0.26, 0.008);
      [[60, 0], [67, 0.1], [72, 0.2], [76, 0.2], [79, 0.2]].forEach(([n, at]) => {
        this.tone(out, midi(n), t + at, at < 0.2 ? 0.2 : 1.5, 'sawtooth', 0.035, 0.02);
        this.tone(out, midi(n) * 1.005, t + at, at < 0.2 ? 0.2 : 1.6, 'triangle', 0.085, 0.02);
      });
      [72, 76, 79, 84, 88, 91, 96, 100, 103].forEach((n, i) => this.steel(out, midi(n), t + 0.22 + i * 0.04, 0.22));
      this.hat(out, t, 0.36, 1.3, 5_500);
    }
    if (kind === 'genesis') {
      // A drum from the deep, a harp running up, and a choir that opens over it.
      this.tone(out, 49, t, 1.3, 'sine', 0.5, 0.005);
      this.tone(out, 98, t, 0.8, 'triangle', 0.22, 0.01);
      [62, 69, 74, 78, 81, 86, 90, 93, 98].forEach((n, i) => this.steel(out, midi(n), t + i * 0.04, 0.22));
      [62, 69, 74, 78, 81].forEach((n, i) => {
        this.tone(out, midi(n), t + 0.12, 1.5, 'triangle', 0.075, 0.25);
        this.tone(out, midi(n) * 1.004, t + 0.12 + i * 0.01, 1.6, 'sine', 0.07, 0.3);
      });
      this.hat(out, t, 0.32, 1.2, 6_500);
    }
  }

  /** A wave breaking on the board: soft noise that opens up and rolls away, quieter than anything a player does. */
  splash(power: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this._muted || !this._sfx) return;
    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(350, t);
    filter.frequency.exponentialRampToValueAtTime(1_900, t + 0.22);
    filter.frequency.exponentialRampToValueAtTime(300, t + 1.7);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.085 * power, t + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    source.connect(filter).connect(gain).connect(this.sfxBus);
    source.start(t);
    source.stop(t + 1.9);
  }
}

/** The one sound engine for the whole page. */
export const sound = new Sound();
