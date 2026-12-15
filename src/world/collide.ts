import { SegmentGrid, project } from "../geo/graph.ts";
import type { Building, Pt } from "../geo/tiles.ts";

export function inside(x: number, z: number, ring: Pt[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
}

/** Solid walls. Everything that moves is a circle pushed out of them. */
export class Walls {
  private grid = new SegmentGrid<Building>(16);

  constructor(buildings: Building[]) {
    for (const b of buildings)
      b.ring.forEach((p, i) => {
        const q = b.ring[(i + 1) % b.ring.length];
        this.grid.add(p[0], p[1], q[0], q[1], b);
      });
  }

  /** Moves the point out of any wall it overlaps. Returns the push direction, or null. */
  push(p: { x: number; z: number }, r: number) {
    let hit: { x: number; z: number } | null = null;
    for (let pass = 0; pass < 3; pass++) {
      let best: { d: number; x: number; z: number; b: Building } | undefined;
      for (const s of this.grid.near(p.x, p.z, r + 4)) {
        const q = project(p.x, p.z, s.ax, s.az, s.bx, s.bz);
        if (!best || q.d < best.d) best = { d: q.d, x: q.x, z: q.z, b: s.v };
      }
      if (!best) break;
      const within = inside(p.x, p.z, best.b.ring);
      if (!within && best.d >= r) break;
      const s = (within ? -1 : 1) / (best.d || 1);
      hit = { x: s * (p.x - best.x), z: s * (p.z - best.z) };
      p.x = best.x + hit.x * (r + 0.01);
      p.z = best.z + hit.z * (r + 0.01);
    }
    return hit;
  }

  /** Height of the roof over a point, or 0 in the open. */
  roofAt(x: number, z: number) {
    for (const s of this.grid.near(x, z, 14)) if (inside(x, z, s.v.ring)) return s.v.height;
    return 0;
  }

  /** Fraction of a straight line that is clear, from 0 to 1. Used by the camera and by eyesight. */
  clear(ax: number, az: number, bx: number, bz: number, pad = 0) {
    let t = 1;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    for (const s of this.grid.near((ax + bx) / 2, (az + bz) / 2, len / 2 + 1)) {
      const ex = s.bx - s.ax;
      const ez = s.bz - s.az;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const a = ((s.ax - ax) * ez - (s.az - az) * ex) / den;
      const b = ((s.ax - ax) * dz - (s.az - az) * dx) / den;
      if (a > 0 && a < t && b >= 0 && b <= 1) t = a;
    }
    return t < 1 ? Math.max(0, t - pad / len) : 1;
  }
}
