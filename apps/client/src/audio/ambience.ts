import type { Mood, Theme } from '../three/theme';

/** Where and when the match is, for the sounds around it. */
export interface Place {
  theme: Theme;
  mood: Mood;
}

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);
/** Seconds between two sounds from the shore: at least the first number, at most the sum. */
const REST = [7, 9] as const;

/**
 * The sea under the music: slow swells of soft noise that come and go like water on a beach, and now and then something
 * from the shore, by hour and by world. Synthesised like the rest, and quiet enough to forget.
 */
export class Ambience {
  private readonly out: GainNode;
  private readonly running: (AudioBufferSourceNode | OscillatorNode)[] = [];
  private timer = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    bus: AudioNode,
    private readonly place: Place,
  ) {
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5);
    this.out.connect(bus);
    const noise = brown(ctx);
    // Three swells that never line up twice: near on either side, and the open sea underneath.
    this.swell(noise, 620, 0.55, 0.105, 0.3, -0.45);
    this.swell(noise, 900, 0.45, 0.076, 0.2, 0.5);
    this.swell(noise, 240, 0.4, 0.041, 0.32, 0);
  }

  private swell(noise: AudioBuffer, tone: number, q: number, pace: number, level: number, side: number): void {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = 0.9 + pace;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = tone;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = level * 0.55;
    const breath = ctx.createOscillator();
    breath.frequency.value = pace;
    const depth = ctx.createGain();
    depth.gain.value = level * 0.45;
    breath.connect(depth).connect(gain.gain);
    // The wave gets brighter as it comes in.
    const open = ctx.createGain();
    open.gain.value = tone * 0.35;
    breath.connect(open).connect(filter.frequency);
    source.connect(filter).connect(gain).connect(this.pan(side));
    source.start(0, Math.random() * noise.duration);
    breath.start();
    this.running.push(source, breath);
  }

  private pan(side: number): AudioNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = side;
    p.connect(this.out);
    return p;
  }

  /** Starts the sounds from the shore; the sea alone needs no timer. */
  live(audible: () => boolean): void {
    const next = (): void => {
      this.timer = window.setTimeout(
        () => {
          if (audible()) this.shore(this.ctx.currentTime + 0.05);
          next();
        },
        (REST[0] + Math.random() * REST[1]) * 1000,
      );
    };
    next();
  }

  /** One sound from the shore: birds or crickets by the hour, or something that belongs to this world. */
  shore(t: number, own = Math.random() < 0.4): void {
    const side = this.pan(Math.random() * 1.4 - 0.7);
    if (own) return this.local(t, side);
    if (this.place.mood === 'night') return this.crickets(t, side);
    if (this.place.mood === 'sunset' && Math.random() < 0.5) return this.crickets(t, side);
    this.gull(t, side);
  }

  private local(t: number, side: AudioNode): void {
    const pentatonic = [74, 77, 79, 81, 84];
    const any = (list: number[]): number => list[Math.floor(Math.random() * list.length)];
    switch (this.place.theme) {
      case 'nusantara':
        // Bronze kettles from a pavilion, slightly out of tune with each other as they should be.
        [any([62, 65]), any([67, 69]), any([70, 74])].forEach((n, i) => this.bell(t + i * 0.42, midi(n), [1, 2.02, 2.76, 5.1], 1.6, 0.05, side));
        return;
      case 'sakura':
        // A glass wind chime.
        for (let i = 0; i < 4; i++) this.bell(t + i * 0.16 + Math.random() * 0.12, midi(any(pentatonic) + 24), [1, 2.7], 1.1, 0.022, side);
        return;
      case 'mediterranean':
        // The village church, far off.
        for (let i = 0; i < 3; i++) this.bell(t + i * 1.15, midi(62), [0.5, 1, 1.19, 1.5, 2], 2.4, 0.034, side);
        return;
      case 'alpine':
        // Cowbells on the meadow.
        for (let i = 0; i < 5; i++) this.bell(t + i * 0.27 + Math.random() * 0.14, midi(any([79, 81, 84])), [1, 1.51, 2.4], 0.3, 0.055, side);
        return;
      case 'volcano': {
        // The mountain clears its throat.
        const source = this.ctx.createBufferSource();
        source.buffer = brown(this.ctx);
        const low = this.ctx.createBiquadFilter();
        low.type = 'lowpass';
        low.frequency.value = 95;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.55, t + 0.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
        source.connect(low).connect(g).connect(side);
        source.start(t);
        source.stop(t + 3.7);
      }
    }
  }

  private bell(t: number, freq: number, partials: number[], ring: number, level: number, out: AudioNode): void {
    partials.forEach((ratio, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.frequency.value = freq * ratio;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level / (1 + i * 0.8), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ring / (1 + i * 0.35));
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + ring + 0.05);
    });
  }

  /** Two or three falling cries. */
  private gull(t: number, out: AudioNode): void {
    const cries = 2 + Math.floor(Math.random() * 2);
    const top = 1_250 + Math.random() * 350;
    for (let i = 0; i < cries; i++) {
      const at = t + i * 0.42;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(top * 0.72, at);
      osc.frequency.linearRampToValueAtTime(top, at + 0.07);
      osc.frequency.exponentialRampToValueAtTime(top * 0.6, at + 0.32);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.085 * (1 - i * 0.22), at + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.36);
      osc.connect(g).connect(out);
      osc.start(at);
      osc.stop(at + 0.4);
    }
  }

  private crickets(t: number, out: AudioNode): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.value = 4_100 + Math.random() * 500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    for (let chirp = 0; chirp < 5; chirp++)
      for (let k = 0; k < 3; k++) {
        const at = t + chirp * 0.62 + k * 0.055;
        g.gain.setTargetAtTime(0.045, at, 0.006);
        g.gain.setTargetAtTime(0, at + 0.024, 0.008);
      }
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 3.4);
  }

  stop(): void {
    clearTimeout(this.timer);
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(0, now, 0.35);
    for (const node of this.running) node.stop(now + 2);
    this.running.length = 0;
    setTimeout(() => this.out.disconnect(), 2_500);
  }
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Six seconds of noise that falls off toward the treble as water does; its ends are blended, so the loop has no seam. */
function brown(ctx: BaseAudioContext): AudioBuffer {
  const made = noises.get(ctx);
  if (made) return made;
  const n = ctx.sampleRate * 6;
  const fade = Math.floor(ctx.sampleRate * 0.5);
  const raw = new Float32Array(n + fade);
  let slow = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    slow = (slow + 0.05 * white) / 1.05;
    raw[i] = slow * 2.2 + white * 0.16;
  }
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = raw[i];
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    data[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k);
  }
  noises.set(ctx, buffer);
  return buffer;
}
