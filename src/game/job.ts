import * as THREE from "three";
import type { Edge } from "../geo/graph.ts";
import { projector, type Area, type LatLon } from "../geo/tiles.ts";
import { VERBS, type Verb } from "../openui/library.ts";
import type { Contract, Part } from "../openui/live.ts";
import type { City } from "../world/city.ts";
import { barrier, paint } from "../world/models.ts";
import { clamp, dist } from "../util.ts";
import { Beacon, Mess, Puffs, board, propGeometry, tag } from "./fx.ts";
import type { People, Person } from "./people.ts";
import type { Solid } from "./ride.ts";

/** A place the contract can talk about, pinned to a real doorway on a real street. */
export interface Place {
  id: string;
  gid?: string;
  lat: number;
  lon: number;
  /** The doorstep, at the edge of the footpath. */
  x: number;
  z: number;
  /** Points from the street towards the building. */
  nx: number;
  nz: number;
  /** Street centre by the door, and half the width of the road. */
  rx: number;
  rz: number;
  half: number;
  /** Distance from the doorstep to the wall behind it. */
  depth: number;
}

export interface Step {
  verb: Verb;
  text: string;
  place?: Place;
  stash?: string;
  count: number;
}

interface Built {
  sig: string;
  age: number;
  objects: THREE.Object3D[];
  people?: Person[];
  solids?: (Solid & { mesh?: THREE.Object3D; fly?: THREE.Vector3 })[];
  closed?: Edge;
  items?: { mesh: THREE.Mesh; x: number; z: number; taken: boolean }[];
}

const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function pinPlace(city: City, id: string, at: LatLon & { gid?: string }, x: number, z: number): Place | null {
  const road = city.graph.nearest(x, z, { r: 90, ok: (e) => e.drivable && e.len > 5 });
  if (!road) return null;
  let nx = x - road.x;
  let nz = z - road.z;
  const l = Math.hypot(nx, nz);
  const e = road.edge;
  if (l < 1) [nx, nz] = [-(e.b.z - e.a.z) / e.len, (e.b.x - e.a.x) / e.len];
  else [nx, nz] = [nx / l, nz / l];
  const half = e.width / 2;
  const reach = half + 16;
  const clear = city.walls.clear(road.x, road.z, road.x + nx * reach, road.z + nz * reach) * reach;
  const door = Math.min(half + 1.3, Math.max(half * 0.6, clear - 0.8));
  return { id, gid: at.gid, lat: at.lat, lon: at.lon, x: road.x + nx * door, z: road.z + nz * door, nx, nz, rx: road.x, rz: road.z, half, depth: clear - door };
}

/** Without live data, use shops that the open map already knows about. */
export function placesFromMap(city: City, area: Area, spawn: { x: number; z: number }): Place[] {
  const { toLatLon } = projector(area.origin);
  const shops = area.pois.filter((p) => /restaurant|cafe|fast_food|shop|clothing|grocery|bakery|bar|gym|hairdresser|pharmacy|laundry|beer/.test(p.cls));
  const spots = (shops.length > 12 ? shops : city.buildings.filter((b) => b.area > 60).map((b) => ({ x: b.cx, z: b.cz })))
    .map((p) => ({ x: p.x, z: p.z, d: dist(p.x, p.z, spawn.x, spawn.z) }))
    .filter((p) => p.d > 80 && p.d < 330)
    .sort(() => Math.random() - 0.5);
  const out: Place[] = [];
  for (const s of spots) {
    if (out.length === 6) break;
    const p = pinPlace(city, "", toLatLon(s.x, s.z), s.x, s.z);
    if (p && out.every((o) => dist(o.x, o.z, p.x, p.z) > 70)) out.push(p);
  }
  // The target is the far one, so that every job is a short drive.
  out.sort((a, b) => dist(b.x, b.z, spawn.x, spawn.z) - dist(a.x, a.z, spawn.x, spawn.z));
  return out.map((p, i) => ({ ...p, id: `p${i + 1}` }));
}

/**
 * The street's renderer for OpenUI Lang. sync() is called on every change to the live document and
 * makes the world match it, the way a UI framework makes a page match its tree.
 */
export class JobWorld {
  group = new THREE.Group();
  beacon = new Beacon();
  mess = new Mess();
  puffs = new Puffs();
  places = new Map<string, Place>();
  steps: Step[] = [];
  verdicts: { stars: number; text: string }[] = [];
  onSky?: (weather: "clear" | "rain" | "fog") => void;
  onRadio?: (text: string) => void;
  /** Set once play begins. From then on the document may reword the steps, never add or remove any. */
  locked = false;
  private built = new Map<string, Built>();
  private rainOf = { item: "potato", count: 100 };
  private said = "";
  private taken = new Set<string>();

  constructor(
    private city: City,
    private people: People,
    private maxCrowd: number,
  ) {
    this.group.add(this.beacon.group, this.mess.group, this.puffs.points);
  }

  reset(places: Place[]) {
    for (const k of [...this.built.keys()]) this.drop(k);
    this.mess.clear();
    this.beacon.hide();
    this.places = new Map(places.map((p) => [p.id, p]));
    this.steps = [];
    this.locked = false;
    this.verdicts = [];
    this.said = "";
    this.taken.clear();
  }

  get solids(): Solid[] {
    return [...this.built.values()].flatMap((b) => b.solids?.filter((s) => !s.fly) ?? []);
  }

  stash(id?: string) {
    return this.built.get(`Stash:${id}`)?.items ?? [];
  }

  rain(at: Place) {
    this.mess.rain(this.rainOf.item, this.rainOf.count, at.x + at.nx * 0.4, at.z + at.nz * 0.4);
  }

  sync(c: Contract, streaming: boolean) {
    const seen = new Map<string, number>();
    const keep = new Set<string>();
    const verdicts: typeof this.verdicts = [];
    for (const part of c.street) {
      const p = part.props;
      const place = this.places.get(p.placeId);
      if (part.type === "Verdict") {
        if (text(p.text, 200)) verdicts.push({ stars: clamp(Math.round(num(p.stars, 1)), 1, 5), text: text(p.text, 140) });
        continue;
      }
      if (part.type === "Mess") {
        this.rainOf = { item: String(p.item), count: clamp(num(p.count, 100), 30, 200) };
        continue;
      }
      if (part.type === "Sky") {
        const w = String(p.weather);
        if (!streaming || this.said) this.onSky?.(w === "rain" || w === "fog" ? w : "clear");
        continue;
      }
      if (part.type === "Radio") {
        const t = text(p.text, 260);
        if (!streaming && t && t !== this.said) this.onRadio?.((this.said = t));
        continue;
      }
      if (!place) continue;
      const n = seen.get(part.type) ?? 0;
      seen.set(part.type, n + 1);
      const key = part.type === "Stash" ? `Stash:${p.id}` : `${part.type}:${n}`;
      keep.add(key);
      this.make(key, part, place);
    }
    if (verdicts.length) this.verdicts = verdicts;
    for (const k of [...this.built.keys()]) if (!keep.has(k) && !streaming) this.drop(k);
    if (this.locked) {
      for (const step of this.steps) {
        const said = c.steps.filter((s) => s.props.verb === step.verb).at(-1);
        if (said) step.text = text(said.props.text, 90) || step.text;
        if (said && step.verb === "honk") step.count = clamp(Math.round(num(said.props.count, step.count)), 1, 12);
      }
    } else this.steps = this.readSteps(c.steps, streaming);
  }

  /** The model proposes the steps; this makes sure that the result can always be finished. */
  private readSteps(parts: Part[], streaming: boolean): Step[] {
    const target = this.places.get("p1") ?? [...this.places.values()][0];
    const steps: Step[] = [];
    for (const { props: p } of parts) {
      const verb = p.verb as Verb;
      if (!VERBS.includes(verb)) continue;
      const place = this.places.get(p.placeId) ?? target;
      if (verb === "collect" && !this.built.has(`Stash:${p.stashId}`)) continue;
      steps.push({ verb, text: text(p.text, 90) || verb, place: verb === "collect" || verb === "escape" ? undefined : place, stash: p.stashId, count: clamp(Math.round(num(p.count, 5)), 1, 12) });
    }
    if (streaming || !target) return steps;
    if (!steps.some((s) => s.verb === "prank")) {
      const at = steps.findIndex((s) => s.verb === "escape");
      steps.splice(at < 0 ? steps.length : at, 0, { verb: "prank", text: "Deliver justice", place: target, count: 1 });
    }
    if (steps.at(-1)?.verb !== "escape") steps.push({ verb: "escape", text: "Lose the Review Board", count: 1 });
    return steps;
  }

  private drop(key: string) {
    const b = this.built.get(key);
    if (!b) return;
    for (const o of b.objects) {
      this.group.remove(o);
      o.traverse((c) => {
        const m = (c as THREE.Mesh).material;
        for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x !== paint) ((x as THREE.MeshBasicMaterial).map?.dispose(), x.dispose());
      });
    }
    b.people?.forEach((p) => this.people.remove(p));
    if (b.closed) this.city.graph.closed.delete(b.closed);
    this.built.delete(key);
  }

  private make(key: string, part: Part, at: Place) {
    const p = part.props;
    // Along the street, for spreading things out in front of the door.
    const tx = -at.nz;
    const tz = at.nx;
    const face = Math.atan2(-at.nx, -at.nz);

    if (part.type === "Crowd") {
      const want = clamp(Math.round(2 + (num(p.busyness, 30) / 100) * this.maxCrowd), 1, this.maxCrowd);
      let b = this.built.get(key);
      if (b && b.sig !== at.id) {
        this.drop(key);
        b = undefined;
      }
      if (!b) this.built.set(key, (b = { sig: at.id, age: 0, objects: [], people: [] }));
      const list = b.people!;
      while (list.length > want) this.people.remove(list.pop()!);
      for (let tries = 0; list.length < want && tries < 60; tries++) {
        const side = (Math.random() - 0.5) * 2;
        const along = Math.sign(side) * (1.8 + Math.abs(side) * 9);
        const back = (Math.random() - 0.35) * Math.max(1, Math.min(at.depth, 3));
        const spot = { x: at.x + tx * along + at.nx * back, z: at.z + tz * along + at.nz * back };
        this.city.walls.push(spot, 0.4);
        if (list.some((o) => dist(o.x, o.z, spot.x, spot.z) < 0.7)) continue;
        const who = this.people.add({ ...spot, a: face + (Math.random() - 0.5) * 2.4, post: { ...spot, guard: false, placeId: at.id } });
        if (!who) break;
        list.push(who);
      }
      return;
    }

    const sig = JSON.stringify([part.type, at.id, p.sign, p.role, p.count, p.reason, p.item]);
    const old = this.built.get(key);
    if (old?.sig === sig) return;
    // Words arrive a few letters at a time; do not make the sign pop again for each one.
    const age = old ? 1 : 0;
    this.drop(key);
    const b: Built = { sig, age, objects: [] };
    this.built.set(key, b);
    const put = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
      o.position.set(x, y, z);
      o.rotation.y = turn;
      o.userData.size = o.scale.clone();
      if (!age) o.scale.setScalar(0.001);
      this.group.add(o);
      b.objects.push(o);
      return o;
    };

    if (part.type === "Target") {
      const out = clamp(at.depth - 0.35, 0.4, 6);
      const s = new THREE.Group();
      s.add(board(text(p.sign, 24).toUpperCase() || "...", 8.4, 1.5, ["#ffc21a", "#1b1b1e"]));
      for (const k of [-3.4, 3.4]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 8), new THREE.MeshLambertMaterial({ color: "#1b1b1e" }));
        pole.position.set(k, -2.9, -0.05);
        s.add(pole);
      }
      put(s, at.x + at.nx * out, 5.2, at.z + at.nz * out, face);
    } else if (part.type === "Lookout") {
      const n = clamp(Math.round(num(p.count, 1)), 1, 3);
      b.people = [];
      for (let i = 0; i < n; i++) {
        const along = (i - (n - 1) / 2) * 2.2 + 0.6;
        const spot = { x: at.x + tx * along + at.nx * 0.5, z: at.z + tz * along + at.nz * 0.5 };
        this.city.walls.push(spot, 0.4);
        const who = this.people.add({ ...spot, a: face, pose: "guard", scale: 1.12, look: ["#1b1b1e", "#1b1b1e", "#a86e48", "#17120f"], post: { ...spot, guard: true, placeId: at.id } });
        if (who) b.people.push(who);
      }
      put(tag(text(p.role, 26).toUpperCase() || "LOOKOUT", "#e0341f", "#fff6ee"), at.x + tx * 0.6 + at.nx * 0.5, 2.75, at.z + tz * 0.6 + at.nz * 0.5);
    } else if (part.type === "Blockade") {
      // Across the road on one side of the door; the footpath stays open for anyone brave.
      b.solids = [];
      const cx = at.rx + tx * 19;
      const cz = at.rz + tz * 19;
      const count = Math.max(2, Math.round((at.half * 2) / 2.3));
      const geo = barrier();
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 2.3;
        const [x, z] = [cx + at.nx * off, cz + at.nz * off];
        const m = new THREE.Mesh(geo, paint);
        m.castShadow = true;
        put(m, x, 0.12, z, Math.atan2(tx, tz));
        b.solids.push({ x, z, r: 1.1, mesh: m });
      }
      b.closed = this.city.graph.nearest(cx, cz, { r: 12 })?.edge;
      if (b.closed) this.city.graph.closed.add(b.closed);
      put(board(text(p.reason, 30).toUpperCase() || "CLOSED", 5, 0.8, ["#e0341f", "#fff6ee"]), cx, 1.9, cz, Math.atan2(tx, tz));
    } else if (part.type === "Stash") {
      const n = clamp(Math.round(num(p.count, 3)), 1, 6);
      b.items = [];
      for (let i = 0; i < n; i++) {
        const along = (i - (n - 1) / 2) * 3.1;
        const back = -1.4 - (i % 2) * 1.6;
        const [x, z] = [at.x + tx * along + at.nx * back, at.z + tz * along + at.nz * back];
        const m = new THREE.Mesh(propGeometry(String(p.item)), paint);
        m.castShadow = true;
        m.scale.setScalar(2.1);
        put(m, x, 0.35, z);
        const gone = this.taken.has(`${p.id}/${i}`);
        m.visible = !gone;
        b.items.push({ mesh: m, x, z, taken: gone });
      }
    }
  }

  /** Barriers are only plywood. Anything quick enough goes straight through. */
  smash(x: number, z: number, vx: number, vz: number) {
    let hit = 0;
    if (Math.hypot(vx, vz) < 8.5) return hit;
    for (const b of this.built.values())
      for (const s of b.solids ?? []) {
        if (s.fly || dist(s.x, s.z, x, z) > s.r + 1.5) continue;
        s.fly = new THREE.Vector3(vx * 0.8 + (Math.random() - 0.5) * 4, 5 + Math.random() * 3, vz * 0.8 + (Math.random() - 0.5) * 4);
        this.puffs.burst(s.x, 1, s.z, "#fbf6e9", 8);
        if (b.closed) this.city.graph.closed.delete(b.closed);
        hit++;
      }
    return hit;
  }

  /** Picks up whatever the player touches. Returns how many. */
  collect(x: number, z: number, reach: number) {
    let got = 0;
    for (const [key, b] of this.built)
      b.items?.forEach((it, i) => {
        if (it.taken || dist(it.x, it.z, x, z) > reach) return;
        it.taken = true;
        it.mesh.visible = false;
        this.taken.add(`${key.slice(6)}/${i}`);
        this.puffs.burst(it.x, 0.8, it.z, "#ffc21a", 12);
        got++;
      });
    return got;
  }

  update(dt: number, t: number, player: { x: number; z: number }) {
    for (const b of this.built.values()) {
      if (b.age < 1) {
        b.age = Math.min(1, b.age + dt * 2.4);
        const k = 1 + 2.7 * (b.age - 1) ** 3 + 1.7 * (b.age - 1) ** 2;
        for (const o of b.objects) o.scale.copy(o.userData.size).multiplyScalar(Math.max(0.001, k));
      }
      for (const s of b.solids ?? []) {
        if (!s.fly || !s.mesh || s.mesh.position.y < -2) continue;
        s.fly.y -= 14 * dt;
        s.mesh.position.addScaledVector(s.fly, dt);
        s.mesh.rotation.x += dt * 7;
        s.mesh.rotation.z += dt * 4;
      }
      b.items?.forEach((it, i) => {
        it.mesh.rotation.y = t * 1.6 + i;
        it.mesh.position.y = 0.4 + Math.sin(t * 2.6 + i) * 0.14;
      });
    }
    this.beacon.update(t, player);
    this.puffs.update(dt);
  }
}
