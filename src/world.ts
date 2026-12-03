// Logica di tagliaerba.io, senza Three.js: gira uguale nel browser e in `bun run sim`.
// Il giardino è una griglia di celle (CELL m). Ogni tosaerba possiede delle celle; fuori dal suo prato lascia
// una scia. Quando rientra, la scia diventa sua e tutto quello che ha chiuso dentro pure (riempimento dall'esterno).

export const R = 46; // raggio del giardino (m)
export const CELL = 0.2;
const PAD = 3; // celle di margine fuori dal cerchio: l'esterno resta un'unica zona connessa
export const N = Math.ceil((2 * R) / CELL) + PAD * 2;
export const ORIGIN = -R - PAD * CELL;
export const OUT = 255;
export const SPEED = 6.2; // m/s
export const TRAIL_W = 0.6;
const HIT = 0.42; // testa contro scia
const HEAD = 1.0; // testa contro testa
export const SPACING = 0.4; // distanza tra i punti della scia
export const START_R = 3.2;

export type Cause = "self" | "cut" | "wall" | "crash" | "eaten" | "quit";
// Gli eventi portano quello che serve a rifare le stesse operazioni sul prato altrove (online: il server gioca,
// i client rigiocano gli eventi con World.replay e hanno lo stesso identico prato).
export type Ev =
  | { type: "capture"; id: number; gained: number; x: number; z: number; trail: number[] }
  | { type: "death"; id: number; by: number; cause: Cause; x: number; z: number }
  | { type: "spawn"; id: number; x: number; z: number; a: number }
  | { type: "leave"; id: number; x: number; z: number };

export type Brain = {
  mode: "plan" | "out" | "back" | "hunt";
  wps: number[]; // x,z
  greed: number; // quanto si allontana
  aggro: number; // 0..1
  caution: number;
  next: number; // prossimo ragionamento
  prey: number;
};

export type Mower = {
  id: number;
  name: string;
  color: number;
  x: number;
  z: number;
  a: number; // direzione (rad, 0 = +x, cresce verso +z)
  want: number;
  turn: number; // rad/s
  alive: boolean;
  out: boolean;
  trail: number[]; // x,z,x,z...: il segmento finale va dall'ultimo punto alla testa
  kills: number;
  peak: number;
  born: number;
  respawn: number;
  player: boolean;
  bot: Brain | null;
  hx: number; // ultimo punto dentro il proprio prato (per tornare a casa)
  hz: number;
};

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export const cellX = (i: number) => ORIGIN + (i + 0.5) * CELL;

export class Field {
  owner = new Uint8Array(N * N);
  count = new Int32Array(256);
  total = 0;
  version = 0;
  private seen = new Uint8Array(N * N);
  private stack = new Int32Array(N * N);

  constructor() {
    for (let j = 0; j < N; j++) {
      const z = cellX(j);
      for (let i = 0; i < N; i++) {
        const x = cellX(i);
        if (x * x + z * z > R * R) this.owner[j * N + i] = OUT;
        else this.total++;
      }
    }
    this.count[0] = this.total;
  }

  at(x: number, z: number): number {
    const i = Math.floor((x - ORIGIN) / CELL);
    const j = Math.floor((z - ORIGIN) / CELL);
    if (i < 0 || j < 0 || i >= N || j >= N) return OUT;
    return this.owner[j * N + i];
  }

  // riquadro delle celle cambiate dall'ultima volta che il disegno l'ha letto (i0,i1,j0,j1)
  dirty = [0, N - 1, 0, N - 1];
  private touch(k: number) {
    const i = k % N;
    const j = (k / N) | 0;
    const d = this.dirty;
    if (i < d[0]) d[0] = i;
    if (i > d[1]) d[1] = i;
    if (j < d[2]) d[2] = j;
    if (j > d[3]) d[3] = j;
  }
  takeDirty(): number[] | null {
    const d = this.dirty;
    if (d[0] > d[1]) return null;
    const r = d.slice();
    this.dirty = [N, -1, N, -1];
    return r;
  }

  private set(k: number, id: number) {
    const o = this.owner[k];
    if (o === id || o === OUT) return;
    this.count[o]--;
    this.count[id]++;
    this.owner[k] = id;
    this.touch(k);
  }

  disk(id: number, cx: number, cz: number, r: number) {
    const i0 = Math.max(0, Math.floor((cx - r - ORIGIN) / CELL));
    const i1 = Math.min(N - 1, Math.floor((cx + r - ORIGIN) / CELL));
    const j0 = Math.max(0, Math.floor((cz - r - ORIGIN) / CELL));
    const j1 = Math.min(N - 1, Math.floor((cz + r - ORIGIN) / CELL));
    for (let j = j0; j <= j1; j++) {
      const dz = cellX(j) - cz;
      for (let i = i0; i <= i1; i++) {
        const dx = cellX(i) - cx;
        if (dx * dx + dz * dz <= r * r) this.set(j * N + i, id);
      }
    }
    this.version++;
  }

  segment(id: number, ax: number, az: number, bx: number, bz: number, hw: number) {
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - ORIGIN) / CELL));
    const i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx) + hw - ORIGIN) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - ORIGIN) / CELL));
    const j1 = Math.min(N - 1, Math.floor((Math.max(az, bz) + hw - ORIGIN) / CELL));
    for (let j = j0; j <= j1; j++) {
      const z = cellX(j);
      for (let i = i0; i <= i1; i++) {
        if (segDist2(cellX(i), z, ax, az, bx, bz) <= hw * hw) this.set(j * N + i, id);
      }
    }
  }

  // Tutto ciò che non si raggiunge dall'esterno senza passare sul prato di `id` diventa di `id`.
  capture(id: number): number {
    const before = this.count[id];
    const { owner, seen, stack } = this;
    seen.fill(0);
    let sp = 0;
    stack[sp++] = 0;
    seen[0] = 1;
    while (sp > 0) {
      const k = stack[--sp];
      const i = k % N;
      if (i > 0 && !seen[k - 1] && owner[k - 1] !== id) (seen[k - 1] = 1), (stack[sp++] = k - 1);
      if (i < N - 1 && !seen[k + 1] && owner[k + 1] !== id) (seen[k + 1] = 1), (stack[sp++] = k + 1);
      if (k >= N && !seen[k - N] && owner[k - N] !== id) (seen[k - N] = 1), (stack[sp++] = k - N);
      if (k < N * (N - 1) && !seen[k + N] && owner[k + N] !== id) (seen[k + N] = 1), (stack[sp++] = k + N);
    }
    for (let k = 0; k < owner.length; k++) if (!seen[k]) this.set(k, id);
    this.version++;
    return this.count[id] - before;
  }

  // celle liberate dall'ultimo clear (per l'effetto del prato che brucia)
  cleared = new Int32Array(N * N);
  clearedN = 0;
  clear(id: number) {
    const o = this.owner;
    this.clearedN = 0;
    for (let k = 0; k < o.length; k++) if (o[k] === id) (o[k] = 0), this.touch(k), (this.cleared[this.clearedN++] = k);
    this.count[0] += this.count[id];
    this.count[id] = 0;
    this.version++;
  }

  share(id: number) {
    return this.count[id] / this.total;
  }

  // Punto del proprio prato più vicino, cercato ad anelli fino a maxR.
  nearest(id: number, x: number, z: number, maxR: number, step = 0.7): [number, number] | null {
    if (this.at(x, z) === id) return [x, z];
    for (let r = step; r <= maxR; r += step) {
      const n = Math.max(8, Math.ceil((Math.PI * 2 * r) / step));
      let best: [number, number] | null = null;
      for (let s = 0; s < n; s++) {
        const t = (s / n) * Math.PI * 2;
        const px = x + Math.cos(t) * r;
        const pz = z + Math.sin(t) * r;
        if (this.at(px, pz) === id) {
          best = [px, pz];
          break;
        }
      }
      if (best) {
        // un passo più dentro, così rientra davvero
        const dx = best[0] - x;
        const dz = best[1] - z;
        const l = Math.hypot(dx, dz) || 1;
        return [best[0] + (dx / l) * 0.8, best[1] + (dz / l) * 0.8];
      }
    }
    return null;
  }
}

export function segDist2(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const l = dx * dx + dz * dz;
  let t = l > 0 ? ((px - ax) * dx + (pz - az) * dz) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax + dx * t - px;
  const ez = az + dz * t - pz;
  return ex * ex + ez * ez;
}

// Distanza² minima del punto dalla scia di m (segmenti da `from` in poi, testa compresa se `head`).
function trailDist2(m: Mower, px: number, pz: number, skipTail: number, head: boolean, skipStart = 0) {
  const t = m.trail;
  const n = t.length / 2;
  let best = Infinity;
  const last = n - 1 - skipTail;
  for (let s = skipStart; s < last; s++) {
    const d = segDist2(px, pz, t[s * 2], t[s * 2 + 1], t[s * 2 + 2], t[s * 2 + 3]);
    if (d < best) best = d;
  }
  if (head && n > 0 && skipTail === 0) {
    const d = segDist2(px, pz, t[(n - 1) * 2], t[(n - 1) * 2 + 1], m.x, m.z);
    if (d < best) best = d;
  }
  return best;
}

const angDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export class World {
  field = new Field();
  mowers: Mower[] = [];
  t = 0;
  events: Ev[] = [];
  rand: () => number;
  respawnBots = true;

  constructor(seed = 1) {
    this.rand = rng(seed);
  }

  add(name: string, color: number, player: boolean, brain: boolean, spawn = true): Mower {
    const r = this.rand;
    const m: Mower = {
      id: this.mowers.length + 1,
      name,
      color,
      x: 0,
      z: 0,
      a: 0,
      want: 0,
      turn: player ? 8 : 4.2,
      alive: false,
      out: false,
      trail: [],
      kills: 0,
      peak: 0,
      born: 0,
      respawn: 0,
      player,
      bot: brain
        ? {
            mode: "plan",
            wps: [],
            greed: 5 + r() * 9,
            aggro: r(),
            caution: 0.7 + r() * 0.8,
            next: 0,
            prey: 0,
          }
        : null,
      hx: 0,
      hz: 0,
    };
    this.mowers.push(m);
    if (spawn) this.spawn(m);
    return m;
  }

  spawn(m: Mower) {
    const r = this.rand;
    let bx = 0;
    let bz = 0;
    let bestScore = -Infinity;
    for (let k = 0; k < 50; k++) {
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * (R - 9);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      let free = 0;
      for (let s = 0; s < 12; s++) {
        const t = (s / 12) * Math.PI * 2;
        for (const d of [0, 2, 4]) if (this.field.at(x + Math.cos(t) * d, z + Math.sin(t) * d) === 0) free++;
      }
      let near = Infinity;
      for (const o of this.mowers) if (o.alive && o !== m) near = Math.min(near, Math.hypot(o.x - x, o.z - z));
      const score = free + Math.min(near, 14) * 1.5 + r() * 3;
      if (score > bestScore) (bestScore = score), (bx = x), (bz = z);
    }
    m.x = bx;
    m.z = bz;
    m.hx = bx;
    m.hz = bz;
    m.a = r() * Math.PI * 2;
    m.want = m.a;
    m.alive = true;
    m.out = false;
    m.trail = [];
    m.born = this.t;
    if (m.bot) (m.bot.mode = "plan"), (m.bot.wps = []), (m.bot.greed = 5 + r() * 9);
    this.field.disk(m.id, bx, bz, START_R);
    this.events.push({ type: "spawn", id: m.id, x: bx, z: bz, a: m.a });
  }

  kill(m: Mower, by: number, cause: Cause) {
    if (!m.alive) return;
    m.alive = false;
    m.out = false;
    m.trail = [];
    m.respawn = this.t + 2.5 + this.rand() * 2;
    this.field.clear(m.id);
    const k = this.mowers[by - 1];
    if (k && k !== m) k.kills++;
    this.events.push({ type: "death", id: m.id, by, cause, x: m.x, z: m.z });
  }

  step(dt: number) {
    this.t += dt;
    const f = this.field;
    for (const m of this.mowers) {
      if (!m.alive) {
        if (!m.player && this.respawnBots && this.t >= m.respawn) this.spawn(m);
        continue;
      }
      if (m.bot) this.think(m);
      const d = angDiff(m.a, m.want);
      const mx = m.turn * dt;
      m.a += Math.max(-mx, Math.min(mx, d));
      const px = m.x;
      const pz = m.z;
      m.x += Math.cos(m.a) * SPEED * dt;
      m.z += Math.sin(m.a) * SPEED * dt;
      const own = f.at(m.x, m.z) === m.id;
      if (!m.out) {
        if (own) (m.hx = m.x), (m.hz = m.z);
        else {
          m.out = true;
          m.trail = [px, pz];
          this.events.push({ type: "leave", id: m.id, x: px, z: pz });
        }
      } else if (own) {
        const t = m.trail;
        const gained = closeLoop(f, m.id, t, m.x, m.z);
        m.trail = [];
        m.out = false;
        this.events.push({ type: "capture", id: m.id, gained, x: m.x, z: m.z, trail: t });
        for (const o of this.mowers) if (o !== m && o.alive && f.count[o.id] === 0) this.kill(o, m.id, "eaten");
      } else {
        const t = m.trail;
        const lx = t[t.length - 2];
        const lz = t[t.length - 1];
        if ((m.x - lx) ** 2 + (m.z - lz) ** 2 >= SPACING * SPACING) t.push(m.x, m.z);
      }
    }

    // collisioni
    const alive = this.mowers.filter((m) => m.alive);
    const dead: [Mower, number, Cause][] = [];
    for (const m of alive) {
      if (m.x * m.x + m.z * m.z > (R - 0.45) ** 2) dead.push([m, 0, "wall"]);
      if (m.out && m.trail.length >= 8 && trailDist2(m, m.x, m.z, 3, false, 2) < HIT * HIT) dead.push([m, m.id, "self"]);
      // (i primi 2 segmenti stanno sul bordo del prato: rientrando vicino a dove sei uscito non ti uccidono)
    }
    for (const v of alive) {
      if (!v.out) continue;
      for (const k of alive) {
        if (k === v) continue;
        if (trailDist2(v, k.x, k.z, 0, true) < HIT * HIT) dead.push([v, k.id, "cut"]);
      }
    }
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > HEAD * HEAD) continue;
        if (a.out && b.out) dead.push([a, b.id, "crash"], [b, a.id, "crash"]);
        else if (a.out) dead.push([a, b.id, "crash"]);
        else if (b.out) dead.push([b, a.id, "crash"]);
      }
    }
    for (const [m, by, c] of dead) this.kill(m, by, c);
    for (const m of this.mowers) if (m.alive) m.peak = Math.max(m.peak, f.share(m.id));
  }

  // ---------- online: rigioca un evento del server ----------
  // Stesse operazioni sul prato, nello stesso ordine: il prato resta identico a quello del server.
  replay(e: Ev) {
    const m = this.mowers[e.id - 1];
    if (!m) return;
    const f = this.field;
    if (e.type === "spawn") {
      m.x = m.hx = e.x;
      m.z = m.hz = e.z;
      m.a = m.want = e.a;
      m.alive = true;
      m.out = false;
      m.trail = [];
      m.born = this.t;
      f.disk(m.id, e.x, e.z, START_R);
    } else if (e.type === "leave") {
      m.out = true;
      m.trail = [e.x, e.z];
    } else if (e.type === "capture") {
      const gained = closeLoop(f, m.id, e.trail, e.x, e.z);
      m.trail = [];
      m.out = false;
      this.events.push({ ...e, gained });
      return;
    } else if (e.type === "death") {
      m.alive = false;
      m.out = false;
      m.trail = [];
      f.clear(m.id);
      const k = this.mowers[e.by - 1];
      if (k && k !== m) k.kills++;
    }
    this.events.push(e);
  }

  // ---------- bot ----------
  private think(m: Mower) {
    const b = m.bot!;
    if (this.t < b.next) return;
    b.next = this.t + 0.08 + this.rand() * 0.06;
    const f = this.field;
    const r = this.rand;

    if (m.out) {
      // pericolo: un nemico vicino alla mia scia o a me
      const n = m.trail.length / 2;
      let danger = Infinity;
      for (const e of this.mowers) {
        if (!e.alive || e === m) continue;
        let d = Math.hypot(e.x - m.x, e.z - m.z);
        for (let s = 0; s < n; s += 3) d = Math.min(d, Math.hypot(e.x - m.trail[s * 2], e.z - m.trail[s * 2 + 1]));
        danger = Math.min(danger, d);
      }
      const home = Math.hypot(m.x - m.hx, m.z - m.hz);
      if (danger < (3 + home * 0.45) * b.caution || n > b.greed * 9) b.mode = "back";
      if (m.x * m.x + m.z * m.z > (R - 4) ** 2 && b.mode === "out" && b.wps.length === 0) b.mode = "back";
    } else if (b.mode === "back" || (b.mode === "out" && b.wps.length === 0)) {
      b.mode = "plan";
    }

    // caccia: una scia nemica a portata, e ci arrivo prima del padrone
    if (b.aggro > 0.35 && (!m.out || m.trail.length < 12) && b.mode !== "back") {
      let best: [number, number] | null = null;
      let bd = 5 + b.aggro * 8;
      for (const e of this.mowers) {
        if (!e.alive || e === m || !e.out) continue;
        const t = e.trail;
        for (let s = 0; s < t.length; s += 4) {
          const d = Math.hypot(t[s] - m.x, t[s + 1] - m.z);
          if (d < bd && d < Math.hypot(t[s] - e.x, t[s + 1] - e.z) * 0.95) (bd = d), (best = [t[s], t[s + 1]]);
        }
      }
      if (best) (b.mode = "hunt"), (b.wps = best);
      else if (b.mode === "hunt") (b.mode = m.out ? "back" : "plan"), (b.wps = []);
    }

    if (b.mode === "plan") {
      // giro: esci verso il prato libero, gira di lato, rientra
      let best = 0;
      let bs = -Infinity;
      for (let k = 0; k < 10; k++) {
        const ang = r() * Math.PI * 2;
        const L = b.greed * (0.6 + r() * 0.6);
        const tx = m.x + Math.cos(ang) * L;
        const tz = m.z + Math.sin(ang) * L;
        if (tx * tx + tz * tz > (R - 4) ** 2) continue;
        let s = 0;
        for (let q = 0.3; q <= 1; q += 0.35) {
          const o = f.at(m.x + Math.cos(ang) * L * q, m.z + Math.sin(ang) * L * q);
          s += o === 0 ? 2 : o === m.id ? -1 : 1;
        }
        s -= Math.abs(angDiff(m.a, ang)) * 0.8;
        if (s > bs) (bs = s), (best = ang);
      }
      const L1 = b.greed * (0.6 + r() * 0.6);
      const side = r() < 0.5 ? 1 : -1;
      const L2 = b.greed * (0.5 + r() * 0.7);
      let ax = m.x + Math.cos(best) * L1;
      let az = m.z + Math.sin(best) * L1;
      let bx = ax + Math.cos(best + side * Math.PI / 2) * L2;
      let bz = az + Math.sin(best + side * Math.PI / 2) * L2;
      [ax, az] = clampIn(ax, az, R - 4);
      [bx, bz] = clampIn(bx, bz, R - 4);
      b.wps = [ax, az, bx, bz];
      b.mode = "out";
      b.greed = Math.min(22, b.greed + r() * 1.2); // si fa più coraggioso col tempo
    }

    let tx: number;
    let tz: number;
    if (b.mode === "back" || (b.mode === "out" && b.wps.length === 0)) {
      b.mode = "back";
      const h = f.nearest(m.id, m.x, m.z, 14) ?? [m.hx, m.hz];
      [tx, tz] = h;
    } else {
      while (b.wps.length && Math.hypot(b.wps[0] - m.x, b.wps[1] - m.z) < 1.2) b.wps.splice(0, 2);
      if (!b.wps.length) {
        const h = f.nearest(m.id, m.x, m.z, 14) ?? [m.hx, m.hz];
        [tx, tz] = h;
        b.mode = m.out ? "back" : "plan";
      } else [tx, tz] = [b.wps[0], b.wps[1]];
    }
    m.want = this.safe(m, Math.atan2(tz - m.z, tx - m.x));
  }

  // Direzione più vicina a quella voluta che non porta contro la siepe o sulla propria scia.
  private safe(m: Mower, want: number): number {
    const offs = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3, 1.7, -1.7, 2.2, -2.2, 2.8, -2.8];
    let fallback = want;
    let fbScore = -Infinity;
    for (const o of offs) {
      const a = want + o;
      let ok = true;
      let score = 0;
      for (const d of [0.8, 1.7, 2.7]) {
        const px = m.x + Math.cos(a) * d;
        const pz = m.z + Math.sin(a) * d;
        if (px * px + pz * pz > (R - 1.3) ** 2) {
          ok = false;
          break;
        }
        if (m.out && m.trail.length >= 8 && trailDist2(m, px, pz, 4, false) < 0.9 * 0.9) {
          ok = false;
          break;
        }
        score += 1;
      }
      if (ok) return a;
      if (score > fbScore) (fbScore = score), (fallback = a);
    }
    return fallback;
  }
}

// Rientro nel proprio prato: la scia diventa prato e tutto quello che ha chiuso pure.
function closeLoop(f: Field, id: number, t: number[], x: number, z: number): number {
  for (let s = 0; s + 3 < t.length; s += 2) f.segment(id, t[s], t[s + 1], t[s + 2], t[s + 3], TRAIL_W / 2);
  f.segment(id, t[t.length - 2], t[t.length - 1], x, z, TRAIL_W / 2);
  return f.capture(id);
}

function clampIn(x: number, z: number, r: number): [number, number] {
  const l = Math.hypot(x, z);
  return l > r ? [(x / l) * r, (z / l) * r] : [x, z];
}

export const BOT_NAMES = [
  "Zio Bruno",
  "Sciura Pina",
  "Geometra",
  "Nonno Gino",
  "Il Vicino",
  "Brumbrum",
  "Rasoterra",
  "Tagliola",
  "Signor Prato",
  "Zia Ornella",
  "Pratolino",
  "Ciuffo",
  "Domenica",
  "Rombo",
];

export const COLORS = [
  0xe5483b, // pomodoro
  0xf28a1e, // mandarino
  0xf2c230, // limone
  0x3fa7e8, // cielo
  0x3c5ed8, // blu
  0x8a52d6, // viola
  0xec5fa6, // fragola
  0x27c2c9, // acqua
  0xf6efe2, // panna
  0xa8683a, // nocciola
  0x2e3b6b, // notte
  0xb48ee8, // lilla
];
