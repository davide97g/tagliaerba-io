// Effetti e musica generati con Web Audio: nessun file audio esterno.

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noiseBuf: AudioBuffer;
let engine: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
let muted = false;
try {
  muted = localStorage.getItem("pm-muted") === "1";
} catch {
  /* niente */
}

export function initAudio() {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) nav.audioSession.type = "playback"; // iPhone: suona anche col silenzioso
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.2;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.7;
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // buffer muto dentro il gesto: sblocca l'audio su iOS
  const s = ctx.createBufferSource();
  s.buffer = ctx.createBuffer(1, 1, 22050);
  s.connect(ctx.destination);
  s.start();
  startMusic();
}

export function toggleMute() {
  muted = !muted;
  try {
    localStorage.setItem("pm-muted", muted ? "1" : "0");
  } catch {
    /* niente */
  }
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
  return muted;
}
export const isMuted = () => muted;

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const now = () => (ctx ? ctx.currentTime : 0);

function tone(bus: GainNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function noise(bus: GainNode, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 0.7) {
  if (!ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.03);
}

// Motorino del tosaerba del giocatore: ronzio che sale quando è fuori dal suo prato.
export function engineOn() {
  if (!ctx || engine) return;
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  o.type = "sawtooth";
  o2.type = "square";
  o.frequency.value = 62;
  o2.frequency.value = 31;
  f.type = "lowpass";
  f.frequency.value = 520;
  f.Q.value = 3;
  g.gain.value = 0;
  o.connect(f);
  o2.connect(f);
  f.connect(g).connect(sfxBus);
  o.start();
  o2.start();
  g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.2);
  engine = { o, o2, g, f };
}
export function engineSet(out: boolean) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.o.frequency.setTargetAtTime(out ? 88 : 62, t, 0.15);
  engine.o2.frequency.setTargetAtTime(out ? 44 : 31, t, 0.15);
  engine.f.frequency.setTargetAtTime(out ? 900 : 520, t, 0.15);
  engine.g.gain.setTargetAtTime(out ? 0.065 : 0.045, t, 0.15);
}
export function engineOff() {
  if (!ctx || !engine) return;
  const e = engine;
  engine = null;
  e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  e.o.stop(ctx.currentTime + 0.5);
  e.o2.stop(ctx.currentTime + 0.5);
}

export const sfx = {
  // presa di prato: arpeggio, più lungo se il pezzo è grande
  capture(size: number) {
    const t = now();
    const n = Math.min(6, 2 + Math.floor(size * 40));
    const sc = [0, 4, 7, 12, 16, 19, 24];
    for (let i = 0; i < n; i++) tone(sfxBus, "triangle", hz(72 + sc[i]), hz(72 + sc[i]), t + i * 0.055, 0.22, 0.14);
    noise(sfxBus, t, 0.25, 0.12, "highpass", 5000);
  },
  // hai tagliato la scia di un altro
  snip() {
    const t = now();
    noise(sfxBus, t, 0.08, 0.35, "highpass", 3500);
    tone(sfxBus, "square", 1400, 2600, t, 0.06, 0.06);
    [0, 7, 12].forEach((s, i) => tone(sfxBus, "square", hz(84 + s), hz(84 + s), t + 0.08 + i * 0.07, 0.16, 0.07));
  },
  poof() {
    const t = now();
    noise(sfxBus, t, 0.35, 0.2, "lowpass", 900);
    tone(sfxBus, "sine", 300, 90, t, 0.25, 0.1);
  },
  crash() {
    const t = now();
    tone(sfxBus, "sine", 160, 40, t, 0.35, 0.45);
    noise(sfxBus, t, 0.3, 0.4, "lowpass", 1400);
    tone(sfxBus, "square", 700, 120, t, 0.25, 0.08);
  },
  leave() {
    tone(sfxBus, "sine", 520, 700, now(), 0.07, 0.06);
  },
  over() {
    const t = now();
    [7, 4, 0, -5].forEach((s, i) => tone(sfxBus, "triangle", hz(72 + s), hz(72 + s), t + 0.3 + i * 0.16, 0.24, 0.16));
  },
  win() {
    const t = now();
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(sfxBus, "square", hz(72 + s), hz(72 + s), t + i * 0.08, 0.3, 0.07));
    tone(sfxBus, "sine", hz(96), hz(96), t + 0.6, 0.9, 0.1);
  },
  select() {
    const t = now();
    tone(sfxBus, "triangle", hz(79), hz(79), t, 0.06, 0.18);
    tone(sfxBus, "triangle", hz(84), hz(84), t + 0.06, 0.1, 0.18);
  },
  record() {
    const t = now();
    [0, 4, 7, 12].forEach((s, i) => tone(sfxBus, "triangle", hz(76 + s), hz(76 + s), t + i * 0.09, 0.3, 0.14));
  },
};

// ---------- musica ----------
// Traccia originale: domenica in giardino. Swing leggero in Fa, basso a salti, accordi di ukulele pizzicati,
// fischiettio sopra (sinusoide con vibrato). 8 battute in 4/4, a ottavi.
const BPM = 118;
const EIGHTH = 60 / BPM / 2;
const PROG: [number, number[]][] = [
  [41, [65, 69, 72]], [41, [65, 69, 72]], [46, [65, 70, 74]], [48, [64, 67, 70]],
  [41, [65, 69, 72]], [38, [62, 65, 69]], [43, [62, 67, 70]], [48, [64, 67, 70]],
];
const MEL = [
  72, -1, 74, 76, -1, 72, -1, -1,  77, -1, 76, -1, 74, -1, 72, -1,  74, -1, 77, -1, 81, -1, 79, 77,  76, -1, -1, -1, 79, -1, -1, -1,
  72, -1, 74, 76, -1, 72, -1, -1,  74, -1, 77, -1, 81, -1, 77, -1,  79, -1, 77, 74, -1, 70, -1, 72,  72, -1, -1, -1, -1, -1, -1, -1,
];
let musicTimer = 0;
let nextT = 0;
let step = 0;

function whistle(midi: number, t: number, dur: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(hz(midi) * 0.97, t);
  o.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.04);
  lfo.frequency.value = 5.5;
  lg.gain.value = hz(midi) * 0.012;
  lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.11, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus);
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
}

function schedule() {
  if (!ctx) return;
  while (nextT < ctx.currentTime + 0.25) {
    const swing = step % 2 === 1 ? EIGHTH * 0.18 : 0;
    const t = nextT + swing;
    const bar = Math.floor(step / 8) % PROG.length;
    const sub = step % 8;
    const [bass, chord] = PROG[bar];
    if (sub === 0 || sub === 4) tone(musicBus, "triangle", hz(sub === 0 ? bass : bass + 7), hz(sub === 0 ? bass : bass + 7), t, EIGHTH * 1.6, 0.42);
    if (sub === 2 || sub === 6) {
      chord.forEach((n, i) => tone(musicBus, "triangle", hz(n), hz(n), t + i * 0.012, 0.22, 0.06));
      noise(musicBus, t, 0.04, 0.06, "highpass", 6000);
    }
    if (sub % 2 === 1) noise(musicBus, t, 0.025, 0.025, "highpass", 8000);
    const m = MEL[step % MEL.length];
    if (m > 0) {
      let len = 1;
      while (MEL[(step + len) % MEL.length] === -1 && len < 4) len++;
      whistle(m, t, EIGHTH * len * 0.95);
    }
    step++;
    nextT += EIGHTH;
  }
}

function startMusic() {
  if (!ctx || musicTimer) return;
  nextT = ctx.currentTime + 0.1;
  musicTimer = window.setInterval(schedule, 60);
}
