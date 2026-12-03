import * as THREE from "three";
import { World, Field, Mower, Ev, Cause, R, N, CELL, ORIGIN, TRAIL_W, SPEED, BOT_NAMES } from "./world";
import { KINDS } from "./kinds";
import { makeMower, MowerModel, tuftGeometry, hedge, tree, flowerBed, house } from "./models";
import { initAudio, toggleMute, isMuted, sfx, engineOn, engineSet, engineOff, musicFull, drop, beat, BPM } from "./audio";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import * as scores from "./scores";
import { Net, type EndWhy, type LobbyInfo, type RosterEntry } from "./net";
import { Decor, gnome } from "./decor";

const qs = new URLSearchParams(location.search);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const kindOf: number[] = []; // id del tosaerba -> indice in KINDS
const kindFor = (m: Mower) => KINDS[kindOf[m.id] ?? 0];
const WIN = 0.95;
const COVER = qs.has("cover"); // scena ferma per copertina e locandine
const CAM_ZOOM = Number(qs.get("zoom")) || 1; // ?zoom=0.6: camera più vicina (video)
const FREEZE = qs.has("freeze"); // mondo fermo dopo ?t= (screenshot ripetibili)

// ---------- renderer ----------
const canvas = $<HTMLCanvasElement>("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: qs.has("shot") });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const SKY = 0xbfe3f0;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 70, 150);
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 400);

const hemi = new THREE.HemisphereLight(0xe8f6ff, 0x55803a, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera;
sc.left = -26;
sc.right = 26;
sc.top = 26;
sc.bottom = -26;
sc.near = 1;
sc.far = 80;
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);

// bagliore: solo ciò che supera la soglia (lava, neon, lucine, scie che brillano)
const hasPadEarly = matchMedia("(pointer: coarse)").matches || qs.has("touch");
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let night = false;
try {
  night = localStorage.getItem("pm-night") === "1";
} catch {
  /* niente */
}
if (qs.has("night")) night = true;
if (qs.has("day")) night = false;

function resize() {
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  // tetto ~2.2 MP: sui Retina grandi la GPU non regge il fill pieno
  const pr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / (w * h)));
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  // il bagliore a mezza risoluzione (un quarto sui telefoni): costa poco e sfuma meglio
  const bs = hasPadEarly ? 0.25 : 0.5;
  bloom.resolution.set(w * pr * bs, h * pr * bs);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// ---------- giorno / notte ----------
const outerMat = new THREE.MeshLambertMaterial({ color: 0x5c9a40 });
function applyTheme() {
  const sky = night ? 0x0b0d2a : SKY;
  (scene.background as THREE.Color).setHex(sky);
  (scene.fog as THREE.Fog).color.setHex(sky);
  hemi.color.setHex(night ? 0x6f7cff : 0xe8f6ff);
  hemi.groundColor.setHex(night ? 0x1a2a3a : 0x55803a);
  hemi.intensity = night ? 0.9 : 1.5;
  sun.color.setHex(night ? 0xa9b8ff : 0xfff0d6);
  sun.intensity = night ? 1.4 : 2.6;
  bloom.strength = night ? 0.8 : 0.45;
  bloom.threshold = night ? 0.8 : 0.92;
  bloom.radius = night ? 0.6 : 0.5;
  groundUniforms.nightK.value = night ? 1 : 0;
  lastBeatN = -1;
  const b = $("night");
  b.textContent = night ? "☀ GIORNO" : "☾ NOTTE";
  b.setAttribute("aria-pressed", String(night));
}

// ---------- mondo fuori dal giardino ----------
const outer = new THREE.Mesh(new THREE.CircleGeometry(170, 64), outerMat);
outer.rotation.x = -Math.PI / 2;
outer.position.y = -0.03;
outer.receiveShadow = true;
scene.add(outer);
scene.add(hedge(R));
{
  const r = (s: number) => Math.abs(Math.sin(s * 91.7 + 3.3) * 43758.5) % 1;
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r(i) * 0.1;
    const d = R + 5 + r(i + 7) * 22;
    const t = tree(i);
    t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    t.scale.setScalar(0.9 + r(i + 3) * 0.8);
    scene.add(t);
  }
  for (let i = 0; i < 30; i++) {
    const a = r(i + 50) * Math.PI * 2;
    const d = R + 2.6 + r(i + 80) * 2.5;
    const f = flowerBed(i);
    f.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    scene.add(f);
  }
  const h = house();
  h.position.set(6, 0, -R - 16);
  scene.add(h);
}

// ---------- prato: griglia dei padroni sulla GPU ----------
// La texture tiene solo l'id del padrone per cella. Lo shader del terreno pesa le 4 celle vicine
// (bilineare) e sceglie il padrone col peso maggiore: il confine diventa una curva liscia, non una scala.
const idData = new Uint8Array(N * N);
const idTex = new THREE.DataTexture(idData, N, N, THREE.RedFormat, THREE.UnsignedByteType);
idTex.magFilter = THREE.NearestFilter;
idTex.minFilter = THREE.NearestFilter;
idTex.unpackAlignment = 1;
const palette = Array.from({ length: 16 }, () => new THREE.Color(0xcccccc));
const caps = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)); // onde di conquista: x, z, t0, id
let capNext = 0;
const groundUniforms = {
  idTex: { value: idTex },
  pal: { value: palette },
  kind: { value: new Array(16).fill(0) as number[] },
  uTime: { value: 0 },
  uBeat: { value: 0 },
  burnTex: { value: null as THREE.DataTexture | null },
  burn: { value: new THREE.Vector4(-99, 0, 0, 0) }, // t0, id
  nightK: { value: 0 },
  caps: { value: caps },
  grassA: { value: new THREE.Color(0x4f8f30) },
  grassB: { value: new THREE.Color(0x6aa83f) },
  outerCol: { value: new THREE.Color(0x5c9a40) },
};
const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
groundMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, groundUniforms);
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec2 vXZ;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
  sh.fragmentShader = sh.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec2 vXZ;
uniform sampler2D idTex;
uniform vec3 pal[16];
uniform vec3 grassA, grassB, outerCol;
float idAt(vec2 c) { return floor(texture2D(idTex, (c + 0.5) / ${N}.0).r * 255.0 + 0.5); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
uniform float kind[16];
uniform float uTime;
uniform float uBeat;
uniform sampler2D burnTex;
uniform vec4 burn;
uniform float nightK;
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453), f.x),
             mix(fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453), fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453), f.x), f.y);
}
uniform vec4 caps[6];
vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// Voronoi: distanza dal centro, distanza dal bordo, hash della cella
vec3 voro(vec2 x) {
  vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + h22(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  float me = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 r = g + h22(n + g) - f;
    if (dot(mr - r, mr - r) > 1e-5) me = min(me, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(sqrt(md), me, h21(n + mg));
}
vec3 hsv(float h, float s, float v) { vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return pow(v * mix(vec3(1.0), k, s), vec3(2.2)); }
float twinkle(vec2 p, float dens, float speed) {
  vec2 c = floor(p);
  float h = h21(c);
  return step(1.0 - dens, h) * max(0.0, sin(uTime * speed + h * 60.0)) * (1.0 - smoothstep(0.05, 0.3, length(fract(p) - 0.5)));
}
vec3 colOf(float id, vec2 p, inout vec3 glow) {
  if (id > 250.0) return outerCol;
  if (id < 0.5) {
    float n = sin(p.x * 1.7 + sin(p.y * 0.9) * 2.0) * cos(p.y * 1.3 - p.x * 0.4) * 0.5 + 0.5;
    float f = h21(floor(p * 9.0));
    return mix(grassA, grassB, n * 0.75 + f * 0.25);
  }
  vec3 c = pal[int(id)];
  int k = int(kind[int(id)] + 0.5);
  if (k == 1) { // scacchi
    return c * (mod(floor(p.x / 1.8) + floor(p.y / 1.8), 2.0) > 0.5 ? 1.0 : 0.74);
  } else if (k == 2) { // nido d'ape
    vec2 r = vec2(1.0, 1.7320508);
    vec2 hp = p * 1.1;
    vec2 a = mod(hp, r) - r * 0.5;
    vec2 b = mod(hp - r * 0.5, r) - r * 0.5;
    vec2 g = dot(a, a) < dot(b, b) ? a : b;
    vec2 ag = abs(g);
    float hd = max(dot(ag, normalize(vec2(1.0, 1.7320508))), ag.x);
    float edge = smoothstep(0.4, 0.46, hd);
    vec3 honey = c * (1.15 - hd * 0.9);
    glow += c * 0.12 * (1.0 - hd * 2.0);
    return mix(honey, c * vec3(0.45, 0.28, 0.08), edge);
  } else if (k == 3) { // mare
    float w = sin(p.x * 1.1 + uTime * 1.6) + sin(p.y * 1.4 - uTime * 1.2) + sin((p.x + p.y) * 0.7 + uTime * 0.9);
    vec3 v = voro(p * 0.8 + vec2(uTime * 0.25, uTime * 0.17));
    float line = 1.0 - smoothstep(0.0, 0.07, v.y);
    glow += vec3(0.15, 0.3, 0.4) * line;
    return c * (0.82 + 0.07 * w) + vec3(0.35, 0.6, 0.8) * line * 0.4;
  } else if (k == 4) { // ghiaccio
    vec3 v = voro(p * 0.55);
    float crack = 1.0 - smoothstep(0.0, 0.045, v.y);
    glow += vec3(1.0) * twinkle(p * 4.0, 0.05, 5.0) * 1.2;
    return mix(c * (0.82 + 0.22 * v.z), vec3(1.0), crack * 0.85);
  } else if (k == 5) { // cerchi nel grano
    vec2 cell = floor(p / 8.0);
    vec2 cc = cell * 8.0 + 4.0 + (h22(cell) - 0.5) * 2.5;
    float d = length(p - cc);
    float ring = step(0.5, fract(d * 0.5 - 0.25));
    vec3 wheat = mix(c, vec3(0.75, 0.55, 0.2), 0.35);
    vec3 col = mix(c * 0.75, wheat * 1.25, ring) * (0.95 + 0.05 * sin(p.x * 9.0));
    if (d < 0.9) col = wheat * 1.35;
    return col;
  } else if (k == 6) { // arcobaleno
    vec3 rb = hsv(fract((p.x + p.y) * 0.035 + uTime * 0.06), 0.6, 0.98);
    float st = twinkle(p * 2.0, 0.08, 4.0);
    glow += vec3(1.0, 0.95, 0.8) * st * 1.4;
    return mix(rb, c, 0.15);
  } else if (k == 7) { // lava
    vec3 v = voro(p * 0.45);
    float crack = 1.0 - smoothstep(0.0, 0.14, v.y);
    float pulse = 0.55 + 0.45 * sin(uTime * 2.5 + v.z * 6.28);
    vec3 hot = mix(vec3(1.0, 0.18, 0.01), vec3(1.0, 0.7, 0.08), clamp(1.0 - v.y * 7.0, 0.0, 1.0));
    glow += hot * crack * pulse * 1.3;
    return mix(c * (0.6 + 0.5 * v.z), hot, crack);
  } else if (k == 8) { // mucca
    vec3 v = voro(p * 0.42);
    float spot = (1.0 - smoothstep(0.3, 0.36, v.x + sin(p.x * 3.0 + p.y * 2.0) * 0.04)) * step(0.5, v.z);
    return mix(c, vec3(0.015), spot);
  } else if (k == 9) { // sabbia zen
    vec2 cell = floor(p / 9.0);
    vec2 cc = cell * 9.0 + 4.5 + (h22(cell) - 0.5) * 3.0;
    float d = length(p - cc);
    float g = d < 3.2 ? sin(d * 10.0) : sin((p.x * 0.7 + p.y * 0.3 + sin(p.y * 0.35) * 1.2) * 10.0);
    vec3 col = c * (0.88 + 0.12 * g);
    if (d < 0.75) col = vec3(0.32, 0.3, 0.28) * (0.8 + 0.4 * h21(floor(p * 6.0)));
    return col;
  } else if (k == 10) { // discoteca
    vec2 t = floor(p / 1.4);
    vec2 f = fract(p / 1.4);
    float bt = uBeat;
    float beat = floor(bt);
    vec3 tile = hsv(h21(t + beat * 0.37), 0.75, 1.0);
    float on = step(0.5, h21(t * 1.3 + beat));
    float edge = step(0.06, f.x) * step(0.06, f.y);
    glow += tile * on * edge * (1.0 - fract(bt) * 0.7) * 0.9;
    return mix(c * 0.45, tile, on * edge * 0.8);
  } else if (k == 12) { // oro del nanetto
    vec3 v = voro(p * 0.9);
    float rim = 1.0 - smoothstep(0.0, 0.08, v.y);
    float sweep = smoothstep(0.92, 1.0, sin((p.x - p.y) * 0.12 - uTime * 1.4));
    glow += vec3(1.0, 0.85, 0.4) * (twinkle(p * 3.0, 0.08, 7.0) * 1.5 + sweep * 0.3);
    return c * (0.78 + 0.32 * v.z) * (1.0 - rim * 0.3) + vec3(1.0, 0.9, 0.5) * sweep * 0.3;
  } else if (k == 11) { // spirali di lumaca
    vec2 cell = floor(p / 6.0);
    vec2 q = p - (cell * 6.0 + 3.0);
    float sp = sin(atan(q.y, q.x) + log(length(q) + 0.3) * 5.0 - uTime * 0.6);
    glow += vec3(1.0, 0.9, 1.0) * twinkle(p * 3.0, 0.06, 6.0);
    return c * (0.8 + 0.2 * sp);
  }
  return c * (mod(floor((p.x + p.y) / 2.4), 2.0) > 0.5 ? 1.0 : 0.86); // strisce
}`,
    )
    .replace(
      "#include <map_fragment>",
      `#include <map_fragment>
{
  vec2 g = (vXZ - (${ORIGIN.toFixed(4)})) / ${CELL.toFixed(4)} - 0.5;
  vec2 i0 = floor(g);
  vec2 f = g - i0;
  float ia = idAt(i0), ib = idAt(i0 + vec2(1.0, 0.0)), ic = idAt(i0 + vec2(0.0, 1.0)), id4 = idAt(i0 + vec2(1.0, 1.0));
  float wa = (1.0 - f.x) * (1.0 - f.y), wb = f.x * (1.0 - f.y), wc = (1.0 - f.x) * f.y, wd = f.x * f.y;
  float sa = wa + (ib == ia ? wb : 0.0) + (ic == ia ? wc : 0.0) + (id4 == ia ? wd : 0.0);
  float sb = wb + (ia == ib ? wa : 0.0) + (ic == ib ? wc : 0.0) + (id4 == ib ? wd : 0.0);
  float sc = wc + (ia == ic ? wa : 0.0) + (ib == ic ? wb : 0.0) + (id4 == ic ? wd : 0.0);
  float sd = wd + (ia == id4 ? wa : 0.0) + (ib == id4 ? wb : 0.0) + (ic == id4 ? wc : 0.0);
  float b1 = ia, w1 = sa, b2 = ia, w2 = -1.0;
  if (sb > w1) { b2 = b1; w2 = w1; b1 = ib; w1 = sb; } else if (ib != b1 && sb > w2) { b2 = ib; w2 = sb; }
  if (sc > w1) { if (ic != b1) { b2 = b1; w2 = w1; } b1 = ic; w1 = sc; } else if (ic != b1 && sc > w2) { b2 = ic; w2 = sc; }
  if (sd > w1) { if (id4 != b1) { b2 = b1; w2 = w1; } b1 = id4; w1 = sd; } else if (id4 != b1 && sd > w2) { b2 = id4; w2 = sd; }
  if (w2 < 0.0) { b2 = b1; w2 = 0.0; }
  vec3 g1 = vec3(0.0), g2 = vec3(0.0);
  vec3 c1 = colOf(b1, vXZ, g1);
  vec3 c2 = b2 == b1 ? c1 : colOf(b2, vXZ, g2); // dentro un prato basta un colore
  if (b2 == b1) g2 = g1;
  // bordo scuro sul lato del padrone, poi antialias tra i due colori
  float m = w1 - w2;
  float aa = fwidth(m) * 1.2 + 1e-4;
  if (b1 > 0.5 && b1 < 250.0) c1 *= mix(0.68, 1.0, smoothstep(0.08, 0.3, m));
  if (b2 > 0.5 && b2 < 250.0) c2 *= 0.68;
  // prato di chi è appena morto: si carbonizza e brucia via con un fronte incandescente
  float bAge = uTime - burn.x;
  if (bAge < 1.6 && b1 < 0.5 && texture2D(burnTex, (floor(g + 0.5) + 0.5) / ${N}.0).r > 0.5) {
    float n = vnoise(vXZ * 1.3) * 0.7 + vnoise(vXZ * 4.0) * 0.3;
    float front = bAge / 1.3;
    if (n > front) {
      vec3 dummy = vec3(0.0);
      c1 = colOf(burn.y, vXZ, dummy) * 0.35;
      float e = 1.0 - smoothstep(0.0, 0.1, n - front);
      c1 = mix(c1, vec3(1.0, 0.35, 0.05), e);
      g1 += vec3(2.2, 0.7, 0.1) * e;
    }
  }
  float mixK = clamp(0.5 + m / aa, 0.0, 1.0);
  diffuseColor.rgb *= mix(c2, c1, mixK);
  vec3 glow = mix(g2, g1, mixK);
  // onda di luce sul prato appena conquistato
  for (int i = 0; i < 6; i++) {
    vec4 cp = caps[i];
    float age = uTime - cp.z;
    if (age < 0.0 || age > 1.4 || abs(b1 - cp.w) > 0.5) continue;
    float d = length(vXZ - cp.xy);
    float ring = exp(-pow((d - age * 15.0) * 0.8, 2.0)) * (1.0 - age / 1.4);
    glow += (c1 * 1.2 + 0.25) * ring * mixK;
  }
  // di notte i prati speciali brillano di più
  totalEmissiveRadiance += glow * (1.0 + nightK * 0.3) + diffuseColor.rgb * nightK * 0.05;
}`,
    );
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(N * CELL, N * CELL), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function setPalette(w: World) {
  // conversione sRGB->lineare applicata due volte: colori più pieni e saturi sul prato
  for (const m of w.mowers) {
    palette[m.id].setHex(m.color).convertSRGBToLinear().lerp(new THREE.Color(0xffffff), 0.02);
    groundUniforms.kind.value[m.id] = kindFor(m).pattern;
  }
}

const burnData = new Uint8Array(N * N);
const burnTex = new THREE.DataTexture(burnData, N, N, THREE.RedFormat, THREE.UnsignedByteType);
burnTex.magFilter = THREE.NearestFilter;
burnTex.minFilter = THREE.NearestFilter;
burnTex.unpackAlignment = 1;
groundUniforms.burnTex.value = burnTex;
function startBurn(f: Field, id: number) {
  burnData.fill(0);
  for (let i = 0; i < f.clearedN; i++) burnData[f.cleared[i]] = 255;
  burnTex.needsUpdate = true;
  groundUniforms.burn.value.set(clock, id, 0, 0);
}

function bake(f: Field, _all = false) {
  f.takeDirty();
  idData.set(f.owner);
  idTex.needsUpdate = true;
}

// ---------- erba alta (si abbassa dove il prato ha un padrone) ----------
const TUFTS = 5200;
const tufts = new THREE.InstancedMesh(tuftGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff }), TUFTS);
const tuftPos = new Float32Array(TUFTS * 3); // x, z, scala base
const tuftScale = new Float32Array(TUFTS);
const tuftTarget = new Float32Array(TUFTS);
{
  const r = (s: number) => Math.abs(Math.sin(s * 12.9898 + 78.233) * 43758.5453) % 1;
  const col = new THREE.Color();
  for (let i = 0; i < TUFTS; i++) {
    const a = r(i) * Math.PI * 2;
    const d = Math.sqrt(r(i + 0.5)) * (R - 0.4);
    tuftPos[i * 3] = Math.cos(a) * d;
    tuftPos[i * 3 + 1] = Math.sin(a) * d;
    tuftPos[i * 3 + 2] = 0.7 + r(i + 0.25) * 0.7;
    tufts.setColorAt(i, col.setRGB(0.16 + r(i + 1.1) * 0.06, 0.36 + r(i + 1.7) * 0.1, 0.1));
  }
}
scene.add(tufts);
const dummy = new THREE.Object3D();
let tuftsMoving = new Set<number>();
function tuftMatrix(i: number) {
  const s = tuftScale[i] * tuftPos[i * 3 + 2];
  dummy.position.set(tuftPos[i * 3], 0, tuftPos[i * 3 + 1]);
  dummy.rotation.set(0, i * 2.39, 0);
  dummy.scale.set(s, s, s);
  dummy.updateMatrix();
  tufts.setMatrixAt(i, dummy.matrix);
}
// Ciuffi per secchio da 1 m, per trovare quelli sotto la lama. cutBy = chi li ha tagliati con la scia:
// restano bassi finché quella scia è viva, poi ricrescono (o diventano prato del padrone).
const cutBy = new Uint8Array(TUFTS);
const BUCK = Math.ceil(R * 2) + 2;
const buckets: number[][] = Array.from({ length: BUCK * BUCK }, () => []);
const bucketOf = (x: number, z: number) => Math.floor(z + R + 1) * BUCK + Math.floor(x + R + 1);
for (let i = 0; i < TUFTS; i++) buckets[bucketOf(tuftPos[i * 3], tuftPos[i * 3 + 1])].push(i);
function mowUnder(m: Mower) {
  const r2 = (TRAIL_W / 2 + 0.25) ** 2;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const b = buckets[bucketOf(m.x + dx, m.z + dz)];
      if (!b) continue;
      for (const i of b) {
        if (tuftTarget[i] === 0) continue;
        const ex = tuftPos[i * 3] - m.x;
        const ez = tuftPos[i * 3 + 1] - m.z;
        if (ex * ex + ez * ez > r2) continue;
        tuftTarget[i] = 0;
        cutBy[i] = m.id;
        tuftsMoving.add(i);
      }
    }
}
function retarget(f: Field, instant: boolean) {
  if (instant) cutBy.fill(0);
  for (let i = 0; i < TUFTS; i++) {
    let t = f.at(tuftPos[i * 3], tuftPos[i * 3 + 1]) === 0 ? 1 : 0;
    if (cutBy[i]) {
      const c = world.mowers[cutBy[i] - 1];
      if (t === 1 && c && c.alive && c.out) t = 0;
      else cutBy[i] = 0;
    }
    if (instant) {
      tuftScale[i] = tuftTarget[i] = t;
      tuftMatrix(i);
    } else if (t !== tuftTarget[i]) {
      tuftTarget[i] = t;
      tuftsMoving.add(i);
    }
  }
  tufts.instanceMatrix.needsUpdate = true;
}
function animateTufts(dt: number) {
  if (!tuftsMoving.size) return;
  for (const i of tuftsMoving) {
    const t = tuftTarget[i];
    tuftScale[i] += (t - tuftScale[i]) * Math.min(1, dt * (t ? 2.5 : 14));
    if (Math.abs(t - tuftScale[i]) < 0.02) {
      tuftScale[i] = t;
      tuftsMoving.delete(i);
    }
    tuftMatrix(i);
  }
  tufts.instanceMatrix.needsUpdate = true;
}

// ---------- particelle (sfalci, coriandoli, rottami) ----------
const PMAX = 700;
const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.04, 0.2), new THREE.MeshLambertMaterial({ color: 0xffffff }), PMAX);
parts.frustumCulled = false;
scene.add(parts);
const pp = new Float32Array(PMAX * 3);
const pv = new Float32Array(PMAX * 3);
const pl = new Float32Array(PMAX); // vita rimasta
const pr = new Float32Array(PMAX); // rotazione
let pNext = 0;
const tmpCol = new THREE.Color();
function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life = 0.8) {
  const i = pNext;
  pNext = (pNext + 1) % PMAX;
  pp[i * 3] = x;
  pp[i * 3 + 1] = y;
  pp[i * 3 + 2] = z;
  pv[i * 3] = vx;
  pv[i * 3 + 1] = vy;
  pv[i * 3 + 2] = vz;
  pl[i] = life;
  pr[i] = Math.random() * 6;
  parts.setColorAt(i, tmpCol.setHex(color));
  parts.instanceColor!.needsUpdate = true;
}
const decor = new Decor(scene, R, emit);
function stepParts(dt: number) {
  for (let i = 0; i < PMAX; i++) {
    if (pl[i] <= 0) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      parts.setMatrixAt(i, dummy.matrix);
      continue;
    }
    pl[i] -= dt;
    pv[i * 3 + 1] -= 14 * dt;
    pp[i * 3] += pv[i * 3] * dt;
    pp[i * 3 + 1] = Math.max(0.03, pp[i * 3 + 1] + pv[i * 3 + 1] * dt);
    pp[i * 3 + 2] += pv[i * 3 + 2] * dt;
    if (pp[i * 3 + 1] <= 0.03) (pv[i * 3] *= 0.8), (pv[i * 3 + 2] *= 0.8);
    pr[i] += dt * 9;
    const s = Math.min(1, pl[i] * 3);
    dummy.position.set(pp[i * 3], pp[i * 3 + 1], pp[i * 3 + 2]);
    dummy.rotation.set(pr[i], pr[i] * 0.7, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    parts.setMatrixAt(i, dummy.matrix);
  }
  parts.instanceMatrix.needsUpdate = true;
}
emit(0, -10, 0, 0, 0, 0, 0xffffff, 0); // crea instanceColor

// seconda riserva: particelle che brillano (niente luce, colore oltre 1 = bagliore)
const GMAX = 900;
const glowParts = new THREE.InstancedMesh(
  new THREE.OctahedronGeometry(0.09, 0),
  new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  GMAX,
);
glowParts.frustumCulled = false;
scene.add(glowParts);
const gp = new Float32Array(GMAX * 3);
const gv = new Float32Array(GMAX * 3);
const gl0 = new Float32Array(GMAX);
const gl = new Float32Array(GMAX);
const gs = new Float32Array(GMAX);
const gGrav = new Float32Array(GMAX);
let gNext = 0;
function spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life = 0.7, size = 1, grav = 10, power = 2.2) {
  const i = gNext;
  gNext = (gNext + 1) % GMAX;
  gp.set([x, y, z], i * 3);
  gv.set([vx, vy, vz], i * 3);
  gl[i] = gl0[i] = life;
  gs[i] = size;
  gGrav[i] = grav;
  glowParts.setColorAt(i, tmpCol.setHex(color).convertSRGBToLinear().multiplyScalar(power));
  glowParts.instanceColor!.needsUpdate = true;
}
spark(0, -10, 0, 0, 0, 0, 0xffffff, 0);
function stepSparks(dt: number) {
  for (let i = 0; i < GMAX; i++) {
    if (gl[i] <= 0) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      glowParts.setMatrixAt(i, dummy.matrix);
      continue;
    }
    gl[i] -= dt;
    gv[i * 3 + 1] -= gGrav[i] * dt;
    gv[i * 3] *= 1 - dt * 1.2;
    gv[i * 3 + 2] *= 1 - dt * 1.2;
    gp[i * 3] += gv[i * 3] * dt;
    gp[i * 3 + 1] = Math.max(0.05, gp[i * 3 + 1] + gv[i * 3 + 1] * dt);
    gp[i * 3 + 2] += gv[i * 3 + 2] * dt;
    const k = gl[i] / gl0[i];
    const sc = gs[i] * (k < 0.3 ? k / 0.3 : 1);
    dummy.position.set(gp[i * 3], gp[i * 3 + 1], gp[i * 3 + 2]);
    dummy.rotation.set(k * 9, k * 7, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    glowParts.setMatrixAt(i, dummy.matrix);
  }
  glowParts.instanceMatrix.needsUpdate = true;
}
function confetti(x: number, z: number, n: number, cols: number[], speed = 6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.4 + Math.random() * 0.8);
    spark(x, 0.6, z, Math.cos(a) * sp, 5 + Math.random() * 8, Math.sin(a) * sp, cols[i % cols.length], 1 + Math.random() * 0.6, 0.8 + Math.random() * 0.8, 9);
  }
}

// ---------- lucine sulla siepe: inseguimento a tempo di musica ----------
const LIGHTS = 260;
const lucine = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), LIGHTS);
{
  for (let i = 0; i < LIGHTS; i++) {
    const a = (i / LIGHTS) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * (R + 0.15), 1.25 + Math.sin(i * 1.7) * 0.25, Math.sin(a) * (R + 0.15));
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lucine.setMatrixAt(i, dummy.matrix);
    lucine.setColorAt(i, tmpCol.setHex(0xffffff));
  }
}
scene.add(lucine);
const LUCI = [0xff3fa4, 0x3ff2ff, 0xffe14a, 0x8a5bff];
let lastBeatN = -1;
function stepLucine() {
  const b = beat();
  const bn = Math.floor(b * 2);
  if (bn === lastBeatN) return;
  lastBeatN = bn;
  const pow = night ? 3.2 : 1.4;
  for (let i = 0; i < LIGHTS; i++) {
    const on = (i + bn) % 4 === 0 || (i + bn) % 4 === 2;
    lucine.setColorAt(i, tmpCol.setHex(LUCI[(i + Math.floor(bn / 4)) % 4]).convertSRGBToLinear().multiplyScalar(on ? pow : pow * 0.18));
  }
  lucine.instanceColor!.needsUpdate = true;
}

// ---------- neon sotto i tosaerba + corona del primo ----------
const glowTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
function makeUnderglow(color: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: new THREE.Color(color).convertSRGBToLinear().multiplyScalar(1.6),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 3;
  return m;
}
const crown = (() => {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.3, roughness: 0.25, emissive: 0xff9a00, emissiveIntensity: 0.8 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 16, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  g.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), gold);
    sp.position.set(Math.cos(a) * 0.3, 0.19, Math.sin(a) * 0.3);
    g.add(sp);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(LUCI[i % 4]).multiplyScalar(2), toneMapped: false }));
    gem.position.set(Math.cos(a) * 0.31, 0.02, Math.sin(a) * 0.31);
    g.add(gem);
  }
  g.visible = false;
  scene.add(g);
  return g;
})();

// ---------- tosaerba ----------
const MAXP = 2400;
type View = {
  m: Mower;
  model: MowerModel;
  trail: THREE.Mesh;
  tpos: Float32Array;
  tcol: Float32Array;
  tc: THREE.Color;
  label: THREE.Sprite;
  glow: THREE.Mesh;
  pop: number;
  wasAlive: boolean;
  roll: number;
  boing: number; // rimbalzo dopo una presa
};
let views: View[] = [];
const trailIndex = (() => {
  const idx = new Uint32Array((MAXP - 1) * 6);
  for (let i = 0; i < MAXP - 1; i++) {
    const a = i * 2;
    idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
  }
  return new THREE.BufferAttribute(idx, 1);
})();

function makeLabel(text: string, color: number, me: boolean): THREE.Sprite {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const font = `900 ${me ? 46 : 40}px Nunito, system-ui, sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 30;
  c.width = w;
  c.height = 64;
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#1f2a1c";
  ctx.strokeText(text, w / 2, 34);
  ctx.fillStyle = me ? "#ffffff" : "#" + new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35).getHexString();
  ctx.fillText(text, w / 2, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  const h = me ? 0.85 : 0.7;
  s.scale.set((w / 64) * h, h, 1);
  s.renderOrder = 5;
  return s;
}

function buildViews(w: World) {
  for (const v of views) {
    scene.remove(v.model.root, v.trail, v.label, v.glow);
    v.trail.geometry.dispose();
    (v.label.material as THREE.SpriteMaterial).map?.dispose();
  }
  views = w.mowers.map((m) => {
    const model = makeMower(kindFor(m).key);
    scene.add(model.root);
    const tpos = new Float32Array(MAXP * 2 * 3);
    const tcol = new Float32Array(MAXP * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(tpos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(tcol, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(trailIndex);
    g.setDrawRange(0, 0);
    const tc = new THREE.Color(kindFor(m).trail).convertSRGBToLinear().lerp(new THREE.Color(0xffffff), 0.15);
    const trail = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    trail.frustumCulled = false;
    trail.renderOrder = 2;
    scene.add(trail);
    const label = makeLabel(m.player ? nickLabel() : m.name, m.color, m.player);
    scene.add(label);
    const glow = makeUnderglow(kindFor(m).color === 0x3a2a2e ? 0xff6a1a : kindFor(m).color);
    scene.add(glow);
    return { m, model, trail, tpos, tcol, tc, label, glow, pop: 0, wasAlive: false, roll: 0, boing: 0 };
  });
}

function nickLabel() {
  return scores.player().nick || "TU";
}

const trailCol = new THREE.Color();
function trailColor(v: View, i: number, t: number): THREE.Color {
  const fx = kindFor(v.m).trailFx;
  if (fx === "rainbow") return trailCol.setHSL((i * 0.025 - t * 0.4) % 1 + 1, 0.95, 0.62).convertSRGBToLinear();
  if (fx === "ember") return trailCol.setRGB(1, 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(i * 1.3 + t * 14)), 0.02);
  if (fx === "disco") return trailCol.setHSL((Math.floor(i / 3) * 0.17 + Math.floor(t * 118 / 60) * 0.31) % 1, 1, 0.6).convertSRGBToLinear();
  if (fx === "ice") return trailCol.copy(v.tc).multiplyScalar(0.85 + 0.3 * Math.max(0, Math.sin(i * 2.7 + t * 9)));
  return trailCol.copy(v.tc);
}

function updateTrail(v: View, time: number) {
  const t = v.m.trail;
  const g = v.trail.geometry;
  if (!v.m.alive || !v.m.out || t.length < 2) {
    g.setDrawRange(0, 0);
    return;
  }
  const n = Math.min(MAXP - 1, t.length / 2);
  const pts = (i: number): [number, number] => (i < n ? [t[i * 2], t[i * 2 + 1]] : [v.m.x, v.m.z]);
  const hw = TRAIL_W / 2;
  const P = v.tpos;
  for (let i = 0; i <= n; i++) {
    const [x, z] = pts(i);
    const [ax, az] = pts(Math.max(0, i - 1));
    const [bx, bz] = pts(Math.min(n, i + 1));
    let dx = bx - ax;
    let dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const o = i * 6;
    P[o] = x - dz * hw;
    P[o + 1] = 0.04;
    P[o + 2] = z + dx * hw;
    P[o + 3] = x + dz * hw;
    P[o + 4] = 0.04;
    P[o + 5] = z - dx * hw;
    const c = trailColor(v, i, time);
    for (const q of [o, o + 3]) (v.tcol[q] = c.r), (v.tcol[q + 1] = c.g), (v.tcol[q + 2] = c.b);
  }
  (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  g.setDrawRange(0, n * 6);
}

const angDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

const nearCam = (x: number, z: number) => Math.abs(x - camTarget.x) < 26 && Math.abs(z - camTarget.z) < 22;
function updateViews(dt: number, t: number) {
  for (const v of views) {
    const m = v.m;
    const root = v.model.root;
    if (m.alive && !v.wasAlive) {
      v.pop = 0;
      if (nearCam(m.x, m.z)) for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        decor.puff(m.x + Math.cos(a) * 0.9, 0.3, m.z + Math.sin(a) * 0.9, 0.55, 0xffffff, 1.4, 0.7);
      }
    }
    v.wasAlive = m.alive;
    root.visible = m.alive;
    v.glow.visible = m.alive;
    v.label.visible = m.alive && (state !== "title" || !m.player) && !coverMode;
    if (!m.alive) {
      updateTrail(v, t);
      continue;
    }
    v.pop = Math.min(1, v.pop + dt * 3);
    const p = v.pop;
    const s = p < 1 ? 1 + Math.sin(p * Math.PI) * 0.35 - (1 - p) * 0.9 : 1;
    let sy = 1;
    let sxz = 1;
    if (v.boing > 0) {
      v.boing = Math.max(0, v.boing - dt * 2.2);
      const w = Math.sin((1 - v.boing) * Math.PI * 4) * v.boing;
      sy = 1 + w * 0.3;
      sxz = 1 - w * 0.15;
    }
    root.scale.set(Math.max(0.05, s) * sxz, Math.max(0.05, s) * sy, Math.max(0.05, s) * sxz);
    root.position.set(m.x, 0, m.z);
    const pulse = 1 - (beat() % 1);
    v.glow.position.set(m.x, 0.05, m.z);
    v.glow.scale.setScalar((2.3 + pulse * 0.5) * (m.player ? 1.15 : 1) * Math.max(0.05, s));
    root.rotation.y = -m.a;
    const turn = angDiff(m.a, m.want);
    v.roll += (Math.max(-0.5, Math.min(0.5, turn)) * 0.25 - v.roll) * Math.min(1, dt * 8);
    v.model.body.rotation.x = v.roll;
    for (const w of v.model.wheels) w.rotation.z -= (SPEED / 0.22) * dt;
    v.model.anim(t + m.id, dt, m.out);
    v.label.position.set(m.x, 2.1, m.z);
    updateTrail(v, t);
    if (m.out) mowUnder(m);
    // effettini: polvere dalle ruote sul proprio prato, icone dei tosaerba
    if (nearCam(m.x, m.z) && dt > 0) {
      const own = world.field.at(m.x, m.z) === m.id;
      if (own && Math.random() < dt * 7) {
        const back = m.a + Math.PI + (Math.random() - 0.5) * 0.8;
        decor.puff(m.x + Math.cos(back) * 0.7, 0.15, m.z + Math.sin(back) * 0.7, 0.32 + Math.random() * 0.15, night ? 0x9aa0c0 : 0xf3ead8, 0.7, 0.5);
      }
      const k = kindFor(m).key;
      const rate = k === "disco" ? 2.2 : k === "unicorno" ? 1.4 : k === "lumaca" && own ? 0.9 : k === "mucca" ? 0.25 : 0;
      if (rate && Math.random() < dt * rate) {
        const ic = k === "disco" ? "note" : k === "unicorno" ? "heart" : k === "lumaca" ? "zzz" : "moo";
        decor.icon(ic, m.x + (Math.random() - 0.5) * 0.6, 1.6, m.z, ic === "moo" ? 1.5 : 0.95, 1.5, (Math.random() - 0.5) * 1.5, 1.6, 0);
      }
    }
    // sfalci quando taglia erba non sua (solo vicino alla camera)
    const bits = kindFor(m).bits;
    if (world.field.at(m.x, m.z) !== m.id && Math.abs(m.x - camTarget.x) < 30 && Math.abs(m.z - camTarget.z) < 30 && Math.random() < 0.7) {
      const back = m.a + Math.PI + (Math.random() - 0.5) * 1.6;
      emit(
        m.x + Math.cos(back) * 0.6,
        0.3,
        m.z + Math.sin(back) * 0.6,
        Math.cos(back) * 2.5 + (Math.random() - 0.5),
        2.5 + Math.random() * 2.5,
        Math.sin(back) * 2.5 + (Math.random() - 0.5),
        Math.random() < 0.6 ? 0x6fb447 : bits[Math.floor(Math.random() * bits.length)],
        0.6,
      );
      if (m.out && Math.random() < 0.55) {
        // scarico: fiammate dietro (azzurre da nitro per il giocatore)
        const back = m.a + Math.PI + (Math.random() - 0.5) * 0.35;
        const nitro = m.player;
        spark(
          m.x + Math.cos(back) * 0.75,
          0.45,
          m.z + Math.sin(back) * 0.75,
          Math.cos(back) * 3 + (Math.random() - 0.5),
          0.6 + Math.random(),
          Math.sin(back) * 3 + (Math.random() - 0.5),
          nitro ? (Math.random() < 0.5 ? 0x5fd8ff : 0xb0f0ff) : Math.random() < 0.5 ? 0xff7a1a : 0xffd23a,
          0.22 + Math.random() * 0.12,
          0.9,
          -2,
        );
      }
      if (kindFor(m).key === "drago" && Math.random() < 0.8) {
        // fiammata dal muso
        const sp = 3 + Math.random() * 3;
        const a = m.a + (Math.random() - 0.5) * 0.5;
        emit(m.x + Math.cos(m.a) * 1.1, 0.95, m.z + Math.sin(m.a) * 1.1, Math.cos(a) * sp, 1 + Math.random() * 2, Math.sin(a) * sp, Math.random() < 0.5 ? 0xff7a1a : 0xffd23a, 0.35);
      }
    }
  }
}

// ---------- stato ----------
type State = "title" | "lobby" | "play" | "over" | "pause" | "win";
let state: State = "title";
let world: World;
let me: Mower | null = null;
// solo = contro i bot nel browser; online = partita giocata dal server (server/lobby.ts), qui solo disegnata
let mode: "solo" | "online" = "solo";
let net: Net | null = null;
let startT = 0;
let lastVersion = -1;
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(0, 40, 30);
let camH = 30;
let follow: Mower | null = null;
let overAt = 0;

let skin = 0;
try {
  skin = Math.max(0, Math.min(KINDS.length - 1, Number(localStorage.getItem("pm-skin") || 0)));
} catch {
  /* niente */
}
if (qs.has("kind")) skin = Math.max(0, Math.min(KINDS.length - 1, Number(qs.get("kind"))));
if (KINDS[skin].secret && !nanoUnlocked()) skin = 0;
let best = 0;
try {
  best = Number(localStorage.getItem("pm-best") || 0);
} catch {
  /* niente */
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newWorld(withPlayer: boolean) {
  const seed = Number(qs.get("seed")) || Math.floor(Math.random() * 1e9);
  world = new World(seed);
  decor.reset((seed % 997) + 1);
  me = null;
  const names = shuffle(BOT_NAMES.slice());
  const others = COVER ? [7, 6, 10, 5, 3, 2, 8, 4, 0, 1, 11] : shuffle(KINDS.map((_, i) => i).filter((i) => !KINDS[i].secret && (!withPlayer || i !== skin)));
  kindOf.length = 0;
  if (withPlayer) {
    me = world.add(nickLabel(), KINDS[skin].color, true, qs.has("bot"));
    kindOf[me.id] = skin;
  }
  const n = withPlayer ? 10 : 11;
  for (let i = 0; i < n; i++) {
    const k = others[i % others.length];
    const m = world.add(names[i], KINDS[k].color, false, true);
    kindOf[m.id] = k;
  }
  world.events.length = 0;
  setPalette(world);
  buildViews(world);
  bake(world.field, true);
  retarget(world.field, true);
  lastVersion = world.field.version;
  follow = me ?? world.mowers[0];
  if (qs.has("god") && me) {
    // solo per screenshot: il giocatore non muore
    const kill = world.kill.bind(world);
    world.kill = (m, by, c) => (m === me ? undefined : kill(m, by, c));
  }
  const t = Number(qs.get("t") || 0);
  for (let i = 0; i < t * 60; i++) {
    world.step(1 / 60);
    world.events.length = 0;
  }
  if (t) {
    bake(world.field, true);
    retarget(world.field, true);
    lastVersion = world.field.version;
  }
  camTarget.set(follow.x, 0, follow.z);
  placeCamera(100);
  placeEgg();
}

function play() {
  leaveNet();
  mode = "solo";
  initAudio();
  hideScreens();
  newWorld(true);
  begin();
}

function begin() {
  state = "play";
  startT = world.t;
  engineOn();
  musicFull(true);
  streak = 0;
  lastRank = 99;
  dropsDone = 0;
  $("feed").innerHTML = "";
  $("live").hidden = false;
  $("share").parentElement!.hidden = false;
  showToast("VIA!");
}

function hideScreens() {
  for (const id of ["title", "over", "pause", "lobby"]) $(id).hidden = true;
}

// ---------- online ----------
function leaveNet() {
  if (net) net.close();
  net = null;
}

function playOnline() {
  leaveNet();
  mode = "online";
  initAudio();
  sfx.select();
  hideScreens();
  $("lobby").hidden = false;
  $("lobby-status").textContent = "Mi collego…";
  $("lobby-count").textContent = "";
  $("lobby-list").innerHTML = "";
  state = "lobby";
  const p = scores.player();
  const n = new Net(p.id, p.nick || "", skin);
  net = n;
  n.onLobby = (l) => n === net && showLobby(l);
  n.onStart = (you, seed, roster, ev) => n === net && startOnline(n, you, seed, roster, ev);
  n.onEnd = (winner, why) => n === net && endOnline(winner, why);
  n.onError = (msg) => {
    if (n !== net) return;
    leaveNet();
    if (state === "lobby") toTitle();
    showToast(msg);
  };
  n.onClose = () => {
    if (n !== net) return;
    net = null;
    if (state === "lobby") {
      toTitle();
      showToast("Server non raggiungibile");
    } else if (state === "play" && me) {
      overOnline("CONNESSIONE PERSA", "Il server non risponde più");
    }
  };
}

function showLobby(l: LobbyInfo) {
  if (state !== "lobby") return;
  const n = l.players.length;
  const missing = Math.max(0, l.min - n);
  $("lobby-status").textContent =
    l.left !== null ? `Si parte tra ${l.left}…` : missing === 1 ? "Manca 1 giocatore" : `Mancano ${missing} giocatori`;
  $("lobby-status").classList.toggle("go", l.left !== null);
  $("lobby-count").textContent = `${n}/${l.max} · minimo ${l.min} veri, il resto bot`;
  const list = $("lobby-list");
  list.innerHTML = "";
  for (const pl of l.players) {
    const li = document.createElement("li");
    const c = document.createElement("i");
    c.className = "swatch";
    c.style.setProperty("--c", `#${new THREE.Color(KINDS[pl.kind]?.color ?? 0xffffff).getHexString()}`);
    li.append(c, document.createTextNode(pl.nick || "anonimo"));
    list.append(li);
  }
  for (let i = n; i < l.max; i++) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = i < l.min ? "in attesa…" : "bot";
    list.append(li);
  }
  if (l.left !== null && l.left <= 3) sfx.select();
}

function startOnline(n: Net, you: number, seed: number, roster: RosterEntry[], ev: Ev[]) {
  hideScreens();
  world = new World(1);
  world.respawnBots = false;
  decor.reset((seed % 997) + 1);
  me = null;
  kindOf.length = 0;
  for (const r of roster) {
    const m = world.add(r.name, KINDS[r.kind].color, r.id === you, false, false);
    kindOf[m.id] = r.kind;
    if (r.id === you) me = m;
  }
  n.attach(world);
  for (const e of ev) world.replay(e);
  world.events.length = 0;
  setPalette(world);
  buildViews(world);
  bake(world.field, true);
  retarget(world.field, true);
  lastVersion = world.field.version;
  follow = me ?? world.mowers[0];
  camTarget.set(follow.x, 0, follow.z);
  placeCamera(100);
  placeEgg();
  begin();
}

function endOnline(winner: number | null, why: EndWhy) {
  // prima tutto quello che il server ha già deciso (la morte che ha chiuso la partita, la presa che l'ha vinta)
  net?.flush();
  for (const e of world.events) handle(e);
  world.events.length = 0;
  if (state !== "play" || !me) return;
  if (winner === me.id) return win();
  const w = winner ? world.mowers[winner - 1] : null;
  if (why === "win" && w) overOnline("FINE PARTITA", `${w.name} si è preso il giardino`);
  else overOnline("TEMPO SCADUTO", w ? `Vince ${w.name}` : "Partita finita");
}

function overOnline(reason: string, why: string) {
  if (!me) return;
  state = "over";
  overAt = performance.now();
  engineOff();
  sfx.over();
  $("reason").textContent = reason;
  $("why").textContent = why;
  finish(me.peak, Math.round(world.t - startT));
}

// RIPROVA: un'altra partita nella stessa modalità
function retry() {
  if (mode === "online") playOnline();
  else play();
}

function toTitle() {
  leaveNet();
  mode = "solo";
  engineOff();
  musicFull(false);
  hideScreens();
  $("title").hidden = false;
  $("live").hidden = true;
  $("share").parentElement!.hidden = true;
  state = "title";
  newWorld(false);
  refreshSkin();
  loadBoard($("board-title-list"));
}

// ---------- regia tamarra ----------
let shake = 0; // ampiezza tremolio (m)
let slowUntil = 0; // tempo reale fino a cui va al rallentatore
let fovKick = 0;
let streak = 0;
let streakT = -99;
let lastRank = 99;
let dropsDone = 0;
const DROPS = [0.1, 0.25, 0.5];
const TIERS: [number, string, number][] = [
  [0.05, "LEGGENDARIO", 3],
  [0.025, "TAMARRO", 2],
  [0.01, "MEGA", 1],
  [0.003, "NICE", 0],
];
function hype(text: string, kind: "tier" | "kill" | "small" = "tier", level = 0) {
  for (const old of $("hypes").querySelectorAll(`.hype-${kind}`)) old.remove(); // la nuova sostituisce la vecchia
  const el = document.createElement("div");
  el.className = `hype hype-${kind} lv${level}${text.length > 11 ? " long" : ""}`;
  el.textContent = text;
  $("hypes").append(el);
  window.setTimeout(() => el.remove(), kind === "small" ? 1200 : 1500);
}
function feed(html: string) {
  const f = $("feed");
  const el = document.createElement("li");
  el.innerHTML = html;
  f.prepend(el);
  while (f.children.length > 4) f.lastElementChild!.remove();
  window.setTimeout(() => el.classList.add("out"), 4500);
  window.setTimeout(() => el.remove(), 5000);
}
const dot = (m: Mower) => `<i style="background:#${new THREE.Color(m.color).getHexString()}"></i>`;
const who = (m: Mower) => (m === me ? "<b>TU</b>" : m.name);
const FEED_CAUSE: Record<Cause, string> = { cut: "✂", crash: "💥", eaten: "🍽", self: "🌀", wall: "🌳", quit: "🚪" };

// ---------- eventi del mondo ----------
const REASONS: Record<Cause, (k: string) => string> = {
  self: () => "Ti sei tagliato la scia da solo",
  cut: (k) => `${k} ti ha tagliato la scia`,
  wall: () => "Dritto nella siepe",
  crash: (k) => `Frontale con ${k}`,
  eaten: (k) => `${k} ti ha mangiato tutto il prato`,
  quit: () => "Sei uscito dalla partita",
};

function handle(e: Ev) {
  const m = world.mowers[e.id - 1];
  const near = (x: number, z: number) => Math.hypot(x - camTarget.x, z - camTarget.z) < 26;
  if (e.type === "capture") {
    const share = e.gained / world.field.total;
    if (near(e.x, e.z) && e.gained > 0) {
      caps[capNext].set(e.x, e.z, clock, e.id);
      capNext = (capNext + 1) % caps.length;
    }
    if (near(e.x, e.z) && share > 0.002) confetti(e.x, e.z, Math.min(90, 10 + share * 2500), [m.color, ...kindFor(m).bits, ...LUCI], 4 + share * 160);
    if (near(e.x, e.z) && e.gained > 0) {
      views[e.id - 1].boing = 1;
      const n = Math.min(7, 1 + Math.floor(share * 400));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        decor.icon(i % 2 ? "heart" : "star", m.x, 1.8, m.z, 0.9 + Math.min(0.6, share * 20), 1.1 + Math.random() * 0.4, Math.cos(a) * 2.5, 2 + Math.random() * 1.5, Math.sin(a) * 2.5);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        decor.puff(m.x + Math.cos(a) * 0.8, 0.2, m.z + Math.sin(a) * 0.8, 0.35, 0xffffff, 0.8, 0.5);
      }
    }
    if (near(e.x, e.z)) {
      const bits = kindFor(m).bits;
      for (let i = 0; i < Math.min(40, 8 + share * 600); i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2 + Math.random() * 4;
        emit(e.x, 0.5, e.z, Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp, Math.random() < 0.5 ? m.color : bits[i % bits.length], 1);
      }
    }
    if (m === me && state === "play") {
      sfx.capture(share);
      floatGain(e.x, e.z, share);
      const tier = TIERS.find(([min]) => share >= min);
      if (tier) {
        hype(tier[1] + "!", "tier", tier[2]);
        shake = Math.max(shake, 0.12 + tier[2] * 0.14);
        fovKick = Math.max(fovKick, 2 + tier[2] * 2.5);
        sfx.boom(tier[2]);
        if (tier[2] >= 2) sfx.horn();
        if (tier[2] >= 3) slowUntil = performance.now() + 450;
      }
      const sh = world.field.share(me.id);
      while (dropsDone < DROPS.length && sh >= DROPS[dropsDone]) {
        hype(`${Math.round(DROPS[dropsDone] * 100)}% DEL GIARDINO!`, "small");
        drop();
        dropsDone++;
      }
    }
  } else if (e.type === "death") {
    const k = world.mowers[e.by - 1];
    if (state === "play")
      feed(
        e.cause === "wall" || e.cause === "self" || e.cause === "quit" || !k || k === m
          ? `${dot(m)}${who(m)} <s>${FEED_CAUSE[e.cause]}</s>`
          : `${dot(k)}${who(k)} <s>${FEED_CAUSE[e.cause]}</s> ${dot(m)}${who(m)}`,
      );
    if (near(e.x, e.z) || m === me) {
      startBurn(world.field, m.id);
      confetti(e.x, e.z, 50, [m.color, 0xff7a1a, 0xffd23a, 0xffffff], 7);
      for (let i = 0; i < 24; i++) spark(e.x, 0.8, e.z, (Math.random() - 0.5) * 3, 6 + Math.random() * 6, (Math.random() - 0.5) * 3, 0xffd23a, 0.5, 1.4, 4, 3);
      shake = Math.max(shake, m === me ? 0.6 : 0.2);
    }
    if (near(e.x, e.z)) {
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 5;
        emit(e.x, 0.6, e.z, Math.cos(a) * sp, 3 + Math.random() * 6, Math.sin(a) * sp, i % 3 ? m.color : 0x2b2b33, 1.3);
      }
      if (m !== me && state === "play") sfx.poof();
      decor.icon("ghost", e.x, 1.2, e.z, 2, 2.2, 0, 1.5, 0);
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        decor.puff(e.x + Math.cos(a) * 0.6, 0.4, e.z + Math.sin(a) * 0.6, 0.6 + Math.random() * 0.4, i % 2 ? 0x8a8aa0 : 0xd8d8e8, 2, 0.9);
      }
    }
    if (me && e.by === me.id && m !== me && state === "play") {
      sfx.snip();
      sfx.horn();
      streak = world.t - streakT < 8 ? streak + 1 : 1;
      streakT = world.t;
      hype(`TAGLIATO ${m.name.toUpperCase()}!`, "kill");
      if (streak >= 2) window.setTimeout(() => hype(streak >= 4 ? "STRAGE DEL PRATO!" : streak === 3 ? "TRIPLO TAGLIO!" : "DOPPIO TAGLIO!", "tier", Math.min(3, streak)), 450);
      slowUntil = performance.now() + 550;
      fovKick = Math.max(fovKick, 7);
      shake = Math.max(shake, 0.45);
    }
    if (m === me && state === "play") gameOver(e.cause, world.mowers[e.by - 1]?.name ?? "");
  } else if (e.type === "leave" && m === me && state === "play") {
    sfx.leave();
  }
}

function pct(x: number, d = 1) {
  return (x * 100).toFixed(d).replace(".", ",") + "%";
}

let toastTimer = 0;
// "+X%" che sale dal punto in cui hai chiuso il giro
const gainV = new THREE.Vector3();
function floatGain(x: number, z: number, share: number) {
  const r = canvas.getBoundingClientRect();
  gainV.set(x, 3.2, z).project(camera);
  const el = document.createElement("div");
  el.className = "gain outline";
  const big = share >= 0.01;
  el.textContent = `+${pct(share, share < 0.001 ? 2 : 1)}`;
  if (big) el.classList.add("big");
  el.style.left = `${r.left + ((gainV.x + 1) / 2) * r.width}px`;
  el.style.top = `${r.top + ((1 - gainV.y) / 2) * r.height}px`;
  document.body.append(el);
  window.setTimeout(() => el.remove(), 1300);
}

function showToast(text: string) {
  const t = $("toast");
  t.textContent = text;
  t.classList.remove("go");
  void t.offsetWidth;
  t.classList.add("go");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("go"), 1000);
}

async function gameOver(cause: Cause, killer: string) {
  if (!me) return;
  state = "over";
  overAt = performance.now();
  engineOff();
  sfx.crash();
  sfx.over();
  const peak = me.peak;
  const secs = Math.round(world.t - startT);
  $("reason").textContent = "TOSATO!";
  $("why").textContent = REASONS[cause](killer);
  finish(peak, secs);
}

function win() {
  if (!me) return;
  state = "win";
  overAt = performance.now();
  engineOff();
  sfx.win();
  $("reason").textContent = "IL GIARDINO È TUO!";
  $("why").textContent = `Hai tosato il ${pct(world.field.share(me.id), 0)} del prato`;
  finish(me.peak, Math.round(world.t - startT));
}

async function finish(peak: number, secs: number) {
  const m = me!;
  $("final").textContent = pct(peak);
  $("final-sub").textContent = `Tagliati ${m.kills} · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const isRecord = peak > best + 1e-6;
  if (isRecord) {
    best = peak;
    try {
      localStorage.setItem("pm-best", String(best));
    } catch {
      /* niente */
    }
    window.setTimeout(() => sfx.record(), 700);
  }
  const fb = $("final-best");
  fb.textContent = isRecord ? "NUOVO RECORD!" : `Record ${pct(best)}`;
  fb.classList.toggle("record", isRecord);
  $("rank").innerHTML = "&nbsp;";
  window.setTimeout(() => {
    if (state === "over" || state === "win") $("over").hidden = false;
  }, 900);
  const score = Math.round(peak * 10000);
  if (!qs.has("bot") && score > 0) {
    const rank = await scores.submit(score, m.kills, secs);
    if (rank) $("rank").textContent = `Sei ${rank}° in classifica`;
  }
  loadBoard($("board-over"));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
async function loadBoard(el: HTMLElement) {
  const b = await scores.board(5);
  if (!b) {
    el.innerHTML = `<li class="empty">classifica non raggiungibile</li>`;
    return;
  }
  if (!b.rows.length) {
    el.innerHTML = `<li class="empty">ancora nessuno: il prato è tuo</li>`;
    return;
  }
  el.innerHTML = b.rows
    .map((r) => `<li class="${r.me ? "me" : ""}"><span>${r.rank}</span><em>${r.me ? "TU" : esc(scores.displayName(r))}</em><b>${pct(r.score / 10000)}</b></li>`)
    .join("");
  if (b.me && b.me.rank && !b.rows.some((r) => r.me))
    el.innerHTML += `<li class="me"><span>${b.me.rank}</span><em>TU</em><b>${pct(b.me.score / 10000)}</b></li>`;
}

// ---------- HUD ----------
let hudT = 0;
let crownOn: Mower | null = null;
let coverMode = false;
let lastSorpasso = 0;
let lastShare = 0;
function updateHud(dt: number) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.2;
  if (me) {
    const txt = pct(world.field.share(me.id));
    const el = $("share");
    if (txt !== el.textContent) {
      const up = world.field.share(me.id) > lastShare + 1e-4;
      el.textContent = txt;
      if (up && state === "play") {
        el.classList.remove("bump");
        void el.offsetWidth;
        el.classList.add("bump");
      }
    }
    lastShare = world.field.share(me.id);
    $("sub").textContent = me.kills ? `Tagliati ${me.kills}` : " ";
  }
  if (state === "title") {
    crown.visible = false;
    crownOn = null;
    return;
  }
  const rows = world.mowers
    .map((m) => ({ m, s: m.alive ? world.field.share(m.id) : 0 }))
    .sort((a, b) => b.s - a.s);
  const top = rows.slice(0, 5);
  const mine = rows.findIndex((r) => r.m === me);
  if (state === "play" && me && me.alive && mine >= 0) {
    if (mine < lastRank && lastRank < 99 && rows[mine].s > 0.004 && performance.now() - lastSorpasso > 1500) {
      lastSorpasso = performance.now();
      hype(mine === 0 ? "SEI PRIMO!" : `SORPASSO! ${mine + 1}°`, "small");
      sfx.whoosh();
    }
    lastRank = mine;
  }
  // corona al primo
  const lead = rows[0];
  crown.visible = !!lead && lead.m.alive && lead.s > 0.01;
  crownOn = crown.visible ? lead.m : null;
  const html = top.map((r, i) => li(r.m, r.s, i + 1));
  if (mine >= 5) html.push(li(rows[mine].m, rows[mine].s, mine + 1));
  $("live").innerHTML = html.join("");
}
function li(m: Mower, s: number, rank: number) {
  const c = "#" + new THREE.Color(m.color).getHexString();
  const name = m === me ? "TU" : m.name;
  return `<li class="${m === me ? "me" : ""}"><i style="background:${c}"></i><em>${rank}. ${name}</em><b>${pct(s)}</b></li>`;
}

// ---------- camera ----------
// dt = 1 per agganciare subito. In partita la camera segue il giocatore senza ritardo (niente scatti
// relativi tra lui e lo sfondo); nel menu scivola morbida da un bot all'altro.
function placeCamera(dt: number) {
  if (coverMode) {
    camera.position.set(0, 6.2, 9.5);
    camera.lookAt(0, 0.6, -1.2);
    camera.fov = 40;
    camera.updateProjectionMatrix();
    sun.position.set(10, 25, 12);
    sun.target.position.set(0, 0, 0);
    camTarget.set(0, 0, 0);
    if (Math.random() < 0.9) {
      const a = Math.random() * Math.PI * 2;
      spark(Math.cos(a) * 6, 4 + Math.random() * 3, Math.sin(a) * 4 - 1, 0, -1, 0, LUCI[Math.floor(Math.random() * 4)], 2.5, 1.2, 0.4);
    }
    return;
  }
  const portrait = camera.aspect < 1;
  let h = state === "title" ? 34 : 17 + Math.sqrt(me ? world.field.share(me.id) : 0) * 16;
  // fuori casa la camera si allarga un po' (senso di velocità e di rischio)
  if (me && me.alive && me.out && state === "play") h += Math.min(5, (me.trail.length / 2) * 0.045);
  if (portrait) h *= Math.min(1.7, Math.pow(1 / camera.aspect, 0.55));
  h *= CAM_ZOOM;
  camH += (h - camH) * (1 - Math.exp(-dt * 2));
  const f = follow;
  if (f && f.alive) {
    const k = f === me ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 3);
    camTarget.x += (f.x - camTarget.x) * k;
    camTarget.z += (f.z - camTarget.z) * k;
  }
  camPos.set(camTarget.x, camH, camTarget.z + camH * 0.62);
  camera.position.copy(camPos);
  camera.lookAt(camTarget.x, 0, camTarget.z + 1.2);
  if (shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake * 0.6;
    camera.position.z += (Math.random() - 0.5) * shake;
    shake *= Math.exp(-dt * 7);
  }
  const fov = 42 - fovKick;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  fovKick *= Math.exp(-dt * 6);
  // ombra agganciata alla griglia dei suoi texel: i bordi non tremolano mentre la camera scorre
  const tx = 52 / 1024;
  const sx = Math.round(camTarget.x / tx) * tx;
  const sz = Math.round(camTarget.z / tx) * tx;
  sun.position.set(sx + 14, 30, sz + 9);
  sun.target.position.set(sx, 0, sz);
}

// ---------- input ----------
const keys = new Set<string>();
const hasPad = matchMedia("(pointer: coarse)").matches || qs.has("touch");
let padDir: number | null = null;

// Tastiera = sterzo vero: sinistra/destra girano finché le tieni, a qualsiasi angolo.
// Un tocco breve corregge di poco, tenendo premuto la curva si stringe.
let keyHold = 0;
let keyWant = 0;
let keySide = 0;
function steer(dt: number) {
  if (!me || !me.alive || me.bot) return;
  let side = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) side -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) side += 1;
  if (side) {
    // la direzione voluta si accumula da quando premi (online me.a arriva dal server in ritardo: ripartire ogni
    // volta da lì renderebbe la curva più lenta)
    if (keyHold === 0 || keySide !== side) keyWant = me.a;
    keySide = side;
    keyHold += dt;
    const rate = 2.4 + Math.min(1, keyHold / 0.35) * 3.4; // rad/s
    keyWant += side * rate * dt;
    // mai più di ~mezzo giro avanti al tosaerba vero (se il server è lento non si accumula una piroetta)
    let lead = (keyWant - me.a) % (Math.PI * 2);
    if (lead > Math.PI) lead -= Math.PI * 2;
    if (lead < -Math.PI) lead += Math.PI * 2;
    if (Math.abs(lead) > 1.2) keyWant = me.a + Math.sign(lead) * 1.2;
    me.want = keyWant;
    return;
  }
  keySide = 0;
  keyHold = 0;
  if (keys.size && padDir === null) {
    me.want = me.a; // frecce su/giù o rilascio: dritto
    return;
  }
  // niente mouse: si sterza solo con le frecce (o A/D), sul telefono col joystick
  if (padDir !== null) me.want = padDir;
}

addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).tagName === "INPUT") {
    if (e.key === "Enter") {
      e.preventDefault();
      startFromTitle();
    }
    return;
  }
  if (e.code.startsWith("Arrow") || ["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) {
    keys.add(e.code);
    e.preventDefault();
  }
  if (e.code === "KeyM") muteToggle();
  if (e.code === "KeyO" && state === "title") $("online").click(); // online senza mouse
  if (e.code === "Escape" && state === "lobby") toTitle();
  if ((e.code === "KeyP" || e.code === "Escape") && (state === "play" || state === "pause")) togglePause();
  if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
    if ((e.target as HTMLElement).tagName === "BUTTON") return; // il bottone col focus fa il suo
    if ((state === "over" || state === "win") && performance.now() - overAt > 700) retry();
    else if (state === "title") startFromTitle();
    e.preventDefault();
  }
  if (state === "title" && (e.code === "ArrowLeft" || e.code === "ArrowRight")) changeSkin(e.code === "ArrowLeft" ? -1 : 1);
});
addEventListener("keyup", (e) => keys.delete(e.code));

const padbar = $("padbar");
const stick = $("stick");
const knob = $("knob");
if (hasPad) {
  document.body.classList.add("has-pad");
  padbar.hidden = false;
  $("how").textContent = "Trascina il joystick per sterzare · Esci, fai il giro, rientra";
  $("retry-hint").hidden = true;
}
function padMove(e: PointerEvent) {
  const r = stick.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const dx = e.clientX - cx;
  const dy = e.clientY - cy;
  const l = Math.hypot(dx, dy);
  const max = r.width * 0.32;
  const k = l > max ? max / l : 1;
  knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  if (l > 6) padDir = Math.atan2(dy, dx);
}
padbar.addEventListener("pointerdown", (e) => {
  initAudio();
  padbar.setPointerCapture(e.pointerId);
  padMove(e);
});
padbar.addEventListener("pointermove", (e) => {
  if (padbar.hasPointerCapture(e.pointerId)) padMove(e);
});
const padUp = () => {
  knob.style.transform = "";
  padDir = null;
};
padbar.addEventListener("pointerup", padUp);
padbar.addEventListener("pointercancel", padUp);
addEventListener("pointerdown", () => initAudio(), { capture: true });

function muteToggle() {
  initAudio();
  const m = toggleMute();
  $("mute").textContent = m ? "AUDIO OFF" : "AUDIO ON";
  $("mute").setAttribute("aria-pressed", String(m));
}
$("mute").textContent = isMuted() ? "AUDIO OFF" : "AUDIO ON";
$("mute").addEventListener("click", (e) => {
  muteToggle();
  (e.currentTarget as HTMLElement).blur();
});

function togglePause() {
  if (mode === "online") return; // la partita online non si ferma
  if (state === "play") {
    state = "pause";
    $("pause").hidden = false;
    engineSet(false);
  } else if (state === "pause") {
    state = "play";
    $("pause").hidden = true;
  }
}
$("resume").addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "play") togglePause();
});

function refreshSkin() {
  const k = KINDS[skin];
  $("skin-name").textContent = k.name;
  const sn = $("skin-name");
  sn.classList.remove("swap");
  void sn.offsetWidth;
  sn.classList.add("swap");
  $("skin-desc").textContent = k.desc;
  // anteprima: il primo bot del menu prende il colore scelto
  const v = views[0];
  if (v && state === "title" && !COVER) {
    scene.remove(v.model.root);
    v.m.color = k.color;
    kindOf[v.m.id] = skin;
    v.tc.setHex(k.trail).convertSRGBToLinear().lerp(new THREE.Color(0xffffff), 0.15);
    v.model = makeMower(k.key);
    scene.add(v.model.root);
    v.pop = 0;
    setPalette(world);
    bake(world.field, true);
  }
}
function changeSkin(d: number) {
  do skin = (skin + d + KINDS.length) % KINDS.length;
  while (KINDS[skin].secret && !nanoUnlocked());
  try {
    localStorage.setItem("pm-skin", String(skin));
  } catch {
    /* niente */
  }
  initAudio();
  sfx.select();
  refreshSkin();
}
$("skin-prev").addEventListener("click", () => changeSkin(-1));
$("skin-next").addEventListener("click", () => changeSkin(1));

const nickInput = $<HTMLInputElement>("nick-input");
nickInput.value = scores.player().nick || "";
function startFromTitle() {
  scores.setNick(nickInput.value);
  nickInput.blur();
  play();
}
$("play").addEventListener("click", startFromTitle);
$("nick").addEventListener("submit", (e) => {
  e.preventDefault();
  startFromTitle();
});
$("retry").addEventListener("click", retry);
$("online").addEventListener("click", () => {
  scores.setNick(nickInput.value);
  nickInput.blur();
  playOnline();
});
$("lobby-exit").addEventListener("click", toTitle);
$("menu").addEventListener("click", toTitle);

// ---------- easter egg: il nanetto d'oro ----------
// Un nanetto d'oro nascosto nel prato, in un posto diverso a ogni partita. Chi ci passa sopra sblocca il
// tosaerba segreto (KINDS con secret). ?nano lo mette davanti al giocatore, ?unlock lo dà già sbloccato.
function nanoUnlocked() {
  if (qs.has("unlock")) return true;
  try {
    return localStorage.getItem("tg-nano") === "1";
  } catch {
    return false;
  }
}
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.35, roughness: 0.25, emissive: 0x8a5a00, emissiveIntensity: 0.7 });
const egg = gnome(7, goldMat);
egg.g.scale.setScalar(0.85);
egg.g.visible = false;
scene.add(egg.g);
let eggOn = false;
let eggGlint = 0;
let secretTimer = 0;
function placeEgg() {
  eggOn = !!me && !COVER;
  egg.g.visible = eggOn;
  if (!me || !eggOn) return;
  if (qs.has("nano")) {
    // 14 m verso il centro del giardino (il video punta il giocatore da quella parte)
    const a = Math.atan2(-me.z, -me.x);
    egg.g.position.set(me.x + Math.cos(a) * 14, 0, me.z + Math.sin(a) * 14);
    return;
  }
  for (let i = 0; i < 80; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 12 + Math.random() * (R - 18);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (Math.hypot(x - me.x, z - me.z) > 18 && world.field.at(x, z) === 0) {
      egg.g.position.set(x, 0, z);
      return;
    }
  }
  eggOn = egg.g.visible = false;
}
function stepEgg(dt: number) {
  if (!eggOn) return;
  egg.g.rotation.y += dt * 0.9;
  egg.head.rotation.y = Math.sin(clock * 1.7) * 0.6;
  const { x, z } = egg.g.position;
  eggGlint -= dt;
  if (eggGlint <= 0) {
    eggGlint = 1.3;
    for (let i = 0; i < 4; i++) spark(x, 1.7, z, Math.cos(i * 1.57) * 1.2, 1.6, Math.sin(i * 1.57) * 1.2, 0xfff0a0, 0.55, 1.8, 0, 2.6);
  }
  if (state === "play" && me && me.alive && Math.hypot(me.x - x, me.z - z) < 1.2) findEgg(x, z);
}
function findEgg(x: number, z: number) {
  eggOn = egg.g.visible = false;
  const already = nanoUnlocked() && !qs.has("unlock");
  try {
    localStorage.setItem("tg-nano", "1");
  } catch {
    /* niente */
  }
  confetti(x, z, 140, [0xffd23a, 0xfff0a0, 0xffffff, 0xffb52e], 9);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    decor.icon("star", x, 1.6, z, 1.1, 1.8, Math.cos(a) * 3, 2.5, Math.sin(a) * 3);
  }
  for (let i = 0; i < 10; i++) decor.puff(x + Math.cos(i) * 0.9, 0.3, z + Math.sin(i) * 0.9, 0.6, 0xfff0a0, 1.4, 0.8);
  slowUntil = performance.now() + 1100;
  shake = Math.max(shake, 0.5);
  fovKick = Math.max(fovKick, 8);
  sfx.horn();
  sfx.record();
  hype("NANETTO D'ORO!", "tier", 3);
  $("secret-title").textContent = already ? "Di nuovo il nanetto d'oro!" : "Hai trovato il nanetto d'oro!";
  $("secret-text").innerHTML = already
    ? "Il <b>Nanetto d'Oro</b> ce l'hai già: sceglilo dal menu."
    : "Sbloccato il tosaerba segreto: <b>Nanetto d'Oro</b>. Lo trovi nel menu.";
  const el = $("secret");
  el.hidden = false;
  el.classList.remove("go");
  void el.offsetWidth;
  el.classList.add("go");
  window.clearTimeout(secretTimer);
  secretTimer = window.setTimeout(() => (el.hidden = true), 5000);
}

// ---------- loop ----------
const STEP = 1 / 60;
let last = performance.now();
let clock = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const dt = now < slowUntil ? realDt * 0.28 : realDt; // rallentatore sui tagli e sulle prese leggendarie
  clock += dt;
  if (state !== "pause") {
    steer(dt);
    if (net && net.world === world) {
      if (me && me.alive && state === "play") net.steer(me.want);
      net.render(now);
      for (const e of world.events) handle(e);
      world.events.length = 0;
      if (follow && !follow.alive && state !== "play") follow = world.mowers.find((m) => m.alive) ?? follow;
    } else {
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
      for (let k = 0; k < n; k++) {
        if (!coverMode && !FREEZE) world.step(dt / n);
        for (const e of world.events) handle(e);
        world.events.length = 0;
        if (state === "title" && follow && !follow.alive) follow = world.mowers.find((m) => m.alive) ?? follow;
      }
    }
    if (state === "play" && me && me.alive) {
      engineSet(me.out);
      if (world.field.share(me.id) >= WIN) win();
    }
  }
  if (world.field.version !== lastVersion) {
    lastVersion = world.field.version;
    bake(world.field);
    retarget(world.field, false);
  }
  groundUniforms.uTime.value = clock;
  groundUniforms.uBeat.value = beat();
  stepSparks(state === "pause" ? 0 : dt);
  stepLucine();
  if (crownOn) {
    crown.position.set(crownOn.x, 2.55 + Math.sin(clock * 4) * 0.08, crownOn.z);
    crown.rotation.y = clock * 2;
  }
  animateTufts(dt);
  stepEgg(state === "pause" ? 0 : dt);
  decor.update(state === "pause" ? 0 : dt, clock, world.mowers, world.field, night, camTarget.x, camTarget.z);
  updateViews(state === "pause" ? 0 : dt, clock);
  stepParts(state === "pause" ? 0 : dt);
  placeCamera(realDt);
  updateHud(dt);
  composer.render();
}

$("night").addEventListener("click", (e) => {
  night = !night;
  try {
    localStorage.setItem("pm-night", night ? "1" : "0");
  } catch {
    /* niente */
  }
  initAudio();
  sfx.select();
  applyTheme();
  (e.currentTarget as HTMLElement).blur();
});
addEventListener("keydown", (e) => {
  if (e.code === "KeyN" && (e.target as HTMLElement).tagName !== "INPUT") $("night").click();
});

// per i test headless: stato e impronta del prato (online deve essere uguale su tutti i client)
(window as unknown as { __pm: unknown }).__pm = {
  state: () => state,
  mode: () => mode,
  me: () => (me ? { id: me.id, alive: me.alive, share: world.field.share(me.id), a: me.a, x: me.x, z: me.z } : null),
  hash: () => {
    let h = 2166136261;
    const o = world.field.owner;
    for (let k = 0; k < o.length; k++) h = Math.imul(h ^ o[k], 16777619);
    return (h >>> 0).toString(16);
  },
  t: () => world.t,
  drain: () => net?.flush(),
  want: (a: number) => me && (me.want = a),
  alive: () => world.mowers.filter((m) => m.alive).length,
};

addEventListener("resize", resize);
resize();
applyTheme();
toTitle();
if (qs.has("play")) play();
if (COVER) stageCover();

// Copertina: notte, prati a spicchi dietro, tosaerba schierati verso la camera, mondo fermo.
function stageCover() {
  night = true;
  applyTheme();
  const f = world.field;
  const o = f.owner;
  const ids = world.mowers.map((m) => m.id);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (o[k] === 255) continue;
      const x = ORIGIN + (i + 0.5) * CELL;
      const z = ORIGIN + (j + 0.5) * CELL;
      const a = (Math.atan2(z + 2, x) + Math.PI) / (Math.PI * 2); // spicchi centrati un po' dietro
      o[k] = ids[Math.floor(a * ids.length + 0.5) % ids.length];
    }
  f.version++;
  bake(f, true);
  retarget(f, true);
  lastVersion = f.version;
  // schieramento a V verso la camera (+z)
  const spots: [number, number][] = [
    [0, 1.6], [-2.1, 0.4], [2.1, 0.4], [0, -2.4], [-4.0, -0.9], [4.0, -0.9], [-2.3, -2.6], [2.3, -2.6], [-5.8, -2.4], [5.8, -2.4], [0, -5],
  ];
  world.mowers.forEach((m, i) => {
    const [x, z] = spots[i];
    m.x = x;
    m.z = z;
    m.a = m.want = Math.PI / 2 + x * 0.05;
    // scia che arriva da dietro, curva (solo i tre davanti)
    m.out = i < 3;
    m.trail = [];
    if (!m.out) return;
    for (let t = 9; t >= 0; t--) m.trail.push(x + Math.sin(t * 0.45 + i) * 1.2, z - t * 0.55 - 0.6);
  });
  coverMode = true;
}
requestAnimationFrame(frame);

// per i test headless
(window as unknown as { pm: unknown }).pm = {
  get world() {
    return world;
  },
  get state() {
    return state;
  },
  play,
};
