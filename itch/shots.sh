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
ab open "http://localhost:5353/?cover&seed=3"
sleep 3
ab eval 'const s=document.createElement("style"); s.textContent=`#hud,.tag,.picker,.cta,#title-board,#padbar,#feed{display:none!important} .logo{margin-top:26px!important;transform:rotate(-5deg)} .logo span{font-size:96px!important;line-height:.88;background:linear-gradient(180deg,#fff6a8 0%,#ffd23a 45%,#ff5fb0 100%);-webkit-background-clip:text;background-clip:text;color:transparent!important;-webkit-text-stroke:4px #1f1030;text-shadow:none!important;filter:drop-shadow(0 7px 0 #1f1030) drop-shadow(0 0 22px rgba(255,95,200,.8))} .logo .b{background-image:linear-gradient(180deg,#ffffff 0%,#5ff2ff 45%,#8a5bff 100%)!important;font-size:112px!important}`; document.head.append(s); document.activeElement.blur(); 1'
sleep 1.5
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
