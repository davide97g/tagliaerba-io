// tagliaerba.io online: lobby a riempimento e partite giocate dal server (niente database, tutto in memoria).
//
// Lobby: una sola aperta alla volta, fino a MAX posti. Quando ci sono almeno MIN_REAL giocatori veri parte il
// conto alla rovescia (COUNTDOWN); intanto possono entrare altri, fino a MAX. Se si scende sotto MIN_REAL il conto
// si ferma. Allo zero la lobby diventa una partita: i posti vuoti li prendono i bot, e chi arriva dopo apre la
// lobby successiva.
//
// Partita: il server fa girare World (src/world.ts) a 60 Hz e ogni TICK manda a tutti posizioni ed eventi.
// Gli eventi portano i dati per rifare le stesse operazioni sul prato (World.replay): ogni client ha lo stesso
// identico prato senza che la griglia viaggi mai. I giocatori mandano solo la direzione voluta.
// I giocatori veri non rinascono (come in single player); i bot sì. Fine partita: qualcuno arriva al WIN del
// giardino, non resta nessun giocatore vero vivo, o scade MAX_MATCH.
//
// Costruito in un file solo con `bun run server:build` (→ ../../videogiochi/lobby/tagliaerba.js), che il sito
// deploya come servizio "lobby" dietro nginx su /lobby/. In locale: `bun run server` (porta 8796).

import { KINDS } from "../src/kinds";
import { BOT_NAMES, World, type Ev, type Mower } from "../src/world";

const PORT = Number(process.env.PORT || 8796);
const HOST = process.env.HOST || "127.0.0.1";
const PROTO = 1; // client con un protocollo diverso non entrano
const MAX = 10; // posti per partita (giocatori + bot)
const MIN_REAL = Math.max(1, Number(process.env.LOBBY_MIN || 3)); // giocatori veri per far partire il conto
const COUNTDOWN = Number(process.env.LOBBY_COUNTDOWN || 15) * 1000;
const FULL_COUNTDOWN = 3000; // a lobby piena si parte quasi subito
const SIM = 1 / 60;
const TICK = 50; // ms tra un invio e l'altro (20 Hz), 3 passi di simulazione l'uno
const WIN = 0.95;
const MAX_MATCH = 15 * 60_000;
const MAX_MATCHES = 20;
const MAX_PER_IP = 12;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Human = {
  id: string; // segreto (localStorage vg-player): non esce mai
  nick: string;
  kind: number;
  ws: Bun.ServerWebSocket<Sock> | null;
  mower: Mower | null;
  want: number;
};
type Lobby = { humans: Human[]; startAt: number | null; timer: ReturnType<typeof setTimeout> | null };
type Match = {
  world: World;
  humans: Human[];
  timer: ReturnType<typeof setInterval>;
  started: number;
  over: boolean;
};
type Sock = { human: Human | null; lobby: Lobby | null; match: Match | null; ip: string; msgs: number; window: number };

let lobby: Lobby = newLobby();
const matches = new Set<Match>();
const perIp = new Map<string, number>();

function newLobby(): Lobby {
  return { humans: [], startAt: null, timer: null };
}

function cleanNick(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .normalize("NFC")
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

function send(h: Human, msg: unknown) {
  const ws = h.ws;
  if (!ws) return;
  try {
    ws.send(typeof msg === "string" ? msg : JSON.stringify(msg));
  } catch {
    /* socket chiuso */
  }
}

// ---------- lobby ----------
function lobbyState(l: Lobby) {
  return {
    t: "lobby",
    players: l.humans.map((h) => ({ nick: h.nick, kind: h.kind })),
    min: MIN_REAL,
    max: MAX,
    left: l.startAt === null ? null : Math.max(0, Math.ceil((l.startAt - Date.now()) / 1000)),
  };
}

function lobbyBroadcast(l: Lobby) {
  const msg = JSON.stringify(lobbyState(l));
  for (const h of l.humans) send(h, msg);
}

function lobbyCheck(l: Lobby) {
  const n = l.humans.length;
  if (n < MIN_REAL) {
    // sotto il minimo: niente conto alla rovescia
    if (l.timer) clearTimeout(l.timer);
    l.timer = null;
    l.startAt = null;
  } else {
    const want = n >= MAX ? FULL_COUNTDOWN : COUNTDOWN;
    const at = Date.now() + want;
    if (l.startAt === null || at < l.startAt) {
      if (l.timer) clearTimeout(l.timer);
      l.startAt = at;
      l.timer = setTimeout(() => startMatch(l), want);
    }
  }
  lobbyBroadcast(l);
}

// il conto alla rovescia arriva ai client una volta al secondo
setInterval(() => {
  if (lobby.startAt !== null) lobbyBroadcast(lobby);
}, 1000);

function lobbyLeave(h: Human) {
  const i = lobby.humans.indexOf(h);
  if (i < 0) return;
  lobby.humans.splice(i, 1);
  lobbyCheck(lobby);
}

// ---------- partita ----------
function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

// eventi in forma compatta; le coordinate restano esatte (servono a rifare le stesse operazioni sul prato)
function packEv(e: Ev): unknown[] {
  if (e.type === "spawn") return ["s", e.id, e.x, e.z, e.a];
  if (e.type === "leave") return ["l", e.id, e.x, e.z];
  if (e.type === "capture") return ["c", e.id, e.x, e.z, e.trail];
  return ["d", e.id, e.by, e.cause, e.x, e.z];
}

function startMatch(l: Lobby) {
  if (l !== lobby) return;
  if (l.timer) clearTimeout(l.timer);
  lobby = newLobby();
  const humans = l.humans.filter((h) => h.ws);
  if (humans.length === 0) return;
  if (matches.size >= MAX_MATCHES) {
    for (const h of humans) send(h, { t: "error", msg: "Server pieno, riprova tra poco" });
    return;
  }
  const seed = Math.floor(Math.random() * 1e9);
  const world = new World(seed);
  const used = new Set<number>();
  const roster: { id: number; name: string; kind: number; bot: boolean }[] = [];
  for (const h of humans) {
    let k = h.kind;
    if (used.has(k)) k = KINDS.findIndex((kd, i) => !kd.secret && !used.has(i));
    used.add(k);
    const m = world.add(h.nick || "Tosaerba", KINDS[k].color, true, false);
    h.mower = m;
    h.want = m.a;
    roster.push({ id: m.id, name: m.name, kind: k, bot: false });
  }
  const free = shuffle(KINDS.map((_, i) => i).filter((i) => !KINDS[i].secret && !used.has(i)));
  const names = shuffle(BOT_NAMES.slice());
  for (let i = 0; world.mowers.length < MAX; i++) {
    const k = free[i % free.length];
    const m = world.add(names[i % names.length], KINDS[k].color, false, true);
    roster.push({ id: m.id, name: m.name, kind: k, bot: true });
  }
  const ev = world.events.map(packEv);
  world.events.length = 0;
  const match: Match = { world, humans, timer: 0 as unknown as ReturnType<typeof setInterval>, started: Date.now(), over: false };
  for (const h of humans) {
    if (h.ws) (h.ws.data.lobby = null), (h.ws.data.match = match);
    send(h, { t: "start", proto: PROTO, you: h.mower!.id, seed, roster, ev, win: WIN });
  }
  match.timer = setInterval(() => tick(match), TICK);
  matches.add(match);
}

function tick(match: Match) {
  const w = match.world;
  for (const h of match.humans) if (h.mower?.alive) h.mower.want = h.want;
  for (let i = 0; i < Math.round(TICK / 1000 / SIM); i++) w.step(SIM);
  const ev = w.events.map(packEv);
  w.events.length = 0;
  // posizioni: x, z (cm), direzione (mrad), 1 vivo + 2 fuori dal prato
  const pos: number[] = [];
  for (const m of w.mowers) pos.push(Math.round(m.x * 100), Math.round(m.z * 100), Math.round(m.a * 1000), (m.alive ? 1 : 0) | (m.out ? 2 : 0));
  const msg = JSON.stringify({ t: "tick", time: r2(w.t), pos, ev });
  for (const h of match.humans) send(h, msg);
  if (match.over) return;
  let winner: Mower | null = null;
  for (const m of w.mowers) if (m.alive && w.field.share(m.id) >= WIN) winner = m;
  const humansAlive = match.humans.some((h) => h.ws && h.mower?.alive);
  if (winner) endMatch(match, winner.id, "win");
  else if (!humansAlive) endMatch(match, null, "empty");
  else if (Date.now() - match.started > MAX_MATCH) {
    let lead: Mower | null = null;
    for (const m of w.mowers) if (m.alive && (!lead || w.field.share(m.id) > w.field.share(lead.id))) lead = m;
    endMatch(match, lead?.id ?? null, "time");
  }
}

function endMatch(match: Match, winner: number | null, why: "win" | "time" | "empty") {
  match.over = true;
  for (const h of match.humans) send(h, { t: "end", winner, why });
  // qualche secondo di prato ancora vivo dietro al pannello finale, poi la partita sparisce
  setTimeout(() => {
    clearInterval(match.timer);
    matches.delete(match);
    for (const h of match.humans) if (h.ws) h.ws.data.match = null;
  }, 4000);
}

function matchLeave(match: Match, h: Human) {
  h.ws = null;
  const m = h.mower;
  if (m && m.alive && !match.over) match.world.kill(m, m.id, "quit");
}

// ---------- messaggi ----------
function onMessage(ws: Bun.ServerWebSocket<Sock>, raw: string) {
  const d = ws.data;
  const now = Date.now();
  if (now - d.window > 1000) (d.window = now), (d.msgs = 0);
  if (++d.msgs > 60) return;
  let msg: { t?: unknown; [k: string]: unknown };
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  if (!msg || typeof msg !== "object") return;

  if (msg.t === "join") {
    if (d.human) return;
    if (msg.proto !== PROTO) {
      ws.send(JSON.stringify({ t: "error", msg: "Versione vecchia del gioco: ricarica la pagina" }));
      return;
    }
    const id = typeof msg.id === "string" && ID_RE.test(msg.id) ? msg.id : crypto.randomUUID();
    let kind = Number(msg.kind);
    if (!Number.isInteger(kind) || kind < 0 || kind >= KINDS.length) kind = 0;
    // lo stesso giocatore in due schede: resta la più recente
    const twin = lobby.humans.find((h) => h.id === id);
    if (twin) {
      const old = twin.ws;
      lobbyLeave(twin);
      if (old) {
        old.data.human = null;
        old.data.lobby = null;
        try {
          old.send(JSON.stringify({ t: "error", msg: "Sei entrato da un'altra scheda" }));
          old.close(4000, "doppio");
        } catch {
          /* già chiuso */
        }
      }
    }
    const h: Human = { id, nick: cleanNick(msg.nick), kind, ws, mower: null, want: 0 };
    d.human = h;
    d.lobby = lobby;
    lobby.humans.push(h);
    lobbyCheck(lobby);
    return;
  }

  if (msg.t === "steer") {
    const a = Number(msg.a);
    if (d.human && d.match && Number.isFinite(a)) d.human.want = a;
    return;
  }

  if (msg.t === "leave") ws.close(1000, "ciao");
}

function onClose(ws: Bun.ServerWebSocket<Sock>) {
  const d = ws.data;
  const n = (perIp.get(d.ip) ?? 1) - 1;
  if (n <= 0) perIp.delete(d.ip);
  else perIp.set(d.ip, n);
  const h = d.human;
  if (!h || h.ws !== ws) return;
  if (d.match) matchLeave(d.match, h);
  else if (d.lobby === lobby) {
    h.ws = null;
    lobbyLeave(h);
  }
}

Bun.serve<Sock, undefined>({
  port: PORT,
  hostname: HOST,
  fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === "/lobby/health") return Response.json({ ok: true, waiting: lobby.humans.length, matches: matches.size });
    if (url.pathname === "/lobby/tagliaerba") {
      const ip = req.headers.get("cf-connecting-ip") || "local";
      const n = perIp.get(ip) ?? 0;
      if (ip !== "local" && n >= MAX_PER_IP) return new Response("troppe connessioni", { status: 429 });
      if (server.upgrade(req, { data: { human: null, lobby: null, match: null, ip, msgs: 0, window: 0 } })) {
        perIp.set(ip, n + 1);
        return;
      }
      return new Response("upgrade richiesto", { status: 426 });
    }
    return new Response("not found", { status: 404 });
  },
  websocket: {
    maxPayloadLength: 4 * 1024,
    idleTimeout: 60,
    sendPings: true,
    message(ws, msg) {
      if (typeof msg === "string") onMessage(ws, msg);
    },
    close: onClose,
  },
});
console.log(`tagliaerba lobby su ${HOST}:${PORT} (min ${MIN_REAL} veri, max ${MAX})`);
