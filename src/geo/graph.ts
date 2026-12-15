import type { Pt, RoadLine, RoadName } from "./tiles.ts";
import { dist } from "../util.ts";

export interface Node {
  id: number;
  x: number;
  z: number;
  edges: Edge[];
}
export interface Edge {
  id: number;
  a: Node;
  b: Node;
  len: number;
  width: number;
  cls: string;
  drivable: boolean;
}

/** Buckets segments by map square so "what is near here" stays fast. */
export class SegmentGrid<T> {
  private cells = new Map<number, { ax: number; az: number; bx: number; bz: number; v: T }[]>();
  constructor(private size = 24) {}
  private key(ix: number, iz: number) {
    return (ix + 4096) * 8192 + (iz + 4096);
  }
  add(ax: number, az: number, bx: number, bz: number, v: T) {
    const s = this.size;
    const item = { ax, az, bx, bz, v };
    for (let ix = Math.floor(Math.min(ax, bx) / s); ix <= Math.floor(Math.max(ax, bx) / s); ix++)
      for (let iz = Math.floor(Math.min(az, bz) / s); iz <= Math.floor(Math.max(az, bz) / s); iz++) {
        const k = this.key(ix, iz);
        const c = this.cells.get(k);
        if (c) c.push(item);
        else this.cells.set(k, [item]);
      }
  }
  *near(x: number, z: number, r: number) {
    const s = this.size;
    const seen = new Set();
    for (let ix = Math.floor((x - r) / s); ix <= Math.floor((x + r) / s); ix++)
      for (let iz = Math.floor((z - r) / s); iz <= Math.floor((z + r) / s); iz++)
        for (const i of this.cells.get(this.key(ix, iz)) ?? []) if (!seen.has(i) && seen.add(i)) yield i;
  }
}

/** Closest point on a segment; t is 0 at a and 1 at b. */
export function project(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const l = dx * dx + dz * dz;
  const t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  const px = ax + dx * t;
  const pz = az + dz * t;
  return { t, x: px, z: pz, d: dist(x, z, px, pz) };
}

/**
 * Map tiles hold drawn lines, not a network: streets cross without sharing a point.
 * Cut every street where another one meets or crosses it, then join the pieces.
 */
export class RoadGraph {
  nodes: Node[] = [];
  edges: Edge[] = [];
  /** Streets that are closed right now. Routes go round them when there is another way. */
  closed = new Set<Edge>();
  private grid = new SegmentGrid<Edge>(24);
  private names = new SegmentGrid<string>(24);

  constructor(roads: RoadLine[], names: RoadName[]) {
    type Seg = { a: Pt; b: Pt; road: RoadLine; cuts: number[] };
    const segs: Seg[] = [];
    const grid = new SegmentGrid<Seg>(24);
    for (const road of roads)
      for (let i = 1; i < road.pts.length; i++) {
        const [a, b] = [road.pts[i - 1], road.pts[i]];
        if (dist(a[0], a[1], b[0], b[1]) < 0.05) continue;
        const s: Seg = { a, b, road, cuts: [0, 1] };
        segs.push(s);
        grid.add(a[0], a[1], b[0], b[1], s);
      }
    const SNAP = 1.6;
    for (const s of segs) {
      const mx = (s.a[0] + s.b[0]) / 2;
      const mz = (s.a[1] + s.b[1]) / 2;
      const half = dist(s.a[0], s.a[1], s.b[0], s.b[1]) / 2;
      for (const { v: o } of grid.near(mx, mz, half + SNAP)) {
        if (o === s) continue;
        for (const e of [o.a, o.b]) {
          const q = project(e[0], e[1], s.a[0], s.a[1], s.b[0], s.b[1]);
          if (q.d < SNAP) s.cuts.push(q.t);
        }
        const rx = s.b[0] - s.a[0];
        const rz = s.b[1] - s.a[1];
        const sx = o.b[0] - o.a[0];
        const sz = o.b[1] - o.a[1];
        const den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((o.a[0] - s.a[0]) * sz - (o.a[1] - s.a[1]) * sx) / den;
        const u = ((o.a[0] - s.a[0]) * rz - (o.a[1] - s.a[1]) * rx) / den;
        if (t > 0 && t < 1 && u > 0 && u < 1) s.cuts.push(t);
      }
    }
    const buckets = new Map<string, Node[]>();
    const nodeAt = (x: number, z: number) => {
      const ix = Math.round(x / SNAP);
      const iz = Math.round(z / SNAP);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          for (const n of buckets.get(`${ix + dx},${iz + dz}`) ?? []) if (dist(n.x, n.z, x, z) < SNAP) return n;
      const n: Node = { id: this.nodes.length, x, z, edges: [] };
      this.nodes.push(n);
      const k = `${ix},${iz}`;
      buckets.set(k, [...(buckets.get(k) ?? []), n]);
      return n;
    };
    const made = new Set<string>();
    for (const s of segs) {
      const at = (t: number) => nodeAt(s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t);
      const cuts = [...new Set(s.cuts)].sort((a, b) => a - b);
      for (let i = 1; i < cuts.length; i++) {
        const a = at(cuts[i - 1]);
        const b = at(cuts[i]);
        const k = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
        if (a === b || made.has(k)) continue;
        made.add(k);
        const e: Edge = { id: this.edges.length, a, b, len: dist(a.x, a.z, b.x, b.z), width: s.road.width, cls: s.road.cls, drivable: s.road.drivable };
        this.edges.push(e);
        a.edges.push(e);
        b.edges.push(e);
      }
    }
    this.keepMainNetwork();
    for (const e of this.edges) this.grid.add(e.a.x, e.a.z, e.b.x, e.b.z, e);
    for (const n of names) for (let i = 1; i < n.pts.length; i++) this.names.add(n.pts[i - 1][0], n.pts[i - 1][1], n.pts[i][0], n.pts[i][1], n.name);
  }

  /** Streets cut off from the rest can still be drawn, but nothing should be sent there. */
  private keepMainNetwork() {
    const group = new Map<Node, number>();
    let best = -1;
    let bestLen = 0;
    let g = 0;
    for (const start of this.nodes) {
      if (group.has(start)) continue;
      let len = 0;
      const stack = [start];
      group.set(start, g);
      while (stack.length) {
        const n = stack.pop()!;
        for (const e of n.edges) {
          if (!e.drivable) continue;
          len += e.len;
          const o = e.a === n ? e.b : e.a;
          if (!group.has(o)) {
            group.set(o, g);
            stack.push(o);
          }
        }
      }
      if (len > bestLen) [best, bestLen] = [g, len];
      g++;
    }
    for (const e of this.edges) e.drivable = e.drivable && group.get(e.a) === best;
  }

  nearest(x: number, z: number, opts: { r?: number; ok?: (e: Edge) => boolean } = {}) {
    const ok = opts.ok ?? ((e) => e.drivable);
    for (let r = 20; r <= (opts.r ?? 320); r *= 2) {
      let best: { edge: Edge; t: number; x: number; z: number; d: number } | undefined;
      for (const { v: e } of this.grid.near(x, z, r)) {
        if (!ok(e)) continue;
        const q = project(x, z, e.a.x, e.a.z, e.b.x, e.b.z);
        if (q.d <= r && (!best || q.d < best.d)) best = { edge: e, ...q };
      }
      if (best) return best;
    }
  }

  nameAt(x: number, z: number) {
    let best = "";
    let d = 22;
    for (const s of this.names.near(x, z, 22)) {
      const q = project(x, z, s.ax, s.az, s.bx, s.bz);
      if (q.d < d) [best, d] = [s.v, q.d];
    }
    return best;
  }

  /** Shortest drive between two points, as a line to follow. */
  route(ax: number, az: number, bx: number, bz: number): Pt[] {
    const s = this.nearest(ax, az);
    const t = this.nearest(bx, bz);
    if (!s || !t) return [[ax, az], [bx, bz]];
    if (s.edge === t.edge) return [[ax, az], [s.x, s.z], [t.x, t.z]];
    const g = new Float64Array(this.nodes.length).fill(Infinity);
    const from = new Int32Array(this.nodes.length).fill(-1);
    const closed = new Uint8Array(this.nodes.length);
    const heap: [number, number][] = [];
    const push = (f: number, id: number) => {
      let i = heap.push([f, id]) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          const l = 2 * i + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top[1];
    };
    const h = (n: Node) => dist(n.x, n.z, t.x, t.z);
    for (const n of [s.edge.a, s.edge.b]) {
      g[n.id] = dist(n.x, n.z, s.x, s.z);
      push(g[n.id] + h(n), n.id);
    }
    let end = -1;
    while (heap.length) {
      const id = pop();
      if (closed[id]) continue;
      closed[id] = 1;
      const n = this.nodes[id];
      if (n === t.edge.a || n === t.edge.b) {
        end = id;
        break;
      }
      for (const e of n.edges) {
        if (!e.drivable) continue;
        const o = e.a === n ? e.b : e.a;
        const c = g[id] + e.len * (this.closed.has(e) ? 30 : e.cls === "service" ? 1.5 : 1);
        if (c < g[o.id]) {
          g[o.id] = c;
          from[o.id] = id;
          push(c + h(o), o.id);
        }
      }
    }
    const path: Pt[] = [[t.x, t.z]];
    for (let i = end; i >= 0; i = from[i]) path.push([this.nodes[i].x, this.nodes[i].z]);
    path.push([s.x, s.z]);
    return path.reverse();
  }
}
