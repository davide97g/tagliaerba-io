# tagliaerba.io

Gioco della serie "Videogiochi della mia infanzia", genere conquista territorio. Robot tosaerba giocattolo in un
giardino rotondo: esci dal tuo prato lasciando una scia di erba tagliata, rientra e tutto quello che hai chiuso
diventa tuo, a strisce del tuo colore. Se qualcuno passa sulla tua scia sei fuori, e lo stesso vale per te sulla
loro. Contro 10 tosaerba bot che si fanno più coraggiosi col tempo. Vinci al 95% del giardino.

- `src/world.ts`: logica pura (griglia di celle da 0,2 m, riempimento dall'esterno quando chiudi il giro,
  collisioni, IA dei bot). Gira anche senza grafica: `bun run sim [secondi] [seed]`.
- `src/main.ts`: Three.js. Il terreno è uno shader che legge l'id del padrone per cella e traccia i confini
  lisci (voto bilineare); erba alta instanced che si abbassa dove il prato ha un padrone.
- `src/models.ts`: tosaerba in vinile, siepe, alberi, casa, fatti di primitive.
- `src/audio.ts`: motorino, effetti e musichetta fischiettata generati con Web Audio.
- `src/scores.ts`: classifica condivisa della serie (GAME = tagliaerba-io), punteggio = picco di prato × 100.

```sh
bun run build   # dist/
bun run dev     # build + http://localhost:5352
bun run check   # typecheck
bun run sim     # partita di soli bot, senza grafica
```

Due modalità dal menù: **DA SOLO** (tu contro 10 bot, tutto nel browser) e **ONLINE**.

Online (`server/lobby.ts`, client in `src/net.ts`): una lobby aperta alla volta, fino a 10 posti. Con almeno 3
giocatori veri parte un conto alla rovescia di 15 s (intanto entrano altri; a 10 si parte in 3 s; se si scende sotto
3 si ferma); al via i bot prendono i posti vuoti. La partita la gioca il server (`World` a 60 Hz, 20 invii al
secondo): i client mandano solo la direzione e rigiocano gli eventi (`World.replay`: spawn, uscita, presa con la scia
esatta, morte), così hanno lo stesso identico prato senza che la griglia viaggi. Gli altri sono interpolati 100 ms
indietro, il proprio tosaerba è proiettato in avanti. Chi muore resta a guardare; la partita finisce a 95%, quando
non resta nessun giocatore vero vivo, o dopo 15 minuti.

```sh
bun run server        # lobby in locale su :8796 (LOBBY_MIN=2 LOBBY_COUNTDOWN=3 per provare da soli)
bun run server:build  # → ../../videogiochi/lobby/tagliaerba.js, che il sito deploya (servizio "lobby", /lobby/)
```

Il client va su `ws://localhost:8796` quando la pagina è su localhost (`?lobby=PORTA` per cambiarla), altrimenti su
`wss://videogiochi.davideghiotto.it/lobby/tagliaerba`. Per i test: `window.__pm` (stato, impronta del prato `hash()`,
`drain()`, `want(a)`).

Comandi: solo tastiera, ← → o A/D per sterzare (niente mouse), Spazio da solo, O online, M audio, P pausa. Telefono: joystick nella barra sotto il prato.
Per i test: `?bot` (autopilota), `?play`, `?seed=N`, `?t=S` (salta avanti S secondi), `?touch`.
