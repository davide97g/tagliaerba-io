// Partita di soli bot, senza grafica: `bun run sim [secondi] [seed]`.
// Controlla che i bot catturino, muoiano per motivi sensati e che il riempimento resti veloce.
import { World, BOT_NAMES, COLORS } from "../src/world";

const secs = Number(Bun.argv[2] || 180);
const seed = Number(Bun.argv[3] || 7);
const w = new World(seed);
for (let i = 0; i < 11; i++) w.add(BOT_NAMES[i], COLORS[i], false, true);

const causes: Record<string, number> = {};
let captures = 0;
let gained = 0;
let worst = 0;
const dt = 1 / 60;
const t0 = performance.now();
for (let s = 0; s < secs / dt; s++) {
  const a = performance.now();
  w.step(dt);
  worst = Math.max(worst, performance.now() - a);
  for (const e of w.events) {
    if (e.type === "death") causes[e.cause] = (causes[e.cause] || 0) + 1;
    if (e.type === "capture") (captures++, (gained += e.gained));
  }
  w.events.length = 0;
}
const ms = performance.now() - t0;
console.log(`${secs}s simulati in ${(ms / 1000).toFixed(2)}s, step peggiore ${worst.toFixed(1)} ms`);
console.log(`catture ${captures} (media ${(gained / Math.max(1, captures)).toFixed(0)} celle), morti`, causes);
const rows = w.mowers
  .map((m) => ({ n: m.name, now: (w.field.share(m.id) * 100).toFixed(1), peak: (m.peak * 100).toFixed(1), kills: m.kills }))
  .sort((a, b) => Number(b.now) - Number(a.now));
console.table(rows);
console.log(`libero ${((w.field.count[0] / w.field.total) * 100).toFixed(1)}%`);
