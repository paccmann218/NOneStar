import * as THREE from "three";
import type { City } from "../world/city.ts";
import type { Edge, Node } from "../geo/graph.ts";
import { autoRickshaw, boardVan, car, paint, scooter, starShape } from "../world/models.ts";
import type { Region } from "../world/region.ts";
import { clamp, damp, dist, pick, wrapAngle } from "../util.ts";
import type { Solid } from "./ride.ts";

const COLORS = ["#f4f1ea", "#c9ced3", "#2b2f36", "#b5271f", "#24518c", "#d9d2c0", "#70767d", "#e8e4da", "#3d5a45", "#a3552b"];

interface Mover {
  kind: "car" | "auto" | "scooter";
  slot: number;
  edge: Edge;
  from: Node;
  s: number;
  v: number;
  x: number;
  z: number;
  a: number;
  stun: number;
  r: number;
}

/** Everyday traffic. Each vehicle follows the real road network and keeps to the local side. */
export class Traffic {
  group = new THREE.Group();
  list: Mover[] = [];
  onHonk?: (x: number, z: number) => void;
  private mesh: Record<Mover["kind"], THREE.InstancedMesh>;

  constructor(
    private city: City,
    private region: Region,
    readonly max: number,
  ) {
    const make = (g: THREE.BufferGeometry) => {
      const im = new THREE.InstancedMesh(g, paint, max);
      im.castShadow = true;
      im.frustumCulled = false;
      const c = new THREE.Color();
      for (let i = 0; i < max; i++) {
        im.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
        im.setColorAt(i, c.set("#ffffff"));
      }
      this.group.add(im);
      return im;
    };
    // Indian streets get the black and yellow autos; elsewhere the three-wheelers wear the local colours.
    const three: [string, string] = region.country === "IN" ? ["#23262b", "#f0bd26"] : region.paint;
    this.mesh = { car: make(car()), auto: make(autoRickshaw(...three)), scooter: make(scooter()) };
    const c = new THREE.Color();
    for (let i = 0; i < max; i++) {
      // Where taxis are cars, a quarter of the cars are local taxis.
      const cab = region.ride === "taxi" && Math.random() < 0.25;
      this.mesh.car.setColorAt(i, c.set(cab ? region.paint[0] : pick(COLORS, Math.random())));
      this.mesh.scooter.setColorAt(i, c.set(pick(COLORS, Math.random())));
    }
  }

  private lane(m: { edge: Edge; from: Node; s: number }) {
    const { edge: e, from } = m;
    const to = e.a === from ? e.b : e.a;
    const t = clamp(m.s / e.len, 0, 1);
    const ux = (to.x - from.x) / e.len;
    const uz = (to.z - from.z) / e.len;
    // Facing +z, left is +x: shift by a quarter of the road towards the local side.
    const off = e.width * 0.24 * (this.region.left ? 1 : -1);
    return { x: from.x + (to.x - from.x) * t + uz * off, z: from.z + (to.z - from.z) * t - ux * off, a: Math.atan2(ux, uz), to };
  }

  /** Whether a spot is in front of the camera: nothing appears or vanishes there. */
  inView: (x: number, z: number) => boolean = () => false;

  private spawn(px: number, pz: number, near: number, far: number) {
    const a = Math.random() * Math.PI * 2;
    const d = near + Math.random() * (far - near);
    const at = this.city.graph.nearest(px + Math.cos(a) * d, pz + Math.sin(a) * d, { r: 60, ok: (e) => e.drivable && e.cls !== "service" });
    if (!at || at.edge.len < 10) return;
    const roll = Math.random();
    const kind: Mover["kind"] = this.region.ride === "auto" ? (roll < 0.36 ? "scooter" : roll < 0.6 ? "auto" : "car") : roll < 0.12 ? "scooter" : "car";
    const used = new Set(this.list.filter((m) => m.kind === kind).map((m) => m.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const from = Math.random() < 0.5 ? at.edge.a : at.edge.b;
    const m = { edge: at.edge, from, s: dist(from.x, from.z, at.x, at.z) };
    const p = this.lane(m);
    if (this.inView(p.x, p.z) || this.list.some((o) => dist(o.x, o.z, p.x, p.z) < 9)) return;
    this.list.push({ ...m, kind, slot, v: 5, x: p.x, z: p.z, a: p.a, stun: 0, r: kind === "scooter" ? 0.7 : 1.25 });
  }

  update(dt: number, player: Solid & { speed: number }, wanted: number) {
    this.list = this.list.filter((m) => {
      const d = dist(m.x, m.z, player.x, player.z);
      const keep = d < 230 || (d < 320 && this.inView(m.x, m.z));
      if (!keep) this.mesh[m.kind].setMatrixAt(m.slot, new THREE.Matrix4().makeScale(0, 0, 0));
      return keep;
    });
    if (this.list.length < Math.min(wanted, this.max)) this.spawn(player.x, player.z, this.list.length < 6 ? 30 : 90, 200);

    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const UP = new THREE.Vector3(0, 1, 0);
    const ONE = new THREE.Vector3(1, 1, 1);
    for (const m of this.list) {
      const fx = Math.sin(m.a);
      const fz = Math.cos(m.a);
      let top = /primary|secondary|trunk|motorway/.test(m.edge.cls) ? 11 : m.edge.cls === "tertiary" ? 9 : 6.5;
      const ahead = (x: number, z: number, r: number) => {
        const dx = x - m.x;
        const dz = z - m.z;
        const f = dx * fx + dz * fz;
        return f > 0 && f < 6 + m.v * 0.9 && Math.abs(dx * fz - dz * fx) < r + 0.9 ? f : Infinity;
      };
      let gap = ahead(player.x, player.z, player.r);
      if (gap < 9 && Math.random() < dt * 0.5) this.onHonk?.(m.x, m.z);
      for (const o of this.list) if (o !== m) gap = Math.min(gap, ahead(o.x, o.z, o.r));
      if (gap < Infinity) top = gap < 5 ? 0 : Math.min(top, (gap - 4) * 1.2);
      m.stun = Math.max(0, m.stun - dt);
      m.v = damp(m.v, m.stun ? 0 : top, top < m.v ? 5 : 1.2, dt);
      m.s += m.v * dt;
      let p = this.lane(m);
      if (m.s >= m.edge.len - 0.5) {
        const here = p.to;
        const out = here.edges.filter((e) => e.drivable && e !== m.edge);
        const main = out.filter((e) => e.cls !== "service");
        const next = pick(main.length ? main : out.length ? out : [m.edge], Math.random());
        m.s = 0.5;
        m.from = here;
        m.edge = next;
        p = this.lane(m);
      }
      if (!m.stun) {
        const pull = clamp(m.v * 0.55, 1.4, 7);
        m.x = damp(m.x, p.x, pull, dt);
        m.z = damp(m.z, p.z, pull, dt);
        m.a += wrapAngle(p.a - m.a) * Math.min(1, dt * 5);
      }
      const d = dist(m.x, m.z, player.x, player.z);
      const min = m.r + player.r;
      if (d < min && d > 0) {
        const nx = (m.x - player.x) / d;
        const nz = (m.z - player.z) / d;
        const heavy = m.kind === "scooter" ? 0.85 : 0.55;
        m.x += nx * (min - d) * heavy;
        m.z += nz * (min - d) * heavy;
        player.bump?.(-nx, -nz, (min - d) * (1 - heavy), m.kind === "scooter" ? 0.2 : 0.5);
        if (!m.stun) this.onHonk?.(m.x, m.z);
        m.stun = 2.2;
        m.a += (Math.random() - 0.5) * 0.2;
      }
      M.compose(new THREE.Vector3(m.x, 0.12, m.z), Q.setFromAxisAngle(UP, m.a), ONE);
      this.mesh[m.kind].setMatrixAt(m.slot, M);
    }
    for (const im of Object.values(this.mesh)) im.instanceMatrix.needsUpdate = true;
  }
}

interface Van {
  x: number;
  z: number;
  a: number;
  v: number;
  path: [number, number][];
  think: number;
  mesh: THREE.Group;
  light: THREE.Mesh;
  stuck: number;
  /** Seconds left before it can move again after a bump. */
  stun: number;
}

/** The Review Board. They only want a word, at speed. */
export class Board {
  group = new THREE.Group();
  vans: Van[] = [];
  sees = false;
  nearest = Infinity;
  /** Distance to the closest van that is in a state to grab anyone. */
  grab = Infinity;
  /** Where somebody last had eyes on the player, and how long ago. */
  private last = { x: 0, z: 0, ago: 0 };
  private body = boardVan();
  private star = starShape(0.46);

  constructor(
    private city: City,
    private solids: () => Solid[],
  ) {}

  clear() {
    this.vans = [];
    this.group.clear();
  }

  /** One van, with the roof star that flashes. */
  model() {
    const mesh = new THREE.Group();
    const b = new THREE.Mesh(this.body, paint);
    b.castShadow = true;
    const light = new THREE.Mesh(this.star, new THREE.MeshBasicMaterial({ color: "#ffc21a" }));
    light.position.set(0, 2.24, 0.6);
    mesh.add(b, light);
    return { mesh, light };
  }

  private spawn(px: number, pz: number) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 85 + Math.random() * 50;
      const at = this.city.graph.nearest(px + Math.cos(a) * d, pz + Math.sin(a) * d, { r: 60 });
      if (!at || dist(at.x, at.z, px, pz) < 45) continue;
      const { mesh, light } = this.model();
      this.group.add(mesh);
      this.vans.push({ x: at.x, z: at.z, a: Math.atan2(px - at.x, pz - at.z), v: 4, path: [], think: 0, mesh, light, stuck: 0, stun: 0 });
      return;
    }
  }

  update(dt: number, player: Solid & { speed: number }, stars: number) {
    const wanted = stars ? Math.min(5, 1 + Math.floor(stars * 0.8)) : 0;
    if (this.vans.length < wanted) this.spawn(player.x, player.z);
    while (this.vans.length > wanted) this.group.remove(this.vans.pop()!.mesh);
    if (this.sees || !this.vans.length) this.last = { x: player.x, z: player.z, ago: 0 };
    else this.last.ago += dt;
    this.sees = false;
    this.nearest = this.grab = Infinity;
    for (const v of this.vans) {
      const d = dist(v.x, v.z, player.x, player.z);
      const open = d < 95 && this.city.walls.clear(v.x, v.z, player.x, player.z) === 1;
      if (open) this.sees = true;
      this.nearest = Math.min(this.nearest, d);
      v.stun = Math.max(0, v.stun - dt);
      if (!v.stun) this.grab = Math.min(this.grab, d);
      v.think -= dt;
      if (v.think <= 0) {
        v.think = 0.8 + Math.random() * 0.5;
        if (open && d < 26) v.path = [[player.x, player.z]];
        else if (open || this.last.ago < 2) v.path = this.city.graph.route(v.x, v.z, open ? player.x : this.last.x, open ? player.z : this.last.z).slice(1);
        else if (v.path.length < 2) {
          // Lost them: poke about near the last sighting.
          const a = Math.random() * Math.PI * 2;
          v.path = this.city.graph.route(v.x, v.z, this.last.x + Math.cos(a) * 70, this.last.z + Math.sin(a) * 70).slice(1);
        }
      }
      while (v.path.length > 1 && dist(v.x, v.z, ...v.path[0]) < 5) v.path.shift();
      const [tx, tz] = open && d < 26 ? [player.x, player.z] : (v.path[0] ?? [this.last.x, this.last.z]);
      const turn = wrapAngle(Math.atan2(tx - v.x, tz - v.z) - v.a);
      const top = (10.5 + stars * 0.95) * (Math.abs(turn) > 0.9 ? 0.45 : Math.abs(turn) > 0.4 ? 0.72 : 1);
      v.v = v.stun ? damp(v.v, 0, 5, dt) : damp(v.v, d < 5 && player.speed < 3 ? 0.6 : top, 1.6, dt);
      v.a += v.stun ? 0 : clamp(turn, -1, 1) * dt * 3.4;
      const was = [v.x, v.z] as const;
      v.x += Math.sin(v.a) * v.v * dt;
      v.z += Math.cos(v.a) * v.v * dt;
      if (this.city.walls.push(v, 1.3)) v.v *= 0.9;
      for (const o of this.vans) {
        const k = dist(v.x, v.z, o.x, o.z);
        if (o !== v && k < 3.4 && k > 0) {
          v.x += ((v.x - o.x) / k) * (3.4 - k) * 0.5;
          v.z += ((v.z - o.z) / k) * (3.4 - k) * 0.5;
        }
      }
      for (const s of this.solids()) {
        const k = dist(v.x, v.z, s.x, s.z);
        if (k < s.r + 1.2 && k > 0) {
          v.x += ((v.x - s.x) / k) * (s.r + 1.2 - k);
          v.z += ((v.z - s.z) / k) * (s.r + 1.2 - k);
        }
      }
      const min = 1.5 + player.r;
      if (d < min && d > 0) {
        const nx = (player.x - v.x) / d;
        const nz = (player.z - v.z) / d;
        // A proper knock stalls the van for a moment, which is the player's chance to leave.
        if (!v.stun && player.speed + v.v > 6) v.stun = 2.4;
        const give = v.stun ? 0.75 : 0.45;
        player.bump?.(nx, nz, (min - d) * (1 - give), 0.2);
        v.x -= nx * (min - d) * give;
        v.z -= nz * (min - d) * give;
      }
      // Wedged behind something: come round again from another street.
      v.stuck = dist(v.x, v.z, ...was) < v.v * dt * 0.3 && d > 12 ? v.stuck + dt : 0;
      if (v.stuck > 3 || d > 260) {
        this.vans.splice(this.vans.indexOf(v), 1);
        this.group.remove(v.mesh);
        break;
      }
      v.mesh.position.set(v.x, 0.12, v.z);
      v.mesh.rotation.y = v.a;
      v.light.rotation.y += dt * 5;
      (v.light.material as THREE.MeshBasicMaterial).color.set(Math.sin(performance.now() / 90) > 0 ? "#ffc21a" : "#e0341f");
    }
  }
}
