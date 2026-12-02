// I tosaerba: stessa meccanica per tutti, cambiano modello, prato che lasciano, scia e sfalci.
// `pattern` è l'indice del motivo nello shader del terreno (main.ts, colOf).
export type Kind = {
  key: string;
  name: string;
  desc: string;
  color: number; // colore del prato e della classifica
  trail: number; // colore base della scia
  trailFx: "plain" | "rainbow" | "ember" | "disco" | "ice";
  bits: number[]; // colori degli sfalci
  pattern: number;
  secret?: boolean; // si sblocca trovando il nanetto d'oro
};

export const KINDS: Kind[] = [
  { key: "robot", name: "Robottino", desc: "Strisce da campo da calcio", color: 0xe5483b, trail: 0xff8f80, trailFx: "plain", bits: [0x6fb447, 0x9fd36a], pattern: 0 },
  { key: "trattore", name: "Trattorino", desc: "Scacchiera da giardino inglese", color: 0xf28a1e, trail: 0xffc27a, trailFx: "plain", bits: [0x6fb447, 0x8a6a40], pattern: 1 },
  { key: "ape", name: "Ape Regina", desc: "Nido d'ape che cola miele", color: 0xf2c230, trail: 0xffe17a, trailFx: "plain", bits: [0xf2c230, 0x6fb447], pattern: 2 },
  { key: "squalo", name: "Squalo", desc: "Il prato diventa mare", color: 0x2f8fe0, trail: 0x9fdcff, trailFx: "plain", bits: [0xbfe8ff, 0xffffff], pattern: 3 },
  { key: "spazzaneve", name: "Spazzaneve", desc: "Ghiaccio che luccica", color: 0x9fd8f0, trail: 0xffffff, trailFx: "ice", bits: [0xffffff, 0xd8f2ff], pattern: 4 },
  { key: "ufo", name: "UFO", desc: "Cerchi nel grano", color: 0x8a52d6, trail: 0xc9a6ff, trailFx: "plain", bits: [0x9dff7a, 0xd9c27a], pattern: 5 },
  { key: "unicorno", name: "Unicorno", desc: "Arcobaleno e stelline", color: 0xec5fa6, trail: 0xffffff, trailFx: "rainbow", bits: [0xff6fb5, 0xffe066, 0x7fd8ff, 0xb48ee8], pattern: 6 },
  { key: "drago", name: "Drago", desc: "Lava che brucia l'erba", color: 0x3a2a2e, trail: 0xff7a1a, trailFx: "ember", bits: [0xff7a1a, 0xffd23a, 0x3a2a2e], pattern: 7 },
  { key: "mucca", name: "Mucca", desc: "Macchie bianche e nere", color: 0xf6efe2, trail: 0xffffff, trailFx: "plain", bits: [0x6fb447, 0xffffff], pattern: 8 },
  { key: "zen", name: "Monaco Zen", desc: "Sabbia rastrellata", color: 0xe0c08c, trail: 0xf3dfb6, trailFx: "plain", bits: [0xe0c08c, 0xc9a66b], pattern: 9 },
  { key: "disco", name: "Discoteca", desc: "Pista che balla a tempo", color: 0x3c4fd8, trail: 0xffffff, trailFx: "disco", bits: [0xff5fd2, 0x5ff2ff, 0xffe95f], pattern: 10 },
  { key: "lumaca", name: "Lumaca", desc: "Spirali di bava glitter", color: 0xb48ee8, trail: 0xe6d6ff, trailFx: "plain", bits: [0xe6d6ff, 0xffffff], pattern: 11 },
  { key: "nano", name: "Nanetto d'Oro", desc: "Prato d'oro che luccica · segreto!", color: 0xf2b81e, trail: 0xfff0a0, trailFx: "plain", bits: [0xffd23a, 0xfff0a0, 0xffffff], pattern: 12, secret: true },
];
