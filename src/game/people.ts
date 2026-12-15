import * as THREE from "three";
import type { Node } from "../geo/graph.ts";
import type { City } from "../world/city.ts";
import { BODY, paint } from "../world/models.ts";
import { clamp, damp, dist, pick, wrapAngle } from "../util.ts";

const SHIRTS = ["#d94f3d", "#f0b429", "#2f7fc1", "#3a9d6e", "#f4f1ea", "#7b4fa3", "#e8789a", "#24405f", "#b5c26a", "#ef8f4a"];
const TROUSERS = ["#2c3440", "#4a3f35", "#1f2c48", "#6b6f76", "#3a3a3c", "#7a6a55"];
const SKIN = ["#8d5a3b", "#a86e48", "#c68a5e", "#e0ac7e", "#f0c8a0", "#6e4530"];
const HAIR = ["#17120f", "#241a14", "#3a2a1d", "#0f0f12", "#6b6660"];

export type Pose = "stand" | "walk" | "film" | "cheer" | "guard" | "drive";
export interface Person {
  x: number;
  z: number;
  a: number;
  pose: Pose;
  /** Walking rhythm. */
  t: number;
  speed: number;
  /** Bystanders belong to a place; everyone else just walks. */
  post?: { x: number; z: number; guard: boolean; placeId: string };
  /** Walkers keep to the footpath between two points. */
  way?: { bx: number; bz: number };
  saw: boolean;
  shown: boolean;
  scale: number;
  look: [shirt: string, trousers: string, skin: string, hair: string];
}

const V = new THREE.Vector3();
const M = new THREE.Matrix4();
const ROOT = new THREE.Matrix4();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const SIZE = new THREE.Vector3();
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Draws everybody with eight instanced meshes, however many people there are. */
export class People {
  list: Person[] = [];
  group = new THREE.Group();
  private parts: Record<string, THREE.InstancedMesh> = {};

  constructor(
    private city: City,
    readonly max: number,
  ) {
    const make = (name: string, geo: THREE.BufferGeometry) => {
      const im = new THREE.InstancedMesh(geo, paint, max);
      im.castShadow = true;
      im.frustumCulled = false;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
      for (let i = 0; i < max; i++) im.setMatrixAt(i, GONE);
      this.parts[name] = im;
      this.group.add(im);
    };
    for (const [n, g] of [["torso", BODY.torso], ["head", BODY.head], ["hair", BODY.hair], ["armL", BODY.arm], ["armR", BODY.arm], ["legL", BODY.leg], ["legR", BODY.leg], ["phone", BODY.phone]] as const) make(n, g);
  }

  add(p: Partial<Person> & { x: number; z: number }): Person | null {
    if (this.list.length >= this.max) return null;
    const r = Math.random;
    const person: Person = {
      a: r() * 6.28, pose: "stand", t: r() * 10, speed: 1.1 + r() * 0.6, saw: false, shown: true, scale: 0.92 + r() * 0.16,
      look: [pick(SHIRTS, r()), pick(TROUSERS, r()), pick(SKIN, r()), pick(HAIR, r())],
      ...p,
    };
    this.list.push(person);
    this.tint();
    return person;
  }
  remove(p: Person) {
    const i = this.list.indexOf(p);
    if (i < 0) return;
    this.list.splice(i, 1);
    this.tint();
  }

  private tint() {
    const c = new THREE.Color();
    this.list.forEach((p, i) => {
      const [shirt, trousers, skin, hair] = p.look;
      for (const [part, color] of [["torso", shirt], ["armL", shirt], ["armR", shirt], ["legL", trousers], ["legR", trousers], ["head", skin], ["hair", hair]]) this.parts[part].setColorAt(i, c.set(color));
    });
    for (const im of Object.values(this.parts)) if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }

  /** Keeps the footpaths around the player populated with people walking somewhere. */
  /** Whether a spot is in front of the camera: nobody appears or vanishes there. */
  inView: (x: number, z: number) => boolean = () => false;

  stroll(px: number, pz: number, wanted: number) {
    const walkers = this.list.filter((p) => p.way);
    for (const w of walkers) {
      const d = dist(w.x, w.z, px, pz);
      if (d > 200 || (d > 130 && !this.inView(w.x, w.z))) this.remove(w);
    }
    if (this.list.filter((p) => p.way).length >= wanted) return;
    const a = Math.random() * Math.PI * 2;
    const d = 45 + Math.random() * 70;
    const at = this.city.graph.nearest(px + Math.cos(a) * d, pz + Math.sin(a) * d, { r: 40 });
    if (!at || at.edge.len < 12) return;
    const { edge: e } = at;
    const side = Math.random() < 0.5 ? -1 : 1;
    const off = (e.width / 2 + 1.1) * side;
    const nx = (-(e.b.z - e.a.z) / e.len) * off;
    const nz = ((e.b.x - e.a.x) / e.len) * off;
    const to = Math.random() < 0.5 ? e.a : e.b;
    const spot = { x: at.x + nx, z: at.z + nz };
    if (this.city.walls.roofAt(spot.x, spot.z) || this.inView(spot.x, spot.z)) return;
    this.add({ ...spot, pose: "walk", way: { bx: to.x + nx, bz: to.z + nz } });
  }

  update(dt: number, player: { x: number; z: number; speed: number }) {
    for (const p of [...this.list]) {
      p.t += dt * (p.pose === "walk" ? p.speed * 5.2 : 1.6);
      const gap = dist(p.x, p.z, player.x, player.z);
      if (p.way) {
        const d = dist(p.x, p.z, p.way.bx, p.way.bz);
        if (d < 1) {
          let n: Node | undefined;
          let best = 12;
          for (const o of this.city.graph.nodes) {
            const k = dist(o.x, o.z, p.x, p.z);
            if (k < best && o.edges.length > 1) [n, best] = [o, k];
          }
          const e = n && pick(n.edges, Math.random());
          if (!n || !e || e.len < 6) {
            this.remove(p);
            continue;
          }
          const o = e.a === n ? e.b : e.a;
          const off = (e.width / 2 + 1.1) * (Math.random() < 0.5 ? -1 : 1);
          p.way = { bx: o.x - ((o.z - n.z) / e.len) * off, bz: o.z + ((o.x - n.x) / e.len) * off };
        } else {
          const want = Math.atan2(p.way.bx - p.x, p.way.bz - p.z);
          p.a += wrapAngle(want - p.a) * Math.min(1, dt * 6);
          // Hop out of the way of anything fast.
          const hop = gap < 5 && player.speed > 5 ? 4.5 : 0;
          const s = p.speed * (hop ? 2 : 1) * dt;
          p.x += Math.sin(p.a) * s + (hop ? ((p.x - player.x) / (gap || 1)) * hop * dt : 0);
          p.z += Math.cos(p.a) * s + (hop ? ((p.z - player.z) / (gap || 1)) * hop * dt : 0);
          this.city.walls.push(p, 0.3);
        }
      } else if (p.post) {
        const near = gap < (p.post.guard ? 30 : 16);
        const want = near || p.pose === "film" ? Math.atan2(player.x - p.x, player.z - p.z) : p.a;
        p.a += wrapAngle(want - p.a) * Math.min(1, dt * 4);
        if (gap < 3.2 && player.speed > 3) {
          p.x += ((p.x - player.x) / (gap || 1)) * 5 * dt;
          p.z += ((p.z - player.z) / (gap || 1)) * 5 * dt;
        } else {
          p.x = damp(p.x, p.post.x, 0.8, dt);
          p.z = damp(p.z, p.post.z, 0.8, dt);
        }
      }
    }
    this.list.forEach((p, i) => this.place(p, i));
    for (const im of Object.values(this.parts)) {
      im.count = Math.max(1, this.list.length);
      if (!this.list.length) im.setMatrixAt(0, GONE);
      im.instanceMatrix.needsUpdate = true;
    }
  }

  private place(p: Person, i: number) {
    const set = (name: string, m: THREE.Matrix4) => this.parts[name].setMatrixAt(i, m);
    if (!p.shown) {
      for (const n in this.parts) set(n, GONE);
      return;
    }
    const walk = p.pose === "walk";
    const drive = p.pose === "drive";
    const swing = walk ? Math.sin(p.t) * clamp(p.speed * 0.35, 0.3, 0.95) : 0;
    const bob = walk ? Math.abs(Math.cos(p.t)) * 0.05 : p.pose === "cheer" ? Math.abs(Math.sin(p.t * 4)) * 0.16 : Math.sin(p.t) * 0.008;
    ROOT.compose(V.set(p.x, bob + 0.12, p.z), Q.setFromAxisAngle(UP, p.a), SIZE.setScalar(p.scale));
    const limb = (x: number, y: number, rx: number, rz = 0) => M.compose(V.set(x, y, 0), Q.setFromEuler(E.set(rx, 0, rz)), ONE).premultiply(ROOT);
    set("torso", ROOT);
    set("head", ROOT);
    set("hair", ROOT);
    const film = p.pose === "film";
    const cheer = p.pose === "cheer";
    const fold = p.pose === "guard";
    set("armL", limb(0.29, 1.38, cheer ? -2.9 : fold ? -1.1 : drive ? -1.2 : swing, cheer ? 0.25 : fold ? -0.7 : 0.06));
    set("armR", limb(-0.29, 1.38, film ? -1.75 : cheer ? -2.9 : fold ? -1.1 : drive ? -1.2 : -swing, film ? 0.35 : cheer ? -0.25 : fold ? 0.7 : -0.06));
    set("legL", limb(0.12, 0.84, drive ? -1.45 : -swing));
    set("legR", limb(-0.12, 0.84, drive ? -1.45 : swing));
    set("phone", film ? M.compose(V.set(-0.08, 1.5, 0.6), Q.identity(), ONE).premultiply(ROOT) : GONE);
  }
}
