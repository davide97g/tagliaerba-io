// Grafica carina: fiori che si tagliano, farfalle (lucciole di notte), nanetti che guardano chi passa, funghi,
// fenicotteri, nuvolette di polvere e icone che volano (cuori, stelle, note, fantasmini, zzz).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Field, Mower } from "./world";
import { mat } from "./models";

type Emit = (x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life?: number) => void;
const rnd = (s: number) => Math.abs(Math.sin(s * 91.7 + 3.3) * 43758.5) % 1;
const dummy = new THREE.Object3D();
const col = new THREE.Color();

// ---------- geometrie dei fiori: capolino colorato a parte, gambo + bottone con colori ai vertici ----------
function painted(g: THREE.BufferGeometry, c: number) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  col.setHex(c);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g.toNonIndexed();
}
function petalsGeo() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const p = new THREE.SphereGeometry(0.11, 6, 4);
    p.scale(1, 0.35, 0.6);
    p.translate(0.12, 0, 0);
    p.rotateY((i / 5) * Math.PI * 2);
    p.translate(0, 0.42, 0);
    parts.push(p.toNonIndexed());
  }
  return mergeGeometries(parts)!;
}
function stemGeo() {
  const st = new THREE.CylinderGeometry(0.018, 0.022, 0.42, 4);
  st.translate(0, 0.21, 0);
  const leaf = new THREE.SphereGeometry(0.07, 5, 3);
  leaf.scale(1.4, 0.25, 0.6);
  leaf.translate(0.08, 0.16, 0);
  const eye = new THREE.SphereGeometry(0.075, 8, 5);
  eye.scale(1, 0.6, 1);
  eye.translate(0, 0.44, 0);
  return mergeGeometries([painted(st, 0x3f8f34), painted(leaf, 0x4fa83c), painted(eye, 0xffc928)])!;
}
const PETALS = [0xffffff, 0xffffff, 0xff8fc8, 0xffe066, 0xb48ee8, 0x7fd8ff, 0xff7a6a];

// ---------- icone disegnate su canvas ----------
type Icon = "heart" | "star" | "note" | "ghost" | "zzz" | "moo";
function iconTex(kind: Icon): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.lineJoin = "round";
  g.lineWidth = 9;
  g.strokeStyle = "#1f1030";
  g.translate(64, 64);
  if (kind === "heart") {
    g.beginPath();
    g.moveTo(0, 40);
    g.bezierCurveTo(-60, 0, -42, -50, 0, -22);
    g.bezierCurveTo(42, -50, 60, 0, 0, 40);
    g.fillStyle = "#ff5f9e";
    g.fill();
    g.stroke();
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(-20, -14, 9, 6, -0.6, 0, Math.PI * 2);
    g.fill();
  } else if (kind === "star") {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 22 : 50;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = "#ffd23a";
    g.fill();
    g.stroke();
    g.fillStyle = "#1f1030";
    g.beginPath();
    g.arc(-8, 2, 4, 0, Math.PI * 2);
    g.arc(8, 2, 4, 0, Math.PI * 2);
    g.fill();
  } else if (kind === "note") {
    g.fillStyle = "#8a5bff";
    g.beginPath();
    g.ellipse(-16, 30, 17, 13, -0.4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillRect(-4, -44, 10, 74);
    g.strokeRect(-4, -44, 10, 74);
    g.beginPath();
    g.moveTo(6, -44);
    g.quadraticCurveTo(40, -30, 30, 0);
    g.quadraticCurveTo(28, -18, 6, -20);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (kind === "ghost") {
    g.beginPath();
    g.moveTo(-38, 44);
    g.lineTo(-38, -6);
    g.arc(0, -6, 38, Math.PI, 0);
    g.lineTo(38, 44);
    for (let i = 0; i < 4; i++) g.quadraticCurveTo(38 - i * 19 - 9.5, 30, 38 - (i + 1) * 19, 44);
    g.closePath();
    g.fillStyle = "#fffaf0";
    g.fill();
    g.stroke();
    g.fillStyle = "#1f1030";
    g.beginPath();
    g.ellipse(-13, -6, 6, 9, 0, 0, Math.PI * 2);
    g.ellipse(13, -6, 6, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ff8fc8";
    g.beginPath();
    g.ellipse(-24, 10, 7, 4, 0, 0, Math.PI * 2);
    g.ellipse(24, 10, 7, 4, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    const t = kind === "zzz" ? "z" : "muu";
    g.font = `900 ${kind === "zzz" ? 84 : 52}px "Lilita One", "Nunito", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 12;
    g.strokeText(t, 0, 4);
    g.fillStyle = kind === "zzz" ? "#bfe8ff" : "#fffaf0";
    g.fillText(t, 0, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- modellini fuori dal giardino ----------
export function gnome(seed: number, gold?: THREE.MeshStandardMaterial) {
  const g = new THREE.Group();
  const shirt = [0x3e7cc9, 0x4fa83c, 0xf28a1e][seed % 3];
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 10), mat(shirt));
  body.position.y = 0.4;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.08, 10), mat(0x3a2a2e));
  belt.position.y = 0.38;
  const head = new THREE.Group();
  head.position.y = 0.9;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), mat(0xf4c9a0));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0xf29a88));
  nose.position.set(0, -0.02, 0.21);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 10), mat(0xfffaf0, 0.9));
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.2, 0.1);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.62, 10), mat(0xe5483b));
  hat.position.y = 0.32;
  hat.rotation.z = 0.15;
  for (const x of [-0.08, 0.08]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), mat(0x1f1030));
    e.position.set(x, 0.06, 0.19);
    head.add(e);
  }
  head.add(face, nose, beard, hat);
  g.add(body, belt, head);
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  if (gold) for (const m of [body, hat, belt]) m.material = gold;
  return { g, head };
}
function mushroom(seed: number) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const s = 0.5 + rnd(seed + i) * 0.6;
    const m = new THREE.Group();
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.3, 8), mat(0xfffaf0));
    st.position.y = 0.15;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(i === 1 ? 0xf28a1e : 0xe5483b, 0.4));
    cap.position.y = 0.26;
    m.add(st, cap);
    for (let d = 0; d < 4; d++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), mat(0xffffff));
      const a = d * 1.7 + seed;
      dot.position.set(Math.cos(a) * 0.14, 0.26 + 0.17, Math.sin(a) * 0.14);
      m.add(dot);
    }
    m.scale.setScalar(s * 1.6);
    m.position.set(Math.cos(i * 2.2) * 0.4, 0, Math.sin(i * 2.2) * 0.4);
    g.add(m);
  }
  return g;
}
function flamingo() {
  const g = new THREE.Group();
  const pink = mat(0xff8fb8, 0.5);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), pink);
  body.scale.set(1.3, 0.8, 0.8);
  body.position.y = 1.05;
  const neck = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.3, 1.1, 0), new THREE.Vector3(0.45, 1.5, 0), new THREE.Vector3(0.25, 1.75, 0), new THREE.Vector3(0.4, 1.95, 0)]), 12, 0.05, 6),
    pink,
  );
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pink);
  head.position.set(0.42, 1.98, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 6), mat(0x1f1030));
  beak.rotation.z = -Math.PI / 2 - 0.6;
  beak.position.set(0.53, 1.92, 0);
  g.add(body, neck, head, beak);
  for (const z of [-0.08, 0.08]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 4), mat(0xe76f96));
    leg.position.set(0, 0.42, z);
    g.add(leg);
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return g;
}

export class Decor {
  private scene: THREE.Scene;
  private R: number;
  private emit: Emit;
  // fiori
  private FN = 520;
  private heads: THREE.InstancedMesh;
  private stems: THREE.InstancedMesh;
  private fx = new Float32Array(this.FN);
  private fz = new Float32Array(this.FN);
  private fr = new Float32Array(this.FN); // rotazione
  private fs = new Float32Array(this.FN); // scala attuale
  private ft = new Float32Array(this.FN); // scala obiettivo
  private fdead = new Float32Array(this.FN); // da quanto è tagliato (s), -1 se vivo
  private fcol = new Uint32Array(this.FN);
  private fieldVersion = -1;
  private flowerUni = { uTime: { value: 0 } };
  // farfalle / lucciole
  private BN = 22;
  private wingL: THREE.InstancedMesh;
  private wingR: THREE.InstancedMesh;
  private bx = new Float32Array(this.BN);
  private by = new Float32Array(this.BN);
  private bz = new Float32Array(this.BN);
  private ba = new Float32Array(this.BN);
  private bflee = new Float32Array(this.BN);
  private LN = 80;
  private flies: THREE.InstancedMesh;
  private lx = new Float32Array(this.LN);
  private lz = new Float32Array(this.LN);
  private lph = new Float32Array(this.LN);
  // nanetti
  private gnomes: { g: THREE.Group; head: THREE.Group }[] = [];
  // nuvolette
  private PN = 140;
  private puffs: THREE.InstancedMesh;
  private pp = new Float32Array(this.PN * 3);
  private pv = new Float32Array(this.PN * 3);
  private pl = new Float32Array(this.PN);
  private pm = new Float32Array(this.PN);
  private ps = new Float32Array(this.PN);
  private pNext = 0;
  // icone
  private tex = new Map<Icon, THREE.Texture>();
  private icons: { s: THREE.Sprite; life: number; max: number; vx: number; vy: number; vz: number; size: number; wob: number }[] = [];
  private iNext = 0;

  constructor(scene: THREE.Scene, R: number, emit: Emit) {
    this.scene = scene;
    this.R = R;
    this.emit = emit;

    // fiori
    const fmat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const smat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
    for (const m of [fmat, smat])
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.flowerUni.uTime;
        sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
          transformed.x += sin(uTime * 2.2 + ph) * 0.12 * position.y;
          transformed.z += cos(uTime * 1.7 + ph) * 0.08 * position.y;`,
        );
      };
    this.heads = new THREE.InstancedMesh(petalsGeo(), fmat, this.FN);
    this.stems = new THREE.InstancedMesh(stemGeo(), smat, this.FN);
    for (const m of [this.heads, this.stems]) {
      m.frustumCulled = false;
      m.castShadow = false;
      scene.add(m);
    }

    // farfalle: due ali per istanza, perno sul corpo
    const wg = new THREE.CircleGeometry(0.34, 12);
    wg.rotateX(-Math.PI / 2);
    wg.scale(1, 1, 1.3);
    const wgR = wg.clone().translate(0.3, 0, 0);
    const wgL = wg.clone().translate(-0.3, 0, 0);
    const wmat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.wingR = new THREE.InstancedMesh(wgR, wmat, this.BN);
    this.wingL = new THREE.InstancedMesh(wgL, wmat, this.BN);
    const bcols = [0xff8fc8, 0xffe066, 0x7fd8ff, 0xb48ee8, 0xff9f5a, 0xffffff];
    for (let i = 0; i < this.BN; i++) {
      this.wingR.setColorAt(i, col.setHex(bcols[i % bcols.length]));
      this.wingL.setColorAt(i, col);
    }
    for (const m of [this.wingL, this.wingR]) {
      m.frustumCulled = false;
      scene.add(m);
    }
    // lucciole (solo di notte, il bloom le fa brillare)
    this.flies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xd8ff6a, toneMapped: false }), this.LN);
    this.flies.frustumCulled = false;
    this.flies.visible = false;
    scene.add(this.flies);

    // nuvolette di polvere
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), this.PN);
    this.puffs.frustumCulled = false;
    for (let i = 0; i < this.PN; i++) {
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      this.puffs.setMatrixAt(i, dummy.matrix);
      this.puffs.setColorAt(i, col.setHex(0xffffff));
    }
    scene.add(this.puffs);

    // icone
    for (const k of ["heart", "star", "note", "ghost", "zzz", "moo"] as Icon[]) this.tex.set(k, iconTex(k));
    for (let i = 0; i < 48; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      s.visible = false;
      s.renderOrder = 5;
      scene.add(s);
      this.icons.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1, wob: 0 });
    }

    // nanetti, funghi, fenicotteri fuori dalla siepe
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3 + rnd(i + 200) * 0.3;
      const d = R + 3 + rnd(i + 210) * 2.5;
      const n = gnome(i);
      n.g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      n.g.rotation.y = -a - Math.PI / 2;
      n.g.scale.setScalar(1.3);
      scene.add(n.g);
      this.gnomes.push(n);
    }
    for (let i = 0; i < 14; i++) {
      const a = rnd(i + 300) * Math.PI * 2;
      const d = R + 2.4 + rnd(i + 310) * 6;
      const m = mushroom(i);
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      scene.add(m);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 1.1;
      const d = R + 4.5 + rnd(i + 400) * 2;
      const f = flamingo();
      f.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      f.rotation.y = rnd(i + 410) * 6;
      f.scale.setScalar(1.2);
      scene.add(f);
    }

    this.reset(1);
  }

  // nuova partita: fiori ripiantati, farfalle sparse
  reset(seed: number) {
    const R = this.R - 1.2;
    for (let i = 0; i < this.FN; i++) {
      const a = rnd(seed * 13 + i * 3.1) * Math.PI * 2;
      const d = Math.sqrt(rnd(seed * 7 + i * 5.3)) * R;
      this.fx[i] = Math.cos(a) * d;
      this.fz[i] = Math.sin(a) * d;
      this.fr[i] = rnd(i + seed) * 6.28;
      this.fs[i] = 0;
      this.ft[i] = 1;
      this.fdead[i] = -1;
      this.fcol[i] = PETALS[Math.floor(rnd(i * 1.7 + seed) * PETALS.length)];
      this.heads.setColorAt(i, col.setHex(this.fcol[i]));
    }
    this.heads.instanceColor!.needsUpdate = true;
    this.fieldVersion = -1;
    for (let i = 0; i < this.BN; i++) {
      this.bx[i] = (rnd(i + seed * 3) - 0.5) * R * 1.4;
      this.bz[i] = (rnd(i + 50 + seed * 3) - 0.5) * R * 1.4;
      this.by[i] = 1 + rnd(i + 90) * 1.5;
      this.ba[i] = rnd(i + 70) * 6.28;
      this.bflee[i] = 0;
    }
    for (let i = 0; i < this.LN; i++) {
      const a = rnd(i + 500) * 6.28;
      const d = Math.sqrt(rnd(i + 520)) * this.R;
      this.lx[i] = Math.cos(a) * d;
      this.lz[i] = Math.sin(a) * d;
      this.lph[i] = rnd(i + 540) * 6.28;
    }
  }

  puff(x: number, y: number, z: number, size = 0.5, color = 0xffffff, vy = 1.2, life = 0.6) {
    const i = this.pNext;
    this.pNext = (this.pNext + 1) % this.PN;
    this.pp.set([x, y, z], i * 3);
    this.pv.set([(Math.random() - 0.5) * 0.8, vy, (Math.random() - 0.5) * 0.8], i * 3);
    this.pl[i] = life;
    this.pm[i] = life;
    this.ps[i] = size;
    this.puffs.setColorAt(i, col.setHex(color));
    this.puffs.instanceColor!.needsUpdate = true;
  }

  icon(kind: Icon, x: number, y: number, z: number, size = 0.9, life = 1.2, vx = 0, vy = 1.8, vz = 0) {
    const it = this.icons[this.iNext];
    this.iNext = (this.iNext + 1) % this.icons.length;
    const m = it.s.material as THREE.SpriteMaterial;
    m.map = this.tex.get(kind)!;
    m.needsUpdate = true;
    it.s.position.set(x, y, z);
    it.s.visible = true;
    Object.assign(it, { life, max: life, vx, vy, vz, size, wob: Math.random() * 6 });
  }

  // fiore tagliato: petali che volano
  private cut(i: number, near: boolean) {
    this.ft[i] = 0;
    this.fdead[i] = 0;
    if (!near) return;
    for (let k = 0; k < 5; k++) {
      const a = Math.random() * Math.PI * 2;
      this.emit(this.fx[i], 0.45, this.fz[i], Math.cos(a) * 2, 2.5 + Math.random() * 2, Math.sin(a) * 2, k < 4 ? this.fcol[i] : 0xffc928, 0.9);
    }
  }

  update(dt: number, t: number, mowers: Mower[], field: Field, night: boolean, cx: number, cz: number) {
    this.flowerUni.uTime.value = t;
    const near = (x: number, z: number) => Math.abs(x - cx) < 28 && Math.abs(z - cz) < 24;

    // fiori: spariscono sotto i prati con padrone, si tagliano al passaggio, ricrescono sull'erba libera
    const fresh = field.version !== this.fieldVersion;
    this.fieldVersion = field.version;
    let bursts = 0;
    for (let i = 0; i < this.FN; i++) {
      const x = this.fx[i];
      const z = this.fz[i];
      if (this.fdead[i] < 0) {
        if (fresh && field.at(x, z) !== 0) this.cut(i, near(x, z) && bursts++ < 24);
        else
          for (const m of mowers) {
            if (!m.alive) continue;
            const dx = m.x - x;
            const dz = m.z - z;
            if (dx * dx + dz * dz < 0.55) {
              this.cut(i, near(x, z));
              break;
            }
          }
      } else {
        this.fdead[i] += dt;
        if (this.fdead[i] > 9 && field.at(x, z) === 0) {
          let clear = true;
          for (const m of mowers) if (m.alive && Math.abs(m.x - x) < 2 && Math.abs(m.z - z) < 2) clear = false;
          if (clear) {
            this.fdead[i] = -1;
            this.ft[i] = 1;
          }
        }
      }
      const s0 = this.fs[i];
      const tg = this.ft[i];
      if (s0 === tg && t > 0.5) continue;
      // crescita con rimbalzino, taglio rapido
      const s = tg > s0 ? Math.min(tg, s0 + dt * 2.2) : Math.max(0, s0 - dt * 9);
      this.fs[i] = s;
      const pop = tg > s0 ? 1 + Math.sin(s * Math.PI) * 0.35 : 1;
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, this.fr[i], 0);
      dummy.scale.set(s * pop * 1.8, s * 1.8, s * pop * 1.8);
      dummy.updateMatrix();
      this.heads.setMatrixAt(i, dummy.matrix);
      this.stems.setMatrixAt(i, dummy.matrix);
      this.heads.instanceMatrix.needsUpdate = true;
      this.stems.instanceMatrix.needsUpdate = true;
    }

    // farfalle di giorno, lucciole di notte
    this.wingL.visible = this.wingR.visible = !night;
    this.flies.visible = night;
    if (!night) {
      for (let i = 0; i < this.BN; i++) {
        let fx = 0;
        let fz = 0;
        for (const m of mowers) {
          if (!m.alive) continue;
          const dx = this.bx[i] - m.x;
          const dz = this.bz[i] - m.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < 9) {
            fx += dx / (d2 + 0.3);
            fz += dz / (d2 + 0.3);
            this.bflee[i] = 1.2;
          }
        }
        this.bflee[i] = Math.max(0, this.bflee[i] - dt);
        const want = fx || fz ? Math.atan2(fz, fx) : this.ba[i] + Math.sin(t * 0.7 + i * 3) * 1.5 * dt * 3;
        let da = want - this.ba[i];
        da = Math.atan2(Math.sin(da), Math.cos(da));
        this.ba[i] += da * Math.min(1, dt * (fx || fz ? 6 : 1.5));
        const r = Math.hypot(this.bx[i], this.bz[i]);
        if (r > this.R - 4) this.ba[i] += (Math.atan2(-this.bz[i], -this.bx[i]) - this.ba[i]) * dt * 2;
        const sp = this.bflee[i] > 0 ? 5 : 1.4;
        this.bx[i] += Math.cos(this.ba[i]) * sp * dt;
        this.bz[i] += Math.sin(this.ba[i]) * sp * dt;
        const hy = (this.bflee[i] > 0 ? 3.2 : 1.3) + Math.sin(t * 3 + i) * 0.35;
        this.by[i] += (hy - this.by[i]) * Math.min(1, dt * 2);
        const flap = Math.sin(t * (this.bflee[i] > 0 ? 34 : 20) + i * 2) * 1.1;
        dummy.position.set(this.bx[i], this.by[i], this.bz[i]);
        dummy.scale.setScalar(1);
        dummy.rotation.order = "YXZ";
        dummy.rotation.set(0, -this.ba[i] - Math.PI / 2, flap);
        dummy.updateMatrix();
        this.wingR.setMatrixAt(i, dummy.matrix);
        dummy.rotation.set(0, -this.ba[i] - Math.PI / 2, -flap);
        dummy.updateMatrix();
        this.wingL.setMatrixAt(i, dummy.matrix);
      }
      dummy.rotation.order = "XYZ";
      this.wingL.instanceMatrix.needsUpdate = this.wingR.instanceMatrix.needsUpdate = true;
    } else {
      for (let i = 0; i < this.LN; i++) {
        const ph = this.lph[i];
        const x = this.lx[i] + Math.sin(t * 0.5 + ph) * 1.6;
        const z = this.lz[i] + Math.cos(t * 0.4 + ph * 1.3) * 1.6;
        const blink = Math.max(0, Math.sin(t * 2.2 + ph * 3));
        dummy.position.set(x, 0.8 + Math.sin(t * 0.9 + ph) * 0.5, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.3 + blink * 1.1);
        dummy.updateMatrix();
        this.flies.setMatrixAt(i, dummy.matrix);
      }
      this.flies.instanceMatrix.needsUpdate = true;
    }

    // nanetti: la testa segue il tosaerba più vicino
    for (const n of this.gnomes) {
      let best = 1e9;
      let tx = 0;
      let tz = 0;
      for (const m of mowers) {
        if (!m.alive) continue;
        const d = (m.x - n.g.position.x) ** 2 + (m.z - n.g.position.z) ** 2;
        if (d < best) {
          best = d;
          tx = m.x;
          tz = m.z;
        }
      }
      const world = Math.atan2(tx - n.g.position.x, tz - n.g.position.z);
      let rel = world - n.g.rotation.y;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      rel = Math.max(-1.3, Math.min(1.3, rel));
      n.head.rotation.y += (rel - n.head.rotation.y) * Math.min(1, dt * 4);
    }

    // nuvolette: crescono e si sgonfiano
    for (let i = 0; i < this.PN; i++) {
      if (this.pl[i] <= 0) continue;
      this.pl[i] -= dt;
      const k = 1 - Math.max(0, this.pl[i]) / this.pm[i];
      this.pp[i * 3] += this.pv[i * 3] * dt;
      this.pp[i * 3 + 1] += this.pv[i * 3 + 1] * dt;
      this.pp[i * 3 + 2] += this.pv[i * 3 + 2] * dt;
      this.pv[i * 3 + 1] *= 1 - dt * 2;
      const s = this.pl[i] <= 0 ? 0 : this.ps[i] * Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.6 * (0.6 + k * 0.6);
      dummy.position.set(this.pp[i * 3], this.pp[i * 3 + 1], this.pp[i * 3 + 2]);
      dummy.rotation.set(k * 2, k * 3, 0);
      dummy.scale.setScalar(Math.max(0, s));
      dummy.updateMatrix();
      this.puffs.setMatrixAt(i, dummy.matrix);
    }
    this.puffs.instanceMatrix.needsUpdate = true;

    // icone: salgono ondeggiando, pop all'inizio, svaniscono alla fine
    for (const it of this.icons) {
      if (!it.s.visible) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.s.visible = false;
        continue;
      }
      const k = 1 - it.life / it.max;
      it.s.position.x += (it.vx + Math.sin(t * 5 + it.wob) * 0.6) * dt;
      it.s.position.y += it.vy * dt;
      it.s.position.z += it.vz * dt;
      it.vx *= 1 - dt * 2;
      it.vz *= 1 - dt * 2;
      const pop = k < 0.15 ? Math.sin((k / 0.15) * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) : 1;
      it.s.scale.setScalar(it.size * Math.min(1.35, pop));
      (it.s.material as THREE.SpriteMaterial).opacity = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      (it.s.material as THREE.SpriteMaterial).rotation = Math.sin(t * 4 + it.wob) * 0.25;
    }
  }
}
