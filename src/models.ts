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
  anim: (t: number, dt: number, out: boolean) => void;
  hover: number; // altezza da terra per chi vola
};

const rb = (w: number, h: number, d: number, r: number, c: number, rough = 0.45) => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat(c, rough));
  m.castShadow = true;
  return m;
};
const sph = (r: number, c: number, rough = 0.45, seg = 16) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), mat(c, rough));
  m.castShadow = true;
  return m;
};
const cyl = (r0: number, r1: number, h: number, c: number, seg = 12) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat(c, 0.5));
  m.castShadow = true;
  return m;
};
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => (o.position.set(x, y, z), o);

function eyes(g: THREE.Object3D, x: number, y: number, dz: number, r = 0.15) {
  for (const s of [-1, 1]) {
    const w = at(sph(r, 0xffffff, 0.2), x, y, s * dz);
    w.scale.set(0.6, 1, 1);
    g.add(w, at(sph(r * 0.5, 0x1c1c24, 0.3, 12), x + r * 0.55, y + 0.01, s * dz), at(sph(r * 0.17, 0xffffff, 0.1, 8), x + r * 0.85, y + r * 0.35, s * dz + 0.03));
  }
}

const chrome = new THREE.MeshStandardMaterial({ color: 0xf2f5fa, metalness: 0.4, roughness: 0.15, emissive: 0x404858, emissiveIntensity: 0.4 });
function wheelSet(root: THREE.Group, pos: [number, number, number][], tire = 0x2b2b33, hubC = 0xfffaf0): THREE.Mesh[] {
  return pos.map(([x, z, r]) => {
    const g = new THREE.CylinderGeometry(r, r, r * 0.7, 16);
    g.rotateX(Math.PI / 2);
    const w = new THREE.Mesh(g, mat(tire, 0.8));
    w.castShadow = true;
    w.position.set(x, r, z);
    // cerchione cromato con razze: si vede girare
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, r * 0.74, 14).rotateX(Math.PI / 2), chrome);
    w.add(hub);
    for (let k = 0; k < 3; k++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 1.05, r * 0.16, r * 0.78), mat(hubC, 0.3));
      sp.rotation.z = (k / 3) * Math.PI;
      w.add(sp);
    }
    root.add(w);
    return w;
  });
}
const four = (x: number, z: number, r: number): [number, number, number][] => [
  [x, z, r],
  [x, -z, r],
  [-x, z, r],
  [-x, -z, r],
];

// Davanti = +x locale.
export function makeMower(kind: string): MowerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  let wheels: THREE.Mesh[] = [];
  let hover = 0;
  let anim: MowerModel["anim"] = () => {};
  const add = (...o: THREE.Object3D[]) => body.add(...o);

  switch (kind) {
    case "nano": {
      // il nanetto d'oro del giardino, seduto su un pianale tutto d'oro
      const gold = new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.35, roughness: 0.25, emissive: 0x8a5a00, emissiveIntensity: 0.55 });
      const G = <T extends THREE.Mesh>(m: T) => ((m.material = gold), m);
      add(at(G(rb(1.0, 0.24, 0.8, 0.1, 0xffc93a)), 0, 0.42, 0));
      const gn = new THREE.Group();
      gn.position.set(-0.08, 0.54, 0);
      add(gn);
      gn.add(at(G(cyl(0.14, 0.34, 0.56, 0xffc93a)), 0, 0.28, 0));
      gn.add(at(sph(0.2, 0xf4c9a0, 0.4), 0, 0.72, 0));
      gn.add(at(sph(0.07, 0xf29a88, 0.4, 10), 0.2, 0.69, 0));
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.38, 12), mat(0xfffaf0, 0.9));
      beard.rotation.z = Math.PI;
      gn.add(at(beard, 0.1, 0.5, 0));
      eyes(gn, 0.15, 0.78, 0.08, 0.07);
      const hat = at(G(new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.62, 14), gold)), 0, 1.08, 0);
      hat.castShadow = true;
      gn.add(hat);
      const pom = at(sph(0.06, 0xffffff, 0.3, 10), 0, 0.33, 0);
      hat.add(pom);
      wheels = wheelSet(root, four(0.36, 0.42, 0.2), 0x2b2b33, 0xffc93a);
      anim = (t) => {
        hat.rotation.z = Math.sin(t * 6) * 0.14;
      };
      break;
    }
    case "trattore": {
      add(at(rb(0.85, 0.42, 0.62, 0.14, 0xf28a1e), 0.28, 0.55, 0)); // cofano
      add(at(rb(0.5, 0.2, 0.8, 0.08, 0xf28a1e), -0.35, 0.5, 0)); // pedana
      add(at(rb(0.34, 0.12, 0.42, 0.06, 0x2b2b33, 0.8), -0.38, 0.72, 0)); // sedile
      add(at(rb(0.08, 0.36, 0.42, 0.04, 0x2b2b33, 0.8), -0.55, 0.92, 0));
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 20), mat(0x2b2b33));
      wheel.rotation.set(0, Math.PI / 2, 0);
      wheel.rotateX(-0.6);
      add(at(wheel, -0.1, 0.98, 0), at(cyl(0.02, 0.02, 0.35, 0x2b2b33), -0.05, 0.82, 0));
      add(at(rb(0.06, 0.16, 0.5, 0.03, 0xfffaf0), 0.72, 0.6, 0)); // griglia
      const pipe = at(cyl(0.05, 0.05, 0.5, 0x8a8f98), 0.45, 0.95, 0.18);
      add(pipe);
      eyes(body, 0.6, 0.72, 0.17, 0.12);
      wheels = [...wheelSet(root, [[-0.4, 0.5, 0.38], [-0.4, -0.5, 0.38]]), ...wheelSet(root, four(0.45, 0.42, 0.2).slice(0, 2))];
      anim = (t) => {
        pipe.scale.y = 1 + Math.sin(t * 30) * 0.05;
      };
      break;
    }
    case "ape": {
      hover = 0.55;
      const b = at(sph(0.5, 0xf2c230, 0.35, 24), 0, 0.5, 0);
      b.scale.set(1.25, 0.95, 0.95);
      add(b);
      for (const x of [-0.25, 0.1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.07, 10, 28), mat(0x2b2b33, 0.5));
        ring.rotation.y = Math.PI / 2;
        ring.position.set(x, 0.5, 0);
        ring.scale.set(1, 0.95, 1);
        add(ring);
      }
      add(at(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 10).rotateZ(Math.PI / 2), mat(0x2b2b33)), -0.72, 0.48, 0));
      eyes(body, 0.5, 0.62, 0.17, 0.14);
      const wings: THREE.Mesh[] = [];
      for (const s of [-1, 1]) {
        const w = sph(0.32, 0xffffff, 0.1, 16);
        (w.material as THREE.MeshStandardMaterial) = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, roughness: 0.1 });
        w.geometry = w.geometry.clone().scale(1, 0.12, 0.6).translate(0, 0, s * 0.3);
        w.position.set(-0.05, 0.92, s * 0.15);
        add(w);
        wings.push(w);
        const ant = at(cyl(0.015, 0.015, 0.35, 0x2b2b33, 6), 0.45, 0.98, s * 0.12);
        ant.rotation.set(s * 0.4, 0, -0.5);
        add(ant, at(sph(0.05, 0x2b2b33, 0.4, 8), 0.55, 1.13, s * 0.19));
      }
      anim = (t) => {
        wings[0].rotation.x = -0.3 + Math.sin(t * 60) * 0.5;
        wings[1].rotation.x = 0.3 - Math.sin(t * 60) * 0.5;
        body.position.y = Math.sin(t * 5) * 0.08;
      };
      break;
    }
    case "squalo": {
      hover = 0.1;
      const b = at(sph(0.5, 0x5b7fa3, 0.35, 24), 0, 0.45, 0);
      b.scale.set(1.5, 0.8, 0.85);
      add(b);
      const belly = at(sph(0.42, 0xf6efe2, 0.4, 20), 0.1, 0.34, 0);
      belly.scale.set(1.5, 0.6, 0.8);
      add(belly);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 3), mat(0x4a6e92, 0.4));
      fin.scale.set(1, 1, 0.25);
      fin.rotation.z = -0.35;
      add(at(fin, -0.05, 0.98, 0));
      const tail = new THREE.Group();
      const tf = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 3), mat(0x4a6e92, 0.4));
      tf.scale.set(1, 1, 0.25);
      tf.rotation.z = Math.PI / 2;
      tail.add(at(tf, -0.2, 0, 0));
      tail.position.set(-0.7, 0.48, 0);
      add(tail);
      const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 16, Math.PI), mat(0x7a2a2a));
      mouth.rotation.set(Math.PI / 2, 0, Math.PI / 2 + Math.PI);
      mouth.scale.set(1, 1, 0.6);
      add(at(mouth, 0.62, 0.32, 0));
      for (let i = 0; i < 5; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 4), mat(0xffffff, 0.2));
        tooth.rotation.z = Math.PI;
        add(at(tooth, 0.68 - Math.abs(i - 2) * 0.03, 0.33, (i - 2) * 0.06));
      }
      eyes(body, 0.55, 0.6, 0.22, 0.13);
      anim = (t) => {
        tail.rotation.y = Math.sin(t * 9) * 0.5;
        body.rotation.y = Math.sin(t * 9 + 1) * 0.08;
      };
      break;
    }
    case "spazzaneve": {
      add(at(rb(0.95, 0.5, 0.8, 0.15, 0xfffaf0), -0.05, 0.55, 0));
      add(at(rb(0.5, 0.36, 0.72, 0.12, 0x9fd8f0, 0.2), -0.12, 0.95, 0)); // cabina vetro
      const plow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 1.15, 16, 1, true, -0.7, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xf28a1e, roughness: 0.5, side: THREE.DoubleSide }),
      );
      plow.rotation.x = Math.PI / 2;
      plow.castShadow = true;
      add(at(plow, 0.28, 0.42, 0));
      const beacon = at(sph(0.1, 0xff6a2a, 0.2, 12), -0.1, 1.2, 0);
      (beacon.material as THREE.MeshStandardMaterial) = new THREE.MeshStandardMaterial({ color: 0xff6a2a, emissive: 0xff4a00, emissiveIntensity: 1 });
      add(beacon);
      eyes(body, 0.12, 1.0, 0.18, 0.12);
      wheels = wheelSet(root, four(0.32, 0.45, 0.22), 0x2b2b33, 0x9fd8f0);
      anim = (t) => {
        (beacon.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.sin(t * 12) > 0 ? 2.5 : 0.2;
      };
      break;
    }
    case "ufo": {
      hover = 0.9;
      const disc = at(sph(0.7, 0xc8ccd6, 0.2, 28), 0, 0.5, 0);
      disc.scale.set(1, 0.28, 1);
      (disc.material as THREE.MeshStandardMaterial) = new THREE.MeshStandardMaterial({ color: 0xd8dce6, metalness: 0.35, roughness: 0.25 });
      add(disc);
      const dome = at(sph(0.36, 0x8a52d6, 0.1, 20), 0, 0.62, 0);
      (dome.material as THREE.MeshStandardMaterial) = new THREE.MeshStandardMaterial({ color: 0xb48ee8, transparent: true, opacity: 0.75, roughness: 0.05 });
      dome.scale.y = 0.8;
      add(dome);
      // alieno dentro
      const alien = at(sph(0.17, 0x9dff7a, 0.4, 14), 0.02, 0.68, 0);
      add(alien);
      eyes(body, 0.12, 0.72, 0.07, 0.07);
      const lights: THREE.Mesh[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe95f, emissiveIntensity: 1 }));
        l.position.set(Math.cos(a) * 0.66, 0.48, Math.sin(a) * 0.66);
        add(l);
        lights.push(l);
      }
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 1.3, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xc9ffb0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      );
      beam.position.y = 0.65;
      root.add(beam);
      anim = (t, _dt, out) => {
        lights.forEach((l, i) => ((l.material as THREE.MeshStandardMaterial).emissiveIntensity = (Math.floor(t * 8) + i) % 4 === 0 ? 3 : 0.3));
        body.rotation.y = t * 2;
        body.position.y = Math.sin(t * 3) * 0.08;
        beam.visible = out;
        (beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 20) * 0.05;
      };
      break;
    }
    case "unicorno": {
      add(at(rb(1.0, 0.5, 0.55, 0.22, 0xffffff, 0.35), -0.05, 0.6, 0));
      const neck = at(rb(0.3, 0.55, 0.3, 0.12, 0xffffff, 0.35), 0.4, 0.95, 0);
      neck.rotation.z = -0.35;
      add(neck);
      add(at(rb(0.5, 0.3, 0.32, 0.13, 0xffffff, 0.35), 0.6, 1.2, 0)); // testa
      add(at(rb(0.16, 0.18, 0.26, 0.07, 0xffc2dc, 0.4), 0.85, 1.14, 0)); // muso
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 10), new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.5, roughness: 0.25 }));
      horn.rotation.z = -0.5;
      add(at(horn, 0.72, 1.5, 0));
      const mane = [0xff5f7a, 0xffa94d, 0xffe066, 0x7fe07a, 0x7fd8ff, 0xb48ee8];
      mane.forEach((c, i) => add(at(rb(0.14, 0.14, 0.14, 0.06, c, 0.4), 0.48 - i * 0.13, 1.33 - i * 0.1, 0)));
      mane.forEach((c, i) => add(at(rb(0.11, 0.11, 0.11, 0.05, c, 0.4), -0.58 - (i % 3) * 0.04, 0.78 - i * 0.07, (i % 2) * 0.06 - 0.03)));
      eyes(body, 0.72, 1.26, 0.13, 0.08);
      wheels = wheelSet(root, four(0.33, 0.33, 0.2), 0xec5fa6, 0xffe066);
      anim = (t) => {
        body.rotation.z = Math.sin(t * 10) * 0.05;
        body.position.y = Math.abs(Math.sin(t * 10)) * 0.06;
      };
      break;
    }
    case "drago": {
      add(at(rb(1.0, 0.5, 0.7, 0.2, 0x3a2a2e, 0.6), -0.05, 0.55, 0));
      add(at(rb(0.7, 0.2, 0.5, 0.08, 0xff8a3a, 0.5), 0.0, 0.38, 0)); // pancia
      const head = new THREE.Group();
      head.add(at(rb(0.5, 0.36, 0.48, 0.14, 0x3a2a2e, 0.6), 0, 0, 0), at(rb(0.3, 0.2, 0.36, 0.08, 0x3a2a2e, 0.6), 0.3, -0.06, 0));
      for (const s of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 8), mat(0xfff0d0, 0.4));
        h.rotation.set(s * 0.3, 0, 0.9);
        head.add(at(h, -0.2, 0.24, s * 0.15));
        head.add(at(sph(0.03, 0xff7a1a, 0.4, 6), 0.46, -0.02, s * 0.08));
      }
      eyes(head, 0.18, 0.1, 0.14, 0.09);
      head.position.set(0.55, 0.95, 0);
      add(head);
      const wings: THREE.Mesh[] = [];
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.55, 3), mat(0xff8a3a, 0.5));
        w.scale.set(1, 1, 0.15);
        w.rotation.set(s * 1.2, 0, 0);
        add(at(w, -0.15, 0.9, s * 0.4));
        wings.push(w);
      }
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 4), mat(0xff8a3a, 0.5));
        add(at(sp, 0.25 - i * 0.22, 0.86, 0));
      }
      const tail = at(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 8), mat(0x3a2a2e, 0.6)), -0.75, 0.5, 0);
      tail.rotation.z = Math.PI / 2 + 0.3;
      add(tail);
      wheels = wheelSet(root, four(0.33, 0.4, 0.2), 0x1c1c24, 0xff8a3a);
      anim = (t) => {
        wings[0].rotation.x = 1.2 + Math.sin(t * 8) * 0.35;
        wings[1].rotation.x = -1.2 - Math.sin(t * 8) * 0.35;
        head.rotation.z = Math.sin(t * 4) * 0.08;
        tail.rotation.y = Math.sin(t * 6) * 0.4;
      };
      break;
    }
    case "mucca": {
      add(at(rb(1.1, 0.55, 0.7, 0.2, 0xffffff, 0.5), -0.05, 0.6, 0));
      for (const [x, y, z, r] of [
        [0.1, 0.88, 0.1, 0.16],
        [-0.35, 0.75, -0.3, 0.14],
        [-0.3, 0.62, 0.34, 0.13],
        [0.3, 0.55, -0.34, 0.11],
      ]) {
        const sp = at(sph(r, 0x1c1c24, 0.5, 12), x, y, z);
        sp.scale.set(1.4, 0.35, 1.2);
        add(sp);
      }
      add(at(rb(0.38, 0.36, 0.5, 0.14, 0xffffff, 0.5), 0.6, 0.92, 0));
      add(at(rb(0.2, 0.22, 0.46, 0.09, 0xffb3c1, 0.5), 0.8, 0.84, 0));
      for (const s of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 8), mat(0xfff0d0, 0.4));
        h.rotation.x = s * -0.8;
        add(at(h, 0.55, 1.16, s * 0.24));
        add(at(sph(0.025, 0x7a3a3a, 0.4, 6), 0.9, 0.86, s * 0.08));
      }
      const bell = at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.6, roughness: 0.3 })), 0.62, 0.64, 0);
      add(bell);
      eyes(body, 0.76, 1.02, 0.14, 0.09);
      const tail = at(cyl(0.02, 0.02, 0.4, 0x1c1c24, 6), -0.66, 0.6, 0);
      add(tail);
      wheels = wheelSet(root, four(0.36, 0.38, 0.2));
      anim = (t) => {
        tail.rotation.x = Math.sin(t * 5) * 0.5;
        bell.rotation.x = Math.sin(t * 8) * 0.4;
      };
      break;
    }
    case "zen": {
      add(at(rb(0.9, 0.3, 0.7, 0.08, 0xa8683a, 0.8), 0, 0.42, 0)); // carretto di legno
      add(at(cyl(0.18, 0.22, 0.3, 0xb7b0a2, 8), 0.1, 0.72, 0)); // lanterna di pietra
      add(at(rb(0.36, 0.22, 0.36, 0.04, 0xfff2c0, 0.3), 0.1, 0.95, 0));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.2, 4), mat(0x8a8478, 0.8));
      roof.rotation.y = Math.PI / 4;
      add(at(roof, 0.1, 1.16, 0));
      const bonsai = at(sph(0.15, 0x4f9a3c, 0.8, 10), -0.3, 0.75, 0.15);
      add(bonsai, at(cyl(0.03, 0.04, 0.2, 0x7a5236, 6), -0.3, 0.62, 0.15));
      const rake = new THREE.Group();
      rake.add(at(rb(0.06, 0.06, 0.9, 0.02, 0x7a5236, 0.8), 0, 0, 0));
      for (let i = 0; i < 7; i++) rake.add(at(cyl(0.015, 0.015, 0.16, 0x7a5236, 5), 0, -0.08, -0.39 + i * 0.13));
      rake.position.set(-0.6, 0.12, 0);
      add(rake, at(rb(0.3, 0.04, 0.04, 0.01, 0x7a5236), -0.45, 0.2, 0));
      eyes(body, 0.47, 0.5, 0.18, 0.1);
      wheels = wheelSet(root, [[0.2, 0.42, 0.22], [0.2, -0.42, 0.22]], 0x7a5236, 0xe0c08c);
      anim = (t) => {
        rake.position.z = Math.sin(t * 3) * 0.05;
      };
      break;
    }
    case "disco": {
      add(at(rb(1.0, 0.36, 0.8, 0.14, 0x2e3b6b, 0.3), 0, 0.42, 0));
      const ball = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.38, 1),
        new THREE.MeshStandardMaterial({ color: 0xe8ecf4, metalness: 0.15, roughness: 0.15, flatShading: true, emissive: 0x6a7090, emissiveIntensity: 0.6 }),
      );
      ball.castShadow = true;
      ball.position.set(0, 1.0, 0);
      add(ball, at(cyl(0.02, 0.02, 0.25, 0x8a8f98, 6), 0, 0.7, 0));
      const leds: THREE.Mesh[] = [];
      const ledCols = [0xff5fd2, 0x5ff2ff, 0xffe95f, 0x7fff7a];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: ledCols[i % 4], emissiveIntensity: 2 }));
        l.position.set(Math.cos(a) * 0.5, 0.48, Math.sin(a) * 0.42);
        add(l);
        leds.push(l);
      }
      eyes(body, 0.5, 0.5, 0.18, 0.1);
      wheels = wheelSet(root, four(0.33, 0.42, 0.18), 0x1c1c24, 0xff5fd2);
      anim = (t) => {
        ball.rotation.y = t * 2.5;
        const beat = Math.floor(t * (140 / 60) * 2);
        leds.forEach((l, i) => ((l.material as THREE.MeshStandardMaterial).emissiveIntensity = (beat + i) % 3 === 0 ? 3 : 0.4));
        body.position.y = Math.abs(Math.sin(t * Math.PI * (140 / 60))) * 0.07;
      };
      break;
    }
    case "lumaca": {
      const foot = at(rb(1.25, 0.2, 0.5, 0.1, 0xf3d9c8, 0.3), 0, 0.12, 0);
      add(foot);
      const head = at(rb(0.32, 0.36, 0.36, 0.15, 0xf3d9c8, 0.3), 0.5, 0.35, 0);
      add(head);
      for (const s of [-1, 1]) {
        const st = at(cyl(0.025, 0.03, 0.4, 0xf3d9c8, 6), 0.58, 0.68, s * 0.1);
        st.rotation.x = s * -0.25;
        add(st);
        const e = at(sph(0.08, 0xffffff, 0.2, 10), 0.6, 0.9, s * 0.15);
        add(e, at(sph(0.04, 0x1c1c24, 0.3, 8), 0.66, 0.9, s * 0.15));
      }
      const shell = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const r = 0.42 - i * 0.09;
        const tor = new THREE.Mesh(new THREE.TorusGeometry(r, 0.13 - i * 0.02, 12, 28), mat(i % 2 ? 0xb48ee8 : 0x8a52d6, 0.3));
        tor.position.z = (i - 1.5) * 0.04;
        tor.castShadow = true;
        shell.add(tor);
      }
      shell.add(at(sph(0.1, 0xb48ee8, 0.3, 10), 0, 0, 0.1));
      shell.rotation.y = Math.PI / 2;
      shell.rotateZ(0.3);
      shell.position.set(-0.15, 0.68, 0);
      shell.scale.set(1, 1, 1.4);
      add(shell);
      anim = (t) => {
        foot.scale.x = 1 + Math.sin(t * 6) * 0.06;
        shell.position.y = 0.68 + Math.sin(t * 6) * 0.03;
      };
      break;
    }
    default: {
      // robottino
      add(at(rb(1.25, 0.5, 0.95, 0.2, 0xe5483b, 0.4), 0, 0.42, 0));
      add(at(rb(0.8, 0.26, 0.72, 0.12, 0xfffaf0, 0.35), -0.08, 0.72, 0));
      add(at(rb(0.16, 0.18, 0.98, 0.07, 0x2b2b33, 0.7), 0.66, 0.3, 0));
      eyes(body, 0.6, 0.56, 0.2);
      add(at(cyl(0.025, 0.025, 0.7, 0x2b2b33, 6), -0.45, 1.05, 0.25));
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.03), mat(0xc23a2e, 0.5));
      flag.geometry.translate(-0.15, 0, 0);
      flag.castShadow = true;
      add(at(flag, -0.46, 1.3, 0.25), at(sph(0.06, 0xfffaf0, 0.4, 10), -0.45, 1.42, 0.25));
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.1), mat(0xd8dde4, 0.3));
      blade.position.y = 0.13;
      root.add(blade);
      wheels = wheelSet(root, four(0.38, 0.5, 0.22));
      anim = (t, dt) => {
        flag.rotation.y = Math.sin(t * 9) * 0.4 + 0.3;
        blade.rotation.y += dt * 40;
      };
    }
  }
  if (hover) {
    // ombra finta a terra per chi vola
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.06;
    root.add(sh);
    // alza tutto il corpo: le animazioni muovono `body`, il gruppo dentro tiene l'altezza
    const wrap = new THREE.Group();
    body.children.slice().forEach((c) => wrap.add(c));
    wrap.position.y = hover;
    body.add(wrap);
  }
  return { root, body, wheels, anim, hover };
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
