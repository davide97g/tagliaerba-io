// Modelli fatti di primitive: tosaerba-robot giocattolo in vinile, siepe, alberi, fiori.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const mats = new Map<string, THREE.Material>();
export function mat(color: number, rough = 0.55): THREE.MeshStandardMaterial {
  const k = `${color}:${rough}`;
  let m = mats.get(k) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
    mats.set(k, m);
  }
  return m;
}

const tint = (c: number, k: number) => new THREE.Color(c).lerp(new THREE.Color(k > 0 ? 0xffffff : 0x000000), Math.abs(k)).getHex();

export type MowerModel = {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  blade: THREE.Mesh;
  eyes: THREE.Group;
  flag: THREE.Mesh;
};

// Davanti = +x locale.
export function makeMower(color: number): MowerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const shell = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.5, 0.95, 4, 0.2), mat(color, 0.4));
  shell.position.y = 0.42;
  shell.castShadow = true;
  body.add(shell);
  // cappotta bianca con la "bocca" di uscita erba
  const hood = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.26, 0.72, 4, 0.12), mat(0xfffaf0, 0.35));
  hood.position.set(-0.08, 0.72, 0);
  hood.castShadow = true;
  body.add(hood);
  const bumper = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.18, 0.98, 3, 0.07), mat(0x2b2b33, 0.7));
  bumper.position.set(0.66, 0.3, 0);
  body.add(bumper);
  // occhioni
  const eyes = new THREE.Group();
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), mat(0xffffff, 0.2));
    w.scale.set(0.6, 1, 1);
    w.position.set(0.6, 0.56, s * 0.2);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mat(0x1c1c24, 0.3));
    p.position.set(0.68, 0.57, s * 0.2);
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), mat(0xffffff, 0.1));
    g.position.set(0.73, 0.61, s * 0.2 + 0.03);
    eyes.add(w, p, g);
  }
  body.add(eyes);
  // antenna con bandierina
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), mat(0x2b2b33));
  pole.position.set(-0.45, 1.05, 0.25);
  body.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.03), mat(tint(color, -0.15), 0.5));
  flag.geometry.translate(-0.15, 0, 0);
  flag.position.set(-0.46, 1.3, 0.25);
  flag.castShadow = true;
  body.add(flag);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0xfffaf0));
  ball.position.set(-0.45, 1.42, 0.25);
  body.add(ball);
  // ruote
  const wheels: THREE.Mesh[] = [];
  const wg = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 14);
  wg.rotateX(Math.PI / 2);
  for (const [x, z] of [
    [0.38, 0.5],
    [0.38, -0.5],
    [-0.38, 0.5],
    [-0.38, -0.5],
  ]) {
    const w = new THREE.Mesh(wg, mat(0x2b2b33, 0.8));
    w.position.set(x, 0.22, z);
    w.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.17, 10).rotateX(Math.PI / 2), mat(0xfffaf0));
    w.add(hub);
    root.add(w);
    wheels.push(w);
  }
  // lama sotto (si vede girare quando taglia)
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.1), mat(0xd8dde4, 0.3));
  blade.position.y = 0.13;
  root.add(blade);
  return { root, body, wheels, blade, eyes, flag };
}

// Cespuglietti d'erba alta (instanced): tre lame per ciuffo.
export function tuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const c = new THREE.ConeGeometry(0.07, 0.42 + i * 0.06, 3, 1);
    c.translate(0, 0.21 + i * 0.03, 0);
    c.rotateZ((i - 1.5) * 0.22);
    c.rotateY(i * 1.7);
    c.translate(Math.cos(i * 2.1) * 0.1, 0, Math.sin(i * 2.1) * 0.1);
    parts.push(c.toNonIndexed());
  }
  return mergeGeometries(parts)!;
}

export function hedge(radius: number): THREE.Group {
  const g = new THREE.Group();
  const n = Math.round((Math.PI * 2 * radius) / 0.9);
  const geo = new THREE.IcosahedronGeometry(0.85, 1);
  const m = new THREE.InstancedMesh(geo, mat(0x3f7f34, 0.9), n * 2);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < n * 2; i++) {
    const t = ((i % n) / n) * Math.PI * 2 + (i >= n ? 0.5 / n : 0);
    const r = radius + 0.4 + (i >= n ? 0.6 : 0);
    o.position.set(Math.cos(t) * r, i >= n ? 1.05 : 0.6, Math.sin(t) * r);
    const s = 0.9 + ((i * 37) % 10) / 30;
    o.scale.set(s, s * (i >= n ? 0.9 : 1), s);
    o.rotation.set(i, i * 0.3, 0);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, col.setHex(0x3f7f34).offsetHSL(0, 0, ((i * 13) % 7) / 70 - 0.04));
  }
  m.receiveShadow = true;
  g.add(m);
  return g;
}

export function tree(seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 7), mat(0x7a5236, 0.9));
  trunk.position.y = 1.1;
  g.add(trunk);
  const greens = [0x4f9a3c, 0x5fae45, 0x3f8a3a, 0x6db04a];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 - i * 0.25, 1), mat(greens[(seed + i) % 4], 0.85));
    s.position.set(Math.sin(seed + i * 2) * 0.4, 2.6 + i * 0.9, Math.cos(seed + i * 2) * 0.4);
    s.castShadow = true;
    g.add(s);
  }
  return g;
}

export function flowerBed(seed: number): THREE.Group {
  const g = new THREE.Group();
  const cols = [0xf6efe2, 0xf2c230, 0xec5fa6, 0xe5483b, 0xb48ee8];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), mat(cols[(seed + i) % cols.length], 0.6));
    const a = i * 2.4 + seed;
    f.position.set(Math.cos(a) * (0.3 + (i % 3) * 0.3), 0.35, Math.sin(a) * (0.3 + (i % 3) * 0.3));
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 4), mat(0x3f7f34));
    st.position.set(f.position.x, 0.17, f.position.z);
    g.add(f, st);
  }
  return g;
}

export function house(): THREE.Group {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 7), mat(0xf3dfc1, 0.8));
  wall.position.y = 2.5;
  wall.castShadow = true;
  g.add(wall);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.2, 3, 4, 1), mat(0xc4573a, 0.7));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1, 0.82);
  roof.position.y = 6.5;
  roof.castShadow = true;
  g.add(roof);
  for (const x of [-3, 3]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.1), mat(0x7fb8d9, 0.2));
    w.position.set(x, 3, 3.52);
    const sh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 0.06), mat(0x3f7f34, 0.7));
    sh.position.set(x, 3, 3.5);
    g.add(sh, w);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.1), mat(0x7a5236));
  door.position.set(0, 1.2, 3.52);
  g.add(door);
  return g;
}
