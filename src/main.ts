import * as THREE from "three";
import { World, Field, Mower, Ev, Cause, R, N, CELL, OUT, ORIGIN, TRAIL_W, SPEED, BOT_NAMES, COLORS } from "./world";
import { makeMower, MowerModel, tuftGeometry, hedge, tree, flowerBed, house } from "./models";
import { initAudio, toggleMute, isMuted, sfx, engineOn, engineSet, engineOff } from "./audio";
import * as scores from "./scores";

const qs = new URLSearchParams(location.search);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const SKINS = ["Pomodoro", "Mandarino", "Limone", "Cielo", "Mirtillo", "Viola", "Fragola", "Acqua", "Panna", "Nocciola", "Notte", "Lilla"];
const WIN = 0.95;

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

scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x55803a, 1.5));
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

function resize() {
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  // tetto ~2.2 MP: sui Retina grandi la GPU non regge il fill pieno
  const pr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / (w * h)));
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// ---------- mondo fuori dal giardino ----------
const outer = new THREE.Mesh(new THREE.CircleGeometry(170, 64), new THREE.MeshLambertMaterial({ color: 0x5c9a40 }));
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
const groundUniforms = {
  idTex: { value: idTex },
  pal: { value: palette },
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
vec3 colOf(float id, vec2 xz) {
  if (id > 250.0) return outerCol;
  if (id < 0.5) {
    float n = sin(xz.x * 1.7 + sin(xz.y * 0.9) * 2.0) * cos(xz.y * 1.3 - xz.x * 0.4) * 0.5 + 0.5;
    float f = h21(floor(xz * 9.0));
    return mix(grassA, grassB, n * 0.75 + f * 0.25);
  }
  vec3 c = pal[int(id)];
  return c * (mod(floor((xz.x + xz.y) / 2.4), 2.0) > 0.5 ? 1.0 : 0.86);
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
  vec3 c1 = colOf(b1, vXZ);
  vec3 c2 = colOf(b2, vXZ);
  // bordo scuro sul lato del padrone, poi antialias tra i due colori
  float m = w1 - w2;
  float aa = fwidth(m) * 1.2 + 1e-4;
  if (b1 > 0.5 && b1 < 250.0) c1 *= mix(0.68, 1.0, smoothstep(0.08, 0.3, m));
  if (b2 > 0.5 && b2 < 250.0) c2 *= 0.68;
  diffuseColor.rgb *= mix(c2, c1, clamp(0.5 + m / aa, 0.0, 1.0));
}`,
    );
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(N * CELL, N * CELL), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function setPalette(w: World) {
  // conversione sRGB->lineare applicata due volte: colori più pieni e saturi sul prato
  for (const m of w.mowers) palette[m.id].setHex(m.color).convertSRGBToLinear().lerp(new THREE.Color(0xffffff), 0.02);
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

// ---------- tosaerba ----------
const MAXP = 2400;
type View = {
  m: Mower;
  model: MowerModel;
  trail: THREE.Mesh;
  tpos: Float32Array;
  label: THREE.Sprite;
  pop: number;
  wasAlive: boolean;
  roll: number;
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
    scene.remove(v.model.root, v.trail, v.label);
    v.trail.geometry.dispose();
    (v.label.material as THREE.SpriteMaterial).map?.dispose();
  }
  views = w.mowers.map((m) => {
    const model = makeMower(m.color);
    scene.add(model.root);
    const tpos = new Float32Array(MAXP * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(tpos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(trailIndex);
    g.setDrawRange(0, 0);
    const tc = new THREE.Color(m.color).convertSRGBToLinear().lerp(new THREE.Color(0xffffff), 0.22);
    const trail = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ color: tc, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    trail.frustumCulled = false;
    trail.renderOrder = 2;
    scene.add(trail);
    const label = makeLabel(m.player ? nickLabel() : m.name, m.color, m.player);
    scene.add(label);
    return { m, model, trail, tpos, label, pop: 0, wasAlive: false, roll: 0 };
  });
}

function nickLabel() {
  return scores.player().nick || "TU";
}

function updateTrail(v: View) {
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
  }
  (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  g.setDrawRange(0, n * 6);
}

const angDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function updateViews(dt: number, t: number) {
  for (const v of views) {
    const m = v.m;
    const root = v.model.root;
    if (m.alive && !v.wasAlive) v.pop = 0;
    v.wasAlive = m.alive;
    root.visible = m.alive;
    v.label.visible = m.alive && (state !== "title" || !m.player);
    if (!m.alive) {
      updateTrail(v);
      continue;
    }
    v.pop = Math.min(1, v.pop + dt * 3);
    const p = v.pop;
    const s = p < 1 ? 1 + Math.sin(p * Math.PI) * 0.35 - (1 - p) * 0.9 : 1;
    root.scale.setScalar(Math.max(0.05, s));
    root.position.set(m.x, 0, m.z);
    root.rotation.y = -m.a;
    const turn = angDiff(m.a, m.want);
    v.roll += (Math.max(-0.5, Math.min(0.5, turn)) * 0.25 - v.roll) * Math.min(1, dt * 8);
    v.model.body.rotation.x = v.roll;
    v.model.body.position.y = Math.sin(t * 7 + m.id) * 0.012;
    for (const w of v.model.wheels) w.rotation.z -= (SPEED / 0.22) * dt;
    v.model.blade.rotation.y += dt * 40;
    v.model.flag.rotation.y = Math.sin(t * 9 + m.id) * 0.4 + 0.3;
    v.label.position.set(m.x, 2.1, m.z);
    updateTrail(v);
    if (m.out) mowUnder(m);
    // sfalci quando taglia erba non sua (solo vicino alla camera)
    if (world.field.at(m.x, m.z) !== m.id && Math.abs(m.x - camTarget.x) < 30 && Math.abs(m.z - camTarget.z) < 30 && Math.random() < 0.7) {
      const back = m.a + Math.PI + (Math.random() - 0.5) * 1.6;
      emit(
        m.x + Math.cos(back) * 0.6,
        0.3,
        m.z + Math.sin(back) * 0.6,
        Math.cos(back) * 2.5 + (Math.random() - 0.5),
        2.5 + Math.random() * 2.5,
        Math.sin(back) * 2.5 + (Math.random() - 0.5),
        Math.random() < 0.8 ? 0x6fb447 : 0x9fd36a,
        0.6,
      );
    }
  }
}

// ---------- stato ----------
type State = "title" | "play" | "over" | "pause" | "win";
let state: State = "title";
let world: World;
let me: Mower | null = null;
let startT = 0;
let lastVersion = -1;
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(0, 40, 30);
let camH = 30;
let follow: Mower | null = null;
let overAt = 0;

let skin = 0;
try {
  skin = Math.max(0, Math.min(SKINS.length - 1, Number(localStorage.getItem("pm-skin") || 0)));
} catch {
  /* niente */
}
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
  me = null;
  const names = shuffle(BOT_NAMES.slice());
  const cols = shuffle(COLORS.filter((_, i) => !withPlayer || i !== skin));
  if (withPlayer) me = world.add(nickLabel(), COLORS[skin], true, qs.has("bot"));
  const n = withPlayer ? 10 : 11;
  for (let i = 0; i < n; i++) world.add(names[i], cols[i % cols.length], false, true);
  world.events.length = 0;
  setPalette(world);
  buildViews(world);
  bake(world.field, true);
  retarget(world.field, true);
  lastVersion = world.field.version;
  follow = me ?? world.mowers[0];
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
}

function play() {
  initAudio();
  hideScreens();
  newWorld(true);
  state = "play";
  startT = world.t;
  engineOn();
  $("live").hidden = false;
  $("share").parentElement!.hidden = false;
  showToast("VIA!");
}

function hideScreens() {
  for (const id of ["title", "over", "pause"]) $(id).hidden = true;
}

function toTitle() {
  engineOff();
  hideScreens();
  $("title").hidden = false;
  $("live").hidden = true;
  $("share").parentElement!.hidden = true;
  state = "title";
  newWorld(false);
  refreshSkin();
  loadBoard($("board-title-list"));
}

// ---------- eventi del mondo ----------
const REASONS: Record<Cause, (k: string) => string> = {
  self: () => "Ti sei tagliato la scia da solo",
  cut: (k) => `${k} ti ha tagliato la scia`,
  wall: () => "Dritto nella siepe",
  crash: (k) => `Frontale con ${k}`,
  eaten: (k) => `${k} ti ha mangiato tutto il prato`,
};

function handle(e: Ev) {
  const m = world.mowers[e.id - 1];
  const near = (x: number, z: number) => Math.hypot(x - camTarget.x, z - camTarget.z) < 26;
  if (e.type === "capture") {
    const share = e.gained / world.field.total;
    if (near(e.x, e.z)) {
      for (let i = 0; i < Math.min(40, 8 + share * 600); i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2 + Math.random() * 4;
        emit(e.x, 0.5, e.z, Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp, Math.random() < 0.5 ? m.color : 0x8fd05a, 1);
      }
    }
    if (m === me && state === "play") {
      sfx.capture(share);
      if (share >= 0.005) showToast(`+${pct(share, 1)}`);
    }
  } else if (e.type === "death") {
    if (near(e.x, e.z)) {
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 5;
        emit(e.x, 0.6, e.z, Math.cos(a) * sp, 3 + Math.random() * 6, Math.sin(a) * sp, i % 3 ? m.color : 0x2b2b33, 1.3);
      }
      if (m !== me && state === "play") sfx.poof();
    }
    if (me && e.by === me.id && m !== me && state === "play") {
      sfx.snip();
      showToast(`TAGLIATO ${m.name.toUpperCase()}!`);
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
    .map((r) => `<li class="${r.me ? "me" : ""}"><span>${r.rank}</span><em>${r.me ? "TU" : r.tag}</em><b>${pct(r.score / 10000)}</b></li>`)
    .join("");
  if (b.me && b.me.rank && !b.rows.some((r) => r.me))
    el.innerHTML += `<li class="me"><span>${b.me.rank}</span><em>TU</em><b>${pct(b.me.score / 10000)}</b></li>`;
}

// ---------- HUD ----------
let hudT = 0;
function updateHud(dt: number) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.2;
  if (me) {
    $("share").textContent = pct(world.field.share(me.id));
    $("sub").textContent = me.kills ? `Tagliati ${me.kills}` : " ";
  }
  if (state === "title") return;
  const rows = world.mowers
    .map((m) => ({ m, s: m.alive ? world.field.share(m.id) : 0 }))
    .sort((a, b) => b.s - a.s);
  const top = rows.slice(0, 5);
  const mine = rows.findIndex((r) => r.m === me);
  const html = top.map((r, i) => li(r.m, r.s, i + 1));
  if (mine >= 5) html.push(li(rows[mine].m, rows[mine].s, mine + 1));
  $("live").innerHTML = html.join("");
}
function li(m: Mower, s: number, rank: number) {
  const c = "#" + new THREE.Color(m.color).getHexString();
  const name = m.player ? "TU" : m.name;
  return `<li class="${m.player ? "me" : ""}"><i style="background:${c}"></i><em>${rank}. ${name}</em><b>${pct(s)}</b></li>`;
}

// ---------- camera ----------
// dt = 1 per agganciare subito. In partita la camera segue il giocatore senza ritardo (niente scatti
// relativi tra lui e lo sfondo); nel menu scivola morbida da un bot all'altro.
function placeCamera(dt: number) {
  const portrait = camera.aspect < 1;
  let h = state === "title" ? 34 : 17 + Math.sqrt(me ? world.field.share(me.id) : 0) * 16;
  if (portrait) h *= Math.min(1.7, Math.pow(1 / camera.aspect, 0.55));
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
  // ombra agganciata alla griglia dei suoi texel: i bordi non tremolano mentre la camera scorre
  const tx = 52 / 1024;
  const sx = Math.round(camTarget.x / tx) * tx;
  const sz = Math.round(camTarget.z / tx) * tx;
  sun.position.set(sx + 14, 30, sz + 9);
  sun.target.position.set(sx, 0, sz);
}

// ---------- input ----------
const keys = new Set<string>();
let mouse: { x: number; y: number } | null = null;
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
const hasPad = matchMedia("(pointer: coarse)").matches || qs.has("touch");
let padDir: number | null = null;

function steer() {
  if (!me || !me.alive || me.bot) return;
  let vx = 0;
  let vz = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) vx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) vx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) vz -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) vz += 1;
  if (vx || vz) {
    me.want = Math.atan2(vz, vx);
    return;
  }
  if (padDir !== null) {
    me.want = padDir;
    return;
  }
  if (mouse) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((mouse.x - r.left) / r.width) * 2 - 1, -((mouse.y - r.top) / r.height) * 2 + 1), camera);
    if (ray.ray.intersectPlane(plane, hit)) {
      const dx = hit.x - me.x;
      const dz = hit.z - me.z;
      if (dx * dx + dz * dz > 0.6) me.want = Math.atan2(dz, dx);
    }
  }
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
    mouse = null;
    e.preventDefault();
  }
  if (e.code === "KeyM") muteToggle();
  if ((e.code === "KeyP" || e.code === "Escape") && (state === "play" || state === "pause")) togglePause();
  if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
    if ((state === "over" || state === "win") && performance.now() - overAt > 700) play();
    else if (state === "title") startFromTitle();
    e.preventDefault();
  }
  if (state === "title" && (e.code === "ArrowLeft" || e.code === "ArrowRight")) changeSkin(e.code === "ArrowLeft" ? -1 : 1);
});
addEventListener("keyup", (e) => keys.delete(e.code));
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") mouse = { x: e.clientX, y: e.clientY };
});

const padbar = $("padbar");
const stick = $("stick");
const knob = $("knob");
if (hasPad) {
  document.body.classList.add("has-pad");
  padbar.hidden = false;
  $("how").textContent = "Trascina sotto per sterzare · Esci, fai il giro, rientra";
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
  $("skin-name").textContent = SKINS[skin];
  $("skin-name").style.color = "#" + new THREE.Color(COLORS[skin]).getHexString();
  // anteprima: il primo bot del menu prende il colore scelto
  const v = views[0];
  if (v && state === "title") {
    scene.remove(v.model.root);
    v.m.color = COLORS[skin];
    v.model = makeMower(COLORS[skin]);
    scene.add(v.model.root);
    v.pop = 0;
    setPalette(world);
    bake(world.field, true);
  }
}
function changeSkin(d: number) {
  skin = (skin + d + SKINS.length) % SKINS.length;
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
$("retry").addEventListener("click", play);
$("menu").addEventListener("click", toTitle);

// ---------- loop ----------
const STEP = 1 / 60;
let last = performance.now();
let clock = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  if (state !== "pause") {
    steer();
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    for (let k = 0; k < n; k++) {
      world.step(dt / n);
      for (const e of world.events) handle(e);
      world.events.length = 0;
      if (state === "title" && follow && !follow.alive) follow = world.mowers.find((m) => m.alive) ?? follow;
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
  animateTufts(dt);
  updateViews(state === "pause" ? 0 : dt, clock);
  stepParts(state === "pause" ? 0 : dt);
  placeCamera(dt);
  updateHud(dt);
  renderer.render(scene, camera);
}

addEventListener("resize", resize);
resize();
toTitle();
if (qs.has("play")) play();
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
