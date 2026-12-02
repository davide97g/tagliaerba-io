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
  // colpo di basso + piatto per le prese grosse (livello 0..3)
  boom(level: number) {
    const t = now();
    tone(sfxBus, "sine", 120 - level * 10, 32, t, 0.5 + level * 0.25, 0.5 + level * 0.12);
    noise(sfxBus, t, 0.3 + level * 0.3, 0.15 + level * 0.08, "highpass", 3500);
    if (level >= 2) for (let i = 0; i < 3; i++) tone(sfxBus, "square", hz(84 + i * 7), hz(84 + i * 7), t + 0.05 + i * 0.06, 0.2, 0.05);
  },
  // trombetta da stadio: BWA BWA BWAAAA
  horn() {
    const t = now();
    const hit = (t0: number, d: number) => {
      for (const [f, v] of [
        [hz(58), 0.08],
        [hz(62), 0.06],
        [hz(65), 0.05],
      ] as [number, number][]) {
        tone(sfxBus, "sawtooth", f * 0.97, f, t0, d, v);
        tone(sfxBus, "square", f * 1.005, f, t0, d, v * 0.5);
      }
    };
    hit(t, 0.16);
    hit(t + 0.2, 0.16);
    hit(t + 0.4, 0.7);
  },
  whoosh() {
    const t = now();
    noise(sfxBus, t, 0.45, 0.25, "bandpass", 1400, 1.4);
    tone(sfxBus, "sine", 300, 1200, t, 0.3, 0.08);
  },
  record() {
    const t = now();
    [0, 4, 7, 12].forEach((s, i) => tone(sfxBus, "triangle", hz(76 + s), hz(76 + s), t + i * 0.09, 0.3, 0.14));
  },
};

// ---------- musica ----------
// Traccia originale: eurodance da discoteca di provincia, 140 BPM. Cassa dritta, hi-hat in levare,
// basso che pompa (sidechain finto sulla cassa), stab di supersaw e arpeggio in La minore.
// Due livelli: menu (filtrata, senza lead) e partita (piena). drop() fa un riser di una battuta e riparte forte.
export const BPM = 140;
const S16 = 60 / BPM / 4;
const CHORDS: number[][] = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [48, 52, 55], // C
  [55, 59, 62], // G
];
const ARP = [0, 1, 2, 1, 2, 0, 1, 2, 0, 2, 1, 2, 0, 1, 2, 1];
const LEAD = [
  76, -1, 76, 79, -1, 76, 74, -1, 72, -1, 74, -1, 76, -1, -1, -1,
  77, -1, 77, 76, -1, 74, 72, -1, 74, -1, 72, -1, 69, -1, -1, -1,
  72, -1, 72, 74, -1, 72, 71, -1, 67, -1, 71, -1, 72, -1, 74, -1,
  71, -1, 71, 74, -1, 79, 78, -1, 79, -1, -1, -1, 83, -1, 81, 79,
];
let musicTimer = 0;
let nextT = 0;
let step = 0;
let full = false;
let riserUntil = -1;
let duck: GainNode;
let filt: BiquadFilterNode;

function saw(midi: number, t: number, dur: number, vol: number, type: OscillatorType = "sawtooth", det = [-9, 0, 9]) {
  if (!ctx) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(duck);
  for (const d of det) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz(midi);
    o.detune.value = d;
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
}

function kick(t: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(0.9, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(musicBus);
  o.start(t);
  o.stop(t + 0.35);
  // sidechain: tutto il resto si abbassa sulla cassa e risale
  duck.gain.cancelScheduledValues(t);
  duck.gain.setValueAtTime(0.25, t);
  duck.gain.linearRampToValueAtTime(1, t + 0.2);
}

function schedule() {
  if (!ctx) return;
  while (nextT < ctx.currentTime + 0.2) {
    const t = nextT;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = CHORDS[bar % 4];
    const rising = t < riserUntil;
    if (s % 4 === 0) kick(t);
    if (rising) {
      // rullante che accelera
      const every = s < 8 ? 2 : 1;
      if (s % every === 0) noise(duck, t, 0.08, 0.05 + (s / 16) * 0.12, "bandpass", 1800 + s * 200, 1.2);
    } else {
      if (s % 4 === 2) noise(duck, t, 0.07, full ? 0.09 : 0.05, "highpass", 7500);
      if (s % 8 === 4 && full) noise(duck, t, 0.12, 0.12, "bandpass", 1900, 0.9); // clap
      if (s % 2 === 0 && s % 4 !== 0) saw(chord[0] - 24, t, S16 * 1.8, 0.16, "sawtooth", [0, 7]); // basso in levare
      if (s === 0 || s === 6 || s === 12) for (const n of chord) saw(n + 12, t, S16 * 2.5, full ? 0.035 : 0.025);
      if (full) {
        const m = LEAD[step % LEAD.length];
        if (m > 0) saw(m, t, S16 * 1.6, 0.05, "square", [-6, 6]);
        saw(chord[ARP[s]] + 24, t, S16 * 0.9, 0.018, "triangle", [0]);
      }
    }
    step++;
    nextT += S16;
  }
}

function startMusic() {
  if (!ctx || musicTimer) return;
  filt = ctx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.value = 900;
  filt.Q.value = 0.8;
  duck = ctx.createGain();
  duck.connect(filt).connect(musicBus);
  nextT = ctx.currentTime + 0.1;
  musicTimer = window.setInterval(schedule, 50);
}

// menu: filtrata e senza lead. partita: piena.
export function musicFull(on: boolean) {
  full = on;
  if (!ctx || !filt) return;
  filt.frequency.setTargetAtTime(on ? 16000 : 900, ctx.currentTime, 0.25);
}

// riser di una battuta, poi si riparte dalla battuta 0 col botto
export function drop() {
  if (!ctx || !filt) return;
  const t = ctx.currentTime;
  const left = 16 - (step % 16); // passi fino alla prossima battuta
  riserUntil = nextT + left * S16;
  filt.frequency.cancelScheduledValues(t);
  filt.frequency.setValueAtTime(filt.frequency.value, t);
  filt.frequency.linearRampToValueAtTime(1400, t + 0.05);
  filt.frequency.exponentialRampToValueAtTime(16000, riserUntil);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(200, t);
  o.frequency.exponentialRampToValueAtTime(1800, riserUntil);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, riserUntil - 0.02);
  g.gain.linearRampToValueAtTime(0, riserUntil);
  o.connect(g).connect(musicBus);
  o.start(t);
  o.stop(riserUntil + 0.05);
  noise(musicBus, riserUntil, 1.6, 0.25, "highpass", 4000); // piatto sul drop
  tone(musicBus, "sine", 90, 35, riserUntil, 0.9, 0.7);
}

// battuta corrente per sincronizzare la grafica (0..1 dentro il beat)
export function beat(): number {
  if (!ctx || !musicTimer) return (performance.now() / 1000) * (BPM / 60);
  return (step - (nextT - ctx.currentTime) / S16) / 4;
}
