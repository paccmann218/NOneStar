import * as THREE from "three";
import earcut from "earcut";
import { ringArea, type Area, type Building, type Pt } from "../geo/tiles.ts";
import { RoadGraph, SegmentGrid, project } from "../geo/graph.ts";
import { hash, pick, rng } from "../util.ts";
import { Walls, inside } from "./collide.ts";
import { KIND, SIGN_COLS, SIGN_ROWS, facadeMaterial, glowTexture, packWall, roadMaterial, signAtlas } from "./materials.ts";
import type { Region } from "./region.ts";

const CHUNK = 160;
type Vec3 = [number, number, number];
type Vec4 = [number, number, number, number];

export interface City {
  group: THREE.Group;
  graph: RoadGraph;
  walls: Walls;
  buildings: Building[];
  /** lit: share of windows and lamps that are on. wet: how rainy the road looks. Both 0 to 1. */
  setMood(lit: number, wet: number): void;
}

class Mesher {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private wall: number[] = [];
  private kind: number[] = [];

  vert(x: number, y: number, z: number, n: Vec3, c: THREE.Color, w: Vec4, k: number) {
    this.pos.push(x, y, z);
    this.nor.push(...n);
    this.col.push(c.r, c.g, c.b);
    this.wall.push(...w);
    this.kind.push(k);
  }
  build() {
    return geometry({ position: [this.pos, 3], normal: [this.nor, 3], color: [this.col, 3], aWall: [this.wall, 4], aKind: [this.kind, 1] });
  }
}

function geometry(attrs: Record<string, [number[], number]>) {
  const g = new THREE.BufferGeometry();
  for (const [name, [data, size]] of Object.entries(attrs)) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  return g;
}
const facingUp = (count: number) => Array.from({ length: count * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0));
const sides = (b: Building) => b.ring.map((p, i): [Pt, Pt] => [p, b.ring[(i + 1) % b.ring.length]]);

/** Few buildings carry a mapped height, so storeys come from footprint size and the street they face. */
function giveHeights(buildings: Building[], graph: RoadGraph, seed: number) {
  const rand = rng(seed);
  for (const b of buildings) {
    const r = rand();
    if (b.height > 7) continue;
    const road = graph.nearest(b.cx, b.cz, { r: 60 });
    const busy = road && /primary|secondary|trunk|motorway|tertiary/.test(road.edge.cls);
    let floors = b.area < 40 ? 1 + Math.floor(r * 2) : b.area < 400 ? 2 + Math.floor(r * 3.2) : 3 + Math.floor(r * 4);
    if (busy && b.area > 120) floors += 1 + Math.floor(r * 3);
    if (b.area > 500 && rand() > 0.82) floors += 5 + Math.floor(rand() * 7);
    b.height = floors * 3.2 + 0.9;
  }
}

/** Some cities have hardly any buildings mapped. Line their streets with plausible ones. */
function infill(area: Area, graph: RoadGraph, seed: number) {
  const km2 = (Math.PI * area.radius ** 2) / 1e6;
  if (area.buildings.length / km2 > 1100) return;
  const rand = rng(seed + 9);
  const taken = new SegmentGrid<Building>(20);
  const put = (b: Building) => sides(b).forEach(([p, q]) => taken.add(...p, ...q, b));
  area.buildings.forEach(put);
  const open = [...area.greens, ...area.waters];
  for (const e of graph.edges) {
    if (!e.drivable || e.len < 14) continue;
    const ux = (e.b.x - e.a.x) / e.len;
    const uz = (e.b.z - e.a.z) / e.len;
    for (const side of [-1, 1])
      for (let at = 7; at < e.len - 7; ) {
        const w = 8 + rand() * 9;
        const d = 8 + rand() * 7;
        const off = (e.width / 2 + 3.2 + rand() * 2 + d / 2) * side;
        const cx = e.a.x + ux * (at + w / 2) - uz * off;
        const cz = e.a.z + uz * (at + w / 2) + ux * off;
        at += w + 1 + rand() * 3;
        if (rand() > 0.86 || cx * cx + cz * cz > area.radius ** 2) continue;
        const reach = Math.hypot(w, d) / 2;
        const road = graph.nearest(cx, cz, { r: 40, ok: () => true });
        if (road && road.d < d / 2 + road.edge.width / 2 + 1.2) continue;
        if ([...taken.near(cx, cz, reach)].some((s) => project(cx, cz, s.ax, s.az, s.bx, s.bz).d < reach || inside(cx, cz, s.v.ring))) continue;
        if (open.some((g) => inside(cx, cz, g))) continue;
        const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): Pt => [
          cx + (ux * a * w) / 2 - (uz * b * d) / 2,
          cz + (uz * a * w) / 2 + (ux * b * d) / 2,
        ]);
        if (ringArea(ring) < 0) ring.reverse();
        const b: Building = { ring, height: 0, area: w * d, cx, cz };
        area.buildings.push(b);
        put(b);
      }
  }
}

/** Mapped outlines sometimes sit on the street. Streets win, so the player can always drive. */
function clearStreets(buildings: Building[], graph: RoadGraph) {
  const onRoad = new Set<Building>();
  const grid = new SegmentGrid<Building>(20);
  for (const b of buildings) for (const [p, q] of sides(b)) grid.add(...p, ...q, b);
  for (const e of graph.edges) {
    if (!e.drivable) continue;
    for (let d = 0; d <= e.len; d += 3) {
      const x = e.a.x + ((e.b.x - e.a.x) * d) / e.len;
      const z = e.a.z + ((e.b.z - e.a.z) * d) / e.len;
      for (const s of grid.near(x, z, e.width / 2))
        if (project(x, z, s.ax, s.az, s.bx, s.bz).d < e.width * 0.36 || inside(x, z, s.v.ring)) onRoad.add(s.v);
    }
  }
  return buildings.filter((b) => !onRoad.has(b));
}

/** Roof and ground triangles, all facing up whichever way the outline was drawn. */
function cap(r: Pt[]) {
  const idx = earcut(r.flat());
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [r[idx[i]], r[idx[i + 1]], r[idx[i + 2]]];
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  return idx;
}

/** Parks and water lie a few centimetres up; pushing their depth back as well means the streets always win, even far away. */
function flat(rings: Pt[][], y: number, color: string, back = 1) {
  const pos: number[] = [];
  for (const r of rings) {
    for (const k of cap(r)) pos.push(r[k][0], y, r[k][1]);
  }
  const g = geometry({ position: [pos, 3], normal: [facingUp(pos.length / 3), 3] });
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, polygonOffset: true, polygonOffsetFactor: back, polygonOffsetUnits: back * 2 }));
  m.receiveShadow = true;
  return m;
}

/** A pale footpath strip with tarmac on top, and discs to fill the corners where strips meet. */
function streets(graph: RoadGraph) {
  const pos: number[] = [];
  const lane: number[] = [];
  const layer = (y: number, half: (e: RoadGraph["edges"][0]) => number, tarmac: boolean) => {
    for (const e of graph.edges) {
      const h = half(e);
      if (!h || !e.len) continue;
      const nx = (-(e.b.z - e.a.z) / e.len) * h;
      const nz = ((e.b.x - e.a.x) / e.len) * h;
      const what = tarmac ? 1 + e.width / 100 : 0;
      for (const [n, s, d] of [[e.a, -1, 0], [e.b, 1, e.len], [e.b, -1, e.len], [e.a, -1, 0], [e.a, 1, 0], [e.b, 1, e.len]] as const) {
        pos.push(n.x + nx * s, y + e.width * 0.0015, n.z + nz * s);
        lane.push(h * s, d, e.len, what);
      }
    }
    for (const n of graph.nodes) {
      const e = n.edges.reduce((m, o) => (half(o) > half(m) ? o : m), n.edges[0]);
      const h = e ? half(e) : 0;
      if (!h) continue;
      const SEG = 10;
      for (let i = 0; i < SEG; i++)
        for (const a of [null, i + 1, i]) {
          const t = ((a ?? 0) / SEG) * Math.PI * 2;
          pos.push(n.x + (a === null ? 0 : Math.cos(t) * h), y + e.width * 0.0015 + 0.012, n.z + (a === null ? 0 : Math.sin(t) * h));
          lane.push(0, 0, 0, tarmac ? 1.01 : 0);
        }
    }
  };
  layer(0.06, (e) => (e.cls === "path" ? 1.1 : e.cls === "service" ? e.width / 2 + 0.5 : e.width / 2 + 2.1), false);
  layer(0.11, (e) => (e.cls === "path" ? 0 : e.width / 2), true);
  return geometry({ position: [pos, 3], normal: [facingUp(pos.length / 3), 3], aLane: [lane, 4] });
}

export function buildCity(area: Area, region: Region, quality: "high" | "low"): City {
  const seed = hash(`${area.origin.lat.toFixed(3)},${area.origin.lon.toFixed(3)}`);
  const rand = rng(seed);
  const graph = new RoadGraph(area.roads, area.names);
  infill(area, graph, seed);
  const buildings = clearStreets(area.buildings, graph);
  giveHeights(buildings, graph, seed);
  const walls = new Walls(buildings);
  const group = new THREE.Group();

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(area.radius * 2.4, 48).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: region.ground, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6 }),
  );
  ground.receiveShadow = true;
  group.add(ground, flat(area.greens, 0.03, "#6f9150", 2), flat(area.waters, 0.045, "#3f7f95", 1));

  const roadMat = roadMaterial();
  const roads = new THREE.Mesh(streets(graph), roadMat);
  roads.receiveShadow = true;
  group.add(roads);

  // Buildings: one mesh per map square, so squares behind the camera cost nothing.
  const facade = facadeMaterial();
  const chunks = new Map<string, Mesher>();
  const palette = region.walls.map((c) => new THREE.Color(c));
  const awnings = ["#c8321f", "#12694c", "#1f4e8c", "#e08a1b", "#7b2d5b"].map((x) => new THREE.Color(x));
  const concrete = new THREE.Color("#b9b2a6");
  const c = new THREE.Color();
  const tanks: THREE.Matrix4[] = [];
  const signs = { pos: [] as number[], uv: [] as number[], nor: [] as number[] };

  const addSign = (p: Pt, q: Pt, len: number, nx: number, nz: number) => {
    const n = Math.floor(rand() * SIGN_COLS * SIGN_ROWS);
    const sw = Math.min(len * 0.92, 7.4);
    const sh = sw / 5.12;
    const ux = (q[0] - p[0]) / len;
    const uz = (q[1] - p[1]) / len;
    const u0 = (n % SIGN_COLS) / SIGN_COLS;
    const v0 = 1 - (Math.floor(n / SIGN_COLS) + 1) / SIGN_ROWS;
    for (const [a, t] of [[-1, 0], [-1, 1], [1, 1], [-1, 0], [1, 1], [1, 0]]) {
      signs.pos.push((p[0] + q[0]) / 2 + nx * 0.16 + (ux * a * sw) / 2, 3.05 + t * sh, (p[1] + q[1]) / 2 + nz * 0.16 + (uz * a * sw) / 2);
      signs.uv.push(u0 + (1 - (a + 1) / 2) / SIGN_COLS, v0 + t / SIGN_ROWS);
      signs.nor.push(nx, 0, nz);
    }
  };

  for (const b of buildings) {
    const key = `${Math.floor(b.cx / CHUNK)},${Math.floor(b.cz / CHUNK)}`;
    let m = chunks.get(key);
    if (!m) chunks.set(key, (m = new Mesher()));
    const s = rand();
    const H = b.height;
    const tower = H > 24;
    c.copy(pick(palette, rand())).offsetHSL(0, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06);
    const roof = c.clone().lerp(concrete, 0.65).multiplyScalar(0.92);
    let signed = false;
    for (const [p, q] of sides(b)) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.05) continue;
      const nx = (q[1] - p[1]) / len;
      const nz = -(q[0] - p[0]) / len;
      const mx = (p[0] + q[0]) / 2 + nx * 0.5;
      const mz = (p[1] + q[1]) / 2 + nz * 0.5;
      const street = len > 3.4 ? graph.nearest(mx, mz, { r: 20 }) : undefined;
      const faces = street && (street.x - mx) * nx + (street.z - mz) * nz > 0 && street.d < street.edge.width / 2 + 9;
      const shop = !!faces && s < (/secondary|primary|tertiary|trunk/.test(street.edge.cls) ? 0.85 : 0.42);
      const kind = tower && s > 0.45 ? KIND.tower : shop ? KIND.shop : KIND.home;
      for (const [pt, u, y] of [[p, 0, 0], [p, 0, H], [q, len, H], [p, 0, 0], [q, len, H], [q, len, 0]] as const)
        m.vert(pt[0], y, pt[1], [nx, 0, nz], c, [u, y, s, packWall(len, H)], kind);
      if (!shop || len < 4) continue;
      if (rand() < (signed ? 0.5 : 0.94)) addSign(p, q, len, nx, nz);
      signed = true;
      if (rand() < 0.6) {
        const shade = pick(awnings, rand());
        const at = (pt: Pt, out: number): Pt => [pt[0] + nx * out, pt[1] + nz * out];
        for (const [pt, u, y] of [[at(p, 0), 0, 3], [at(q, 0), len, 3], [at(q, 1.5), len, 2.45], [at(p, 0), 0, 3], [at(q, 1.5), len, 2.45], [at(p, 1.5), 0, 2.45]] as const)
          m.vert(pt[0], y, pt[1], [nx * 0.35, 0.94, nz * 0.35], shade, [u, 0, s, 0], KIND.awning);
      }
    }
    for (const k of cap(b.ring)) m.vert(b.ring[k][0], H, b.ring[k][1], [0, 1, 0], roof, [0, 0, s, 0], KIND.roof);
    if (region.tanks && b.area > 45 && !tower && rand() < 0.5 && inside(b.cx, b.cz, b.ring))
      tanks.push(new THREE.Matrix4().makeScale(1, 0.9 + rand() * 0.4, 1).setPosition(b.cx, H + 0.85, b.cz));
  }
  facade.side = THREE.DoubleSide;
  for (const m of chunks.values()) {
    const mesh = new THREE.Mesh(m.build(), facade);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const atlas = signAtlas(region.signs, seed);
  const signMat = new THREE.MeshLambertMaterial({ map: atlas, emissiveMap: atlas, emissive: "#ffffff", side: THREE.DoubleSide });
  group.add(new THREE.Mesh(geometry({ position: [signs.pos, 3], normal: [signs.nor, 3], uv: [signs.uv, 2] }), signMat));

  /** Repeated things, one instanced mesh per map square: squares behind the camera, or outside the shadow box, cost nothing. */
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = true, colors?: THREE.Color[]) => {
    const squares = new Map<string, number[]>();
    const at = new THREE.Vector3();
    list.forEach((m, i) => {
      at.setFromMatrixPosition(m);
      // Bigger squares than the buildings use: each square is a draw call, and a tree is cheap.
      const key = `${Math.floor(at.x / (CHUNK * 2))},${Math.floor(at.z / (CHUNK * 2))}`;
      const square = squares.get(key);
      if (square) square.push(i);
      else squares.set(key, [i]);
    });
    return [...squares.values()].map((square) => {
      const im = new THREE.InstancedMesh(geo, mat, square.length);
      square.forEach((k, i) => {
        im.setMatrixAt(i, list[k]);
        if (colors) im.setColorAt(i, colors[k]);
      });
      im.castShadow = im.receiveShadow = shadow;
      im.computeBoundingSphere();
      group.add(im);
      return im;
    });
  };
  many(new THREE.CylinderGeometry(0.8, 0.8, 1.7, 10), new THREE.MeshLambertMaterial({ color: "#23262b" }), tanks);

  // Trees and street lamps line the footpaths; parks get a scatter of trees.
  const spots: { x: number; z: number; s: number }[] = [];
  const lamps: { x: number; z: number; a: number }[] = [];
  const free = (x: number, z: number, r: number) => {
    const n = graph.nearest(x, z, { r: 20 });
    return !(n && n.d < n.edge.width / 2 + r) && !walls.roofAt(x, z);
  };
  for (const e of graph.edges) {
    if (!e.drivable || e.cls === "service") continue;
    const ux = (e.b.x - e.a.x) / e.len;
    const uz = (e.b.z - e.a.z) / e.len;
    for (let d = 5 + rand() * 8; d < e.len - 4; d += 11 + rand() * 16) {
      const side = rand() < 0.5 ? -1 : 1;
      const off = (e.width / 2 + 1.7) * side;
      const x = e.a.x + ux * d - uz * off;
      const z = e.a.z + uz * d + ux * off;
      if (!free(x, z, 0.8)) continue;
      if (rand() < 0.62) spots.push({ x, z, s: 0.75 + rand() * 0.7 });
      else lamps.push({ x, z, a: Math.atan2(-ux * side, uz * side) });
    }
  }
  for (const g of area.greens) {
    const xs = g.map((p) => p[0]);
    const zs = g.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    for (let i = Math.min(60, Math.abs(ringArea(g)) / 130); i > 0; i--) {
      const x = x0 + rand() * (x1 - x0);
      const z = z0 + rand() * (z1 - z0);
      if (inside(x, z, g) && free(x, z, 1.5)) spots.push({ x, z, s: 0.9 + rand() * 0.9 });
    }
  }
  const trees = quality === "low" ? spots.filter((_, i) => i % 2 === 0) : spots;
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const place = (x: number, y: number, z: number, angle: number, k = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(UP, angle), new THREE.Vector3(k, k, k));
  many(
    new THREE.CylinderGeometry(0.14, 0.24, 3.4, 6),
    new THREE.MeshLambertMaterial({ color: "#5d4634" }),
    trees.map((t) => place(t.x, 1.7 * t.s, t.z, 0, t.s)),
  );
  const crown = new THREE.IcosahedronGeometry(1.9, 1);
  const cp = crown.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const k = 0.86 + ((hash(`${cp.getX(i).toFixed(2)}${cp.getY(i).toFixed(2)}${cp.getZ(i).toFixed(2)}`) % 100) / 100) * 0.3;
    cp.setXYZ(i, cp.getX(i) * k, cp.getY(i) * k * 0.82, cp.getZ(i) * k);
  }
  crown.computeVertexNormals();
  const leaf = new THREE.MeshLambertMaterial({ flatShading: true });
  const greens = ["#4f7d3a", "#6a9340", "#3f6e42", "#86a045", "#577f35"].map((x) => new THREE.Color(x));
  const shades = trees.map((t) => greens[Math.floor(Math.abs(t.x * 13 + t.z * 7)) % greens.length]);
  for (const [y, k, dx] of [[4.3, 1, 0], [5.6, 0.68, 0.6]])
    many(crown, leaf, trees.map((t) => place(t.x + dx * t.s, y * t.s, t.z, t.x * 7, t.s * k)), true, shades);

  const lampPart = (dx: number, y: number) => lamps.map((l) => place(l.x + Math.cos(l.a) * dx, y, l.z + Math.sin(l.a) * dx, -l.a));
  const steel = new THREE.MeshLambertMaterial({ color: "#4a4f55" });
  many(new THREE.CylinderGeometry(0.06, 0.09, 6, 6), steel, lampPart(0, 3), false);
  many(new THREE.BoxGeometry(1.7, 0.07, 0.07), steel, lampPart(0.8, 6), false);
  const bulb = new THREE.MeshBasicMaterial({ color: "#ffd9a0" });
  many(new THREE.BoxGeometry(0.5, 0.09, 0.2), bulb, lampPart(1.5, 5.94), false);
  const pool = new THREE.MeshBasicMaterial({
    color: "#ffb45e", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, alphaMap: glowTexture(),
  });
  const pools = many(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), pool, lampPart(1.6, 0.17), false);

  return {
    group, graph, walls, buildings,
    setMood(lit, wet) {
      facade.userData.night.value = lit;
      roadMat.userData.wet.value = wet;
      signMat.emissiveIntensity = 0.2 + lit * 0.4;
      pool.opacity = lit * 0.34;
      for (const p of pools) p.visible = lit > 0.05;
      bulb.color.set(lit > 0.1 ? "#ffe2b0" : "#9a9a94");
    },
  };
}
