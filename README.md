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

Comandi: mouse, frecce o WASD per sterzare, M audio, P pausa. Telefono: joystick nella barra sotto il prato.
Per i test: `?bot` (autopilota), `?play`, `?seed=N`, `?t=S` (salta avanti S secondi), `?touch`.
