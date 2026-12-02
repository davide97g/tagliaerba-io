#!/usr/bin/env bash
# Copertina tamarra (630x500 @2x = 1260x1000, vale per itch e per il calendario) + screenshot 960x720, audio muto.
# Usa agent-browser (Chrome headless) sulla build locale. Uscita: itch/cover.png, itch/out/screenshots/*.png
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/itch/out/screenshots"
mkdir -p "$OUT"
bun run build >/dev/null
bunx serve dist -l 5353 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; agent-browser close >/dev/null 2>&1 || true' EXIT
until curl -s -o /dev/null localhost:5353/; do sleep 0.5; done
ab() { agent-browser "$@" >/dev/null; }

ab set viewport 630 500 2
ab open "http://localhost:5353/"
ab eval 'localStorage.setItem("pm-muted","1"); 1'
# copertina = frame vero di gioco (disco di giorno, scia arcobaleno, HUD) + logo "tagliaerba.io" in basso a sinistra.
# Il sim gira in tempo reale: ogni run cambia un po', rilanciare finché il frame è bello.
ab open "http://localhost:5353/?seed=8&bot&god&play&t=60&day&kind=10"
sleep 2.5
ab eval "$(cat itch/cover-logo.js)"
sleep .5
ab screenshot "$PWD/itch/cover.png"

ab set viewport 960 720 1
ab open "http://localhost:5353/?seed=11&day"
sleep 2.5
ab eval 'document.activeElement.blur(); 1'
ab screenshot "$OUT/01-titolo.png"
ab open "http://localhost:5353/?seed=5&bot&god&play&t=40&day&kind=7"
sleep 2.5
ab screenshot "$OUT/02-drago.png"
ab open "http://localhost:5353/?seed=8&bot&god&play&t=60&night&kind=10"
sleep 2.5
ab screenshot "$OUT/03-notte-disco.png"
ab open "http://localhost:5353/?seed=12&bot&god&play&t=50&day&kind=6"
sleep 2.5
ab screenshot "$OUT/04-unicorno.png"
ab open "http://localhost:5353/?seed=21&bot&god&play&t=70&night&kind=3"
sleep 2.5
ab screenshot "$OUT/05-squalo-notte.png"
ls "$OUT"
