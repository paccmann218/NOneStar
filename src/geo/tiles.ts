import { VectorTile, type VectorTileFeature } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

export type Pt = [x: number, z: number];
export interface LatLon {
  lat: number;
  lon: number;
}
export interface Building {
  ring: Pt[];
  height: number;
  area: number;
  cx: number;
  cz: number;
}
export interface RoadLine {
  pts: Pt[];
  cls: string;
  width: number;
  drivable: boolean;
}
export interface RoadName {
  pts: Pt[];
  name: string;
}
export interface Poi {
  x: number;
  z: number;
  cls: string;
  name: string;
}
export interface Area {
  origin: LatLon;
  radius: number;
  buildings: Building[];
  roads: RoadLine[];
  names: RoadName[];
  greens: Pt[][];
  waters: Pt[][];
  pois: Poi[];
}

const Z = 14;
const EARTH = 40075016.686;
const TILEJSON = "https://tiles.openfreemap.org/planet";
const WIDTHS: Record<string, number> = {
  motorway: 15, trunk: 14, primary: 13, secondary: 11, tertiary: 9, minor: 7, service: 4.6, track: 4, path: 2.2,
};
const DRIVABLE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"]);

const mercX = (lon: number) => ((lon + 180) / 360) * 2 ** Z;
const mercY = (lat: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z;
};

/** Converts between real coordinates and game metres: +x is east, +z is south. */
export function projector(o: LatLon) {
  const X0 = mercX(o.lon);
  const Y0 = mercY(o.lat);
  const m = (EARTH * Math.cos((o.lat * Math.PI) / 180)) / 2 ** Z;
  return {
    toLocal: (p: LatLon): Pt => [(mercX(p.lon) - X0) * m, (mercY(p.lat) - Y0) * m],
    toLatLon: (x: number, z: number): LatLon => {
      const n = Math.PI - (2 * Math.PI * (Y0 + z / m)) / 2 ** Z;
      return { lon: ((X0 + x / m) / 2 ** Z) * 360 - 180, lat: (180 / Math.PI) * Math.atan(Math.sinh(n)) };
    },
    tile: (tx: number, ty: number, extent: number) => (p: { x: number; y: number }): Pt => [
      (tx + p.x / extent - X0) * m,
      (ty + p.y / extent - Y0) * m,
    ],
    m, X0, Y0,
  };
}

let template: Promise<string> | undefined;
function tileTemplate() {
  template ??= fetch(TILEJSON)
    .then((r) => {
      if (!r.ok) throw new Error(`The map server answered ${r.status}.`);
      return r.json();
    })
    .then((j) => j.tiles[0] as string)
    .catch((e) => {
      template = undefined;
      throw e;
    });
  return template;
}

export function ringArea(r: Pt[]) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

/** Loads every real street and building within `radius` metres of a point. */
export async function loadArea(origin: LatLon, radius: number, onProgress?: (done: number, total: number) => void): Promise<Area> {
  const tpl = await tileTemplate();
  const p = projector(origin);
  const reach = radius / p.m;
  const wanted: [number, number][] = [];
  for (let x = Math.floor(p.X0 - reach); x <= Math.floor(p.X0 + reach); x++)
    for (let y = Math.floor(p.Y0 - reach); y <= Math.floor(p.Y0 + reach); y++) wanted.push([x, y]);

  const area: Area = { origin, radius, buildings: [], roads: [], names: [], greens: [], waters: [], pois: [] };
  let done = 0;
  onProgress?.(0, wanted.length);
  const tiles = await Promise.all(
    wanted.map(async ([x, y]) => {
      const res = await fetch(tpl.replace("{z}", `${Z}`).replace("{x}", `${x}`).replace("{y}", `${y}`));
      if (!res.ok && res.status !== 404) throw new Error(`The map server answered ${res.status}.`);
      const buf = res.ok ? new Uint8Array(await res.arrayBuffer()) : new Uint8Array();
      onProgress?.(++done, wanted.length);
      return { x, y, buf };
    }),
  );

  const near = (pts: Pt[], pad = 0) => pts.some(([x, z]) => x * x + z * z < (radius + pad) ** 2);
  for (const t of tiles) {
    if (!t.buf.length) continue;
    const vt = new VectorTile(new PbfReader(t.buf));
    const each = (layer: string, fn: (f: VectorTileFeature, rings: Pt[][], raw: { x: number; y: number }[][], ext: number) => void) => {
      const l = vt.layers[layer];
      if (!l) return;
      const proj = p.tile(t.x, t.y, l.extent);
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        const raw = f.loadGeometry();
        fn(f, raw.map((r) => r.map(proj)), raw, l.extent);
      }
    };
    each("building", (f, rings, raw, ext) => {
      rings.forEach((ring, i) => {
        if (ring.length < 4) return;
        // Neighbouring tiles repeat buildings on their shared edge: keep the copy whose centre is ours.
        const mx = raw[i].reduce((s, q) => s + q.x, 0) / raw[i].length;
        const my = raw[i].reduce((s, q) => s + q.y, 0) / raw[i].length;
        if (mx < 0 || my < 0 || mx >= ext || my >= ext) return;
        const r = ring.slice(0, -1);
        const signed = ringArea(r);
        if (signed < 12) return; // holes are wound the other way, and specks are not worth drawing
        const cx = r.reduce((s, q) => s + q[0], 0) / r.length;
        const cz = r.reduce((s, q) => s + q[1], 0) / r.length;
        if (cx * cx + cz * cz > radius * radius) return;
        area.buildings.push({ ring: r, height: Number(f.properties.render_height) || 0, area: signed, cx, cz });
      });
    });
    each("transportation", (f, lines) => {
      const cls = String(f.properties.class);
      if (f.properties.brunnel === "tunnel" || !(cls in WIDTHS)) return;
      for (const pts of lines)
        if (pts.length > 1 && near(pts, 60)) area.roads.push({ pts, cls, width: WIDTHS[cls], drivable: DRIVABLE.has(cls) });
    });
    each("transportation_name", (f, lines) => {
      const name = String(f.properties["name:latin"] ?? f.properties.name ?? "");
      if (name) for (const pts of lines) if (near(pts, 60)) area.names.push({ pts, name });
    });
    const green = /^(park|grass|wood|garden|pitch|playground|cemetery|farmland|recreation_ground)$/;
    for (const layer of ["park", "landcover", "landuse"])
      each(layer, (f, rings) => {
        if (layer === "park" || green.test(String(f.properties.class)) || green.test(String(f.properties.subclass)))
          for (const r of rings) if (r.length > 3 && near(r, 200) && ringArea(r) > 60) area.greens.push(r.slice(0, -1));
      });
    each("water", (_f, rings) => {
      for (const r of rings) if (r.length > 3 && near(r, 200) && ringArea(r) > 20) area.waters.push(r.slice(0, -1));
    });
    each("poi", (f, pts) => {
      const q = pts[0]?.[0];
      if (q && near([q])) area.pois.push({ x: q[0], z: q[1], cls: String(f.properties.class), name: String(f.properties["name:latin"] ?? f.properties.name ?? "") });
    });
  }
  return area;
}
