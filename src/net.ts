// Online: il client della lobby (server/lobby.ts). Il server gioca la partita; qui arrivano posizioni ed eventi.
// - Gli eventi si rigiocano sul prato locale (World.replay) con lo stesso ritardo con cui si disegnano gli altri
//   (DELAY): le prese e i tagli si vedono quando il tosaerba ci arriva davvero sullo schermo.
// - Gli altri tosaerba sono interpolati tra due istantanee, DELAY indietro; il mio è l'ultima istantanea
//   proiettata in avanti di quanto è passato, così risponde prima allo sterzo.
import { SPEED, SPACING, World, type Cause, type Ev } from "./world";

const PROTO = 1;
const DELAY = 0.1; // s
const qs = new URLSearchParams(location.search);
const URL_WS =
  location.hostname === "localhost"
    ? `ws://localhost:${Number(qs.get("lobby")) || 8796}/lobby/tagliaerba` // bun run server
    : "wss://videogiochi.davideghiotto.it/lobby/tagliaerba";

export type LobbyInfo = { players: { nick: string; kind: number }[]; min: number; max: number; left: number | null };
export type RosterEntry = { id: number; name: string; kind: number; bot: boolean };
export type EndWhy = "win" | "time" | "empty";
type Snap = { time: number; recv: number; pos: number[] };

function unpack(a: unknown[]): Ev | null {
  const [k, id] = a as [string, number];
  if (k === "s") return { type: "spawn", id, x: a[2] as number, z: a[3] as number, a: a[4] as number };
  if (k === "l") return { type: "leave", id, x: a[2] as number, z: a[3] as number };
  if (k === "c") return { type: "capture", id, gained: 0, x: a[2] as number, z: a[3] as number, trail: a[4] as number[] };
  if (k === "d") return { type: "death", id, by: a[2] as number, cause: a[3] as Cause, x: a[4] as number, z: a[5] as number };
  return null;
}

export class Net {
  private ws: WebSocket;
  private snaps: Snap[] = [];
  private queue: { time: number; ev: Ev }[] = [];
  private bye = false;
  private lastSent = 0;
  private lastA = NaN;
  world: World | null = null;
  you = 0;
  onLobby?: (l: LobbyInfo) => void;
  onStart?: (you: number, seed: number, roster: RosterEntry[], ev: Ev[]) => void;
  onEnd?: (winner: number | null, why: EndWhy) => void;
  onError?: (msg: string) => void;
  onClose?: () => void;

  constructor(id: string, nick: string, kind: number) {
    this.ws = new WebSocket(URL_WS);
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: "join", proto: PROTO, id, nick, kind }));
    this.ws.onmessage = (m) => this.message(String(m.data));
    this.ws.onclose = () => {
      if (!this.bye) this.onClose?.();
    };
  }

  private message(raw: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.t === "lobby") this.onLobby?.(msg as unknown as LobbyInfo);
    else if (msg.t === "start") {
      this.you = msg.you as number;
      this.snaps = [];
      this.queue = [];
      const ev = (msg.ev as unknown[][]).map(unpack).filter((e): e is Ev => !!e);
      this.onStart?.(this.you, Number(msg.seed) || 1, msg.roster as RosterEntry[], ev);
    } else if (msg.t === "tick") {
      if (!this.world) return;
      const time = msg.time as number;
      for (const a of msg.ev as unknown[][]) {
        const e = unpack(a);
        if (e) this.queue.push({ time, ev: e });
      }
      this.snaps.push({ time, recv: performance.now(), pos: msg.pos as number[] });
      if (this.snaps.length > 40) this.snaps.splice(0, this.snaps.length - 40);
    } else if (msg.t === "end") {
      const w = msg.winner as number | null;
      const why = msg.why as EndWhy;
      // arriva insieme all'ultima istantanea: aspetta che sia sullo schermo
      setTimeout(() => this.onEnd?.(w, why), DELAY * 1000 + 50);
    } else if (msg.t === "error") this.onError?.(String(msg.msg));
  }

  attach(world: World) {
    this.world = world;
  }

  steer(a: number) {
    if (!this.world || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - this.lastSent < 50) return;
    if (Math.abs(a - this.lastA) < 0.005 && now - this.lastSent < 500) return;
    this.lastSent = now;
    this.lastA = a;
    this.ws.send(JSON.stringify({ t: "steer", a: Math.round(a * 1000) / 1000 }));
  }

  close() {
    this.bye = true;
    this.world = null;
    try {
      this.ws.send(JSON.stringify({ t: "leave" }));
    } catch {
      /* non ancora aperto */
    }
    this.ws.close();
  }

  // solo test: applica subito tutti gli eventi in coda
  flush() {
    while (this.world && this.queue.length) this.world.replay(this.queue.shift()!.ev);
  }

  // Porta il prato e i tosaerba all'istante da disegnare.
  render(now: number) {
    const w = this.world;
    const s = this.snaps;
    if (!w || !s.length) return;
    const latest = s[s.length - 1];
    const ahead = Math.min(0.25, (now - latest.recv) / 1000);
    const rt = latest.time + ahead - DELAY;
    while (this.queue.length && this.queue[0].time <= rt) w.replay(this.queue.shift()!.ev);
    w.t = Math.max(w.t, rt);
    let b = s.length - 1;
    while (b > 0 && s[b - 1].time > rt) b--;
    const a0 = s[Math.max(0, b - 1)];
    const b0 = s[b];
    const f = a0 === b0 ? 1 : Math.max(0, Math.min(1, (rt - a0.time) / (b0.time - a0.time)));
    for (let i = 0; i < w.mowers.length; i++) {
      const m = w.mowers[i];
      if (!m.alive) continue;
      let x: number;
      let z: number;
      let ang: number;
      if (i + 1 === this.you) {
        const p = latest.pos;
        ang = p[i * 4 + 2] / 1000;
        const go = p[i * 4 + 3] & 1 ? Math.min(0.12, ahead) * SPEED : 0;
        x = p[i * 4] / 100 + Math.cos(ang) * go;
        z = p[i * 4 + 1] / 100 + Math.sin(ang) * go;
      } else {
        const pa = a0.pos;
        const pb = b0.pos;
        const ax = pa[i * 4] / 100;
        const az = pa[i * 4 + 1] / 100;
        const bx = pb[i * 4] / 100;
        const bz = pb[i * 4 + 1] / 100;
        // appena rinato o morto in mezzo: niente scivolata attraverso il giardino
        const jump = !(pa[i * 4 + 3] & 1) || (bx - ax) ** 2 + (bz - az) ** 2 > 9;
        const k = jump ? 1 : f;
        x = ax + (bx - ax) * k;
        z = az + (bz - az) * k;
        const aa = pa[i * 4 + 2] / 1000;
        let d = (pb[i * 4 + 2] / 1000 - aa) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        ang = aa + d * k;
      }
      m.x = x;
      m.z = z;
      m.a = ang;
      // scia solo da disegnare (quella vera, per le prese, arriva con l'evento)
      if (m.out && m.trail.length >= 2) {
        const t = m.trail;
        if ((x - t[t.length - 2]) ** 2 + (z - t[t.length - 1]) ** 2 >= SPACING * SPACING) t.push(x, z);
      }
      m.peak = Math.max(m.peak, w.field.share(m.id));
    }
  }
}
