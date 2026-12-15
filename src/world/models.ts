import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Item } from "../openui/library.ts";

/** Everything here is made of boxes, cylinders and balls in code. Each model is one draw call. */
type Shape = [geo: THREE.BufferGeometry, color: string, at?: [number, number, number], turn?: [number, number, number]];

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const tube = (r: number, h: number, r2 = r, n = 12) => new THREE.CylinderGeometry(r2, r, h, n);
const ball = (r: number, sx = 1, sy = 1, sz = 1, n = 10) => new THREE.SphereGeometry(r, n, Math.max(6, n - 2)).scale(sx, sy, sz);
const cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n);
const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 6, 16);

function kit(shapes: Shape[]) {
  const c = new THREE.Color();
  return mergeGeometries(
    shapes.map(([geo, color, at = [0, 0, 0], turn = [0, 0, 0]]) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.deleteAttribute("uv");
      g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at);
      c.set(color);
      const n = g.getAttribute("position").count;
      g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
      return g;
    }),
  );
}

export const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
const SIDE: [number, number, number] = [0, 0, Math.PI / 2];
const wheel = (x: number, z: number, r = 0.33, w = 0.2): Shape[] => [
  [tube(r, w), "#17181b", [x, r, z], SIDE],
  [tube(r * 0.5, w + 0.02), "#9aa0a6", [x, r, z], SIDE],
];

/** All vehicles face +z, with the ground at y = 0. */
export const autoRickshaw = (body = "#0d7a4f", hood = "#f6c21c") =>
  kit([
    [box(1.32, 0.5, 1.5), body, [0, 0.62, -0.45]],
    [box(1.2, 0.46, 0.62), body, [0, 0.6, 0.58]],
    [tube(0.46, 0.5, 0.3), body, [0, 0.62, 1.02]],
    [box(1.36, 0.1, 2.4), "#15171a", [0, 0.36, 0]],
    [box(1.34, 0.1, 1.9), hood, [0, 1.88, -0.28]],
    [box(1.28, 0.1, 1.7), hood, [0, 1.96, -0.3]],
    [box(1.34, 0.62, 0.08), hood, [0, 1.56, -1.2]],
    [box(0.08, 0.8, 0.55), hood, [0.63, 1.46, -0.95]],
    [box(0.08, 0.8, 0.55), hood, [-0.63, 1.46, -0.95]],
    [box(0.06, 1.05, 0.06), "#15171a", [0.6, 1.36, 0.66], [-0.12, 0, 0]],
    [box(0.06, 1.05, 0.06), "#15171a", [-0.6, 1.36, 0.66], [-0.12, 0, 0]],
    [box(1.14, 0.78, 0.03), "#8fb6c4", [0, 1.42, 0.68], [-0.12, 0, 0]],
    [box(1.1, 0.14, 0.46), "#3a2a24", [0, 0.94, -0.62]],
    [box(1.1, 0.5, 0.12), "#3a2a24", [0, 1.2, -0.9]],
    [box(0.6, 0.1, 0.36), "#3a2a24", [0, 0.92, 0.2]],
    [ball(0.13), "#fff3c8", [0, 0.82, 1.34]],
    [box(0.16, 0.1, 0.04), "#e0341f", [0.5, 0.7, -1.22]],
    [box(0.16, 0.1, 0.04), "#e0341f", [-0.5, 0.7, -1.22]],
    [box(0.5, 0.14, 0.03), "#f6c21c", [0, 0.66, -1.22]],
    ...wheel(0.56, -0.72, 0.27, 0.16),
    ...wheel(-0.56, -0.72, 0.27, 0.16),
    ...wheel(0, 1.06, 0.27, 0.14),
  ]);

/** The body is white so each car can be tinted. */
const carShape = (body: string, roof: string, top: Shape[] = []) =>
  kit([
    [box(1.74, 0.56, 4), body, [0, 0.64, 0]],
    [box(1.66, 0.12, 4.1), "#1c1e22", [0, 0.36, 0]],
    [box(1.5, 0.52, 2), "#223038", [0, 1.14, -0.2]],
    [box(1.44, 0.1, 1.7), roof, [0, 1.43, -0.24]],
    [box(0.08, 0.5, 0.08), roof, [0.7, 1.16, 0.74], [-0.5, 0, 0]],
    [box(0.08, 0.5, 0.08), roof, [-0.7, 1.16, 0.74], [-0.5, 0, 0]],
    [box(0.34, 0.16, 0.05), "#fff6d8", [0.6, 0.7, 2.01]],
    [box(0.34, 0.16, 0.05), "#fff6d8", [-0.6, 0.7, 2.01]],
    [box(0.34, 0.14, 0.05), "#d8321f", [0.6, 0.74, -2.01]],
    [box(0.34, 0.14, 0.05), "#d8321f", [-0.6, 0.74, -2.01]],
    ...wheel(0.8, 1.22), ...wheel(-0.8, 1.22), ...wheel(0.8, -1.22), ...wheel(-0.8, -1.22),
    ...top,
  ]);
export const car = () => carShape("#ffffff", "#ffffff");
export const taxi = (body = "#f6c21c", roof = body) => carShape(body, roof, [[box(0.7, 0.2, 0.26), "#1c1e22", [0, 1.58, -0.2]], [box(0.6, 0.12, 0.28), "#fff6d8", [0, 1.58, -0.2]]]);

export const scooter = () =>
  kit([
    [box(0.34, 0.34, 0.9), "#ffffff", [0, 0.58, -0.3]],
    [box(0.36, 0.1, 0.6), "#2a2320", [0, 0.8, -0.28]],
    [box(0.36, 0.06, 0.5), "#ffffff", [0, 0.34, 0.28]],
    [box(0.38, 0.62, 0.08), "#ffffff", [0, 0.64, 0.56], [-0.2, 0, 0]],
    [tube(0.03, 0.62), "#2b2d31", [0, 1.08, 0.5], SIDE],
    [ball(0.1), "#fff3c8", [0, 0.98, 0.64]],
    ...wheel(0, 0.72, 0.24, 0.1), ...wheel(0, -0.6, 0.24, 0.1),
    [box(0.4, 0.56, 0.26), "#3b5b86", [0, 1.14, -0.24]],
    [box(0.14, 0.14, 0.5), "#2b3038", [0.14, 0.88, 0.04]],
    [box(0.14, 0.14, 0.5), "#2b3038", [-0.14, 0.88, 0.04]],
    [box(0.09, 0.09, 0.56), "#3b5b86", [0.24, 1.2, 0.12], [0.2, 0, 0]],
    [box(0.09, 0.09, 0.56), "#3b5b86", [-0.24, 1.2, 0.12], [0.2, 0, 0]],
    [ball(0.17), "#e8e3d6", [0, 1.58, -0.22]],
    [box(0.24, 0.1, 0.06), "#1c1e22", [0, 1.57, -0.06]],
  ]);

/** The Review Board's van: white, clipboard-brown stripe, and a star on the roof. */
export const boardVan = () =>
  kit([
    [box(1.9, 1.2, 4.3), "#f3efe4", [0, 1.1, -0.1]],
    [box(1.92, 0.24, 4.32), "#1b1b1e", [0, 0.98, -0.1]],
    [box(1.84, 0.12, 4.5), "#1b1b1e", [0, 0.42, 0]],
    [box(1.7, 0.56, 0.7), "#f3efe4", [0, 0.82, 2.12]],
    [box(1.66, 0.5, 0.06), "#223038", [0, 1.4, 2.06], [-0.25, 0, 0]],
    [box(1.94, 0.42, 1), "#223038", [0, 1.4, 1.3]],
    [box(0.32, 0.18, 0.05), "#fff6d8", [0.62, 0.8, 2.48]],
    [box(0.32, 0.18, 0.05), "#fff6d8", [-0.62, 0.8, 2.48]],
    [box(0.9, 0.1, 0.3), "#1b1b1e", [0, 1.74, 0.6]],
    ...wheel(0.86, 1.4, 0.38), ...wheel(-0.86, 1.4, 0.38), ...wheel(0.86, -1.4, 0.38), ...wheel(-0.86, -1.4, 0.38),
  ]);

export function starShape(r = 0.5, depth = 0.14) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.45 : r;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * k, -Math.sin(a) * k);
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

export const barrier = () =>
  kit([
    [box(2.2, 0.3, 0.08), "#e0341f", [0, 1, 0]],
    ...[-0.8, -0.1, 0.6].map((x): Shape => [box(0.34, 0.31, 0.09), "#fbf6e9", [x, 1, 0]]),
    [box(2.2, 0.22, 0.08), "#fbf6e9", [0, 0.6, 0]],
    [box(0.1, 1.15, 0.1), "#2b2d31", [0.9, 0.58, 0]], [box(0.1, 1.15, 0.1), "#2b2d31", [-0.9, 0.58, 0]],
    [box(0.12, 0.08, 0.9), "#2b2d31", [0.9, 0.04, 0]], [box(0.12, 0.08, 0.9), "#2b2d31", [-0.9, 0.04, 0]],
  ]);

const bird = (body: string, beak: string, comb?: string) =>
  kit([
    [ball(0.2, 1, 0.9, 1.35), body, [0, 0.22, 0]], [ball(0.12), body, [0, 0.46, 0.2]], [cone(0.05, 0.14, 6), beak, [0, 0.45, 0.35], [Math.PI / 2, 0, 0]],
    [box(0.12, 0.12, 0.16), body, [0, 0.32, -0.28], [0.6, 0, 0]], [tube(0.015, 0.12), beak, [0.07, 0.04, 0]], [tube(0.015, 0.12), beak, [-0.07, 0.04, 0]],
    ...(comb ? [[box(0.03, 0.1, 0.12), comb, [0, 0.6, 0.18]] as Shape] : []),
  ]);

/** Props are drawn larger than life so they read from a moving vehicle. Origin is at the base. */
export const PROPS: Record<Item, () => THREE.BufferGeometry> = {
  potato: () => kit([[ball(0.24, 1.35, 0.95, 1, 8), "#b98749", [0, 0.22, 0]], [ball(0.04), "#7d5628", [0.2, 0.34, 0.12]], [ball(0.03), "#7d5628", [-0.12, 0.4, 0.1]]]),
  onion: () => kit([[ball(0.24, 1, 0.9, 1), "#a8476a", [0, 0.22, 0]], [cone(0.07, 0.2), "#d8b98c", [0, 0.48, 0]]]),
  lemon: () => kit([[ball(0.2, 1.3, 1, 1), "#f3d02f", [0, 0.2, 0]], [cone(0.05, 0.1), "#d7b21f", [0.28, 0.2, 0], [0, 0, -Math.PI / 2]]]),
  chilli: () => kit([[cone(0.1, 0.7, 8), "#d8261c", [0, 0.14, 0], [0, 0, Math.PI / 2 + 0.15]], [tube(0.03, 0.16), "#3f7d34", [0.4, 0.2, 0], [0, 0, 1.2]]]),
  samosa: () => kit([[new THREE.TetrahedronGeometry(0.38), "#d39a3f", [0, 0.2, 0], [0.6, 0.8, 0]]]),
  cup: () => kit([[tube(0.13, 0.34, 0.18), "#f4ead5", [0, 0.17, 0]], [tube(0.165, 0.02), "#7a4522", [0, 0.33, 0]], [tube(0.175, 0.09, 0.165), "#c8321f", [0, 0.2, 0]]]),
  cake: () => kit([[tube(0.34, 0.2), "#f7d6dc", [0, 0.1, 0]], [tube(0.24, 0.18), "#fff6ee", [0, 0.29, 0]], [tube(0.02, 0.16), "#3a7bd5", [0, 0.46, 0]], [ball(0.035), "#ffb52e", [0, 0.56, 0]], [ball(0.05), "#d8261c", [0.15, 0.4, 0.08]]]),
  fish: () => kit([[ball(0.22, 0.5, 0.8, 1.7), "#7fa3b5", [0, 0.2, 0]], [box(0.04, 0.3, 0.2), "#557a8d", [0, 0.2, -0.42], [0.2, 0, 0]], [ball(0.03), "#111111", [0.1, 0.24, 0.26]]]),
  egg: () => kit([[ball(0.18, 1, 1.28, 1), "#f6ecd9", [0, 0.23, 0]]]),
  shoe: () => kit([[box(0.24, 0.12, 0.62), "#f4f1ea", [0, 0.06, 0]], [box(0.22, 0.2, 0.34), "#c8321f", [0, 0.2, -0.12]], [box(0.22, 0.12, 0.26), "#c8321f", [0, 0.16, 0.16]]]),
  sock: () => kit([[tube(0.1, 0.42), "#f4f1ea", [0, 0.34, 0]], [box(0.18, 0.16, 0.38), "#f4f1ea", [0, 0.1, 0.1]], [tube(0.104, 0.06), "#1f4e8c", [0, 0.46, 0]]]),
  book: () => kit([[box(0.46, 0.1, 0.6), "#7b2d5b", [0, 0.06, 0]], [box(0.43, 0.07, 0.58), "#f4ead5", [0.02, 0.06, 0]]]),
  phone: () => kit([[box(0.32, 0.62, 0.05), "#1b1b1e", [0, 0.33, 0], [-0.2, 0, 0]], [box(0.28, 0.5, 0.02), "#6fb9d6", [0, 0.34, 0.03], [-0.2, 0, 0]], [box(0.3, 0.015, 0.06), "#f4f1ea", [0, 0.4, 0.01], [-0.2, 0, 0.6]]]),
  speaker: () => kit([[box(0.5, 0.8, 0.42), "#26282d", [0, 0.4, 0]], [tube(0.17, 0.03), "#6b7078", [0, 0.28, 0.22], [Math.PI / 2, 0, 0]], [tube(0.09, 0.03), "#6b7078", [0, 0.6, 0.22], [Math.PI / 2, 0, 0]]]),
  balloon: () => kit([[ball(0.28, 1, 1.18, 1), "#e0341f", [0, 0.9, 0]], [cone(0.05, 0.08), "#e0341f", [0, 0.55, 0]], [tube(0.008, 0.55), "#f4f1ea", [0, 0.27, 0]]]),
  duck: () => bird("#f7cf2e", "#ef7a1a"),
  chicken: () => bird("#f6f0e4", "#ef9b1a", "#d8261c"),
  cone: () => kit([[cone(0.24, 0.7), "#ef6a1a", [0, 0.39, 0]], [tube(0.16, 0.12, 0.12), "#f4f1ea", [0, 0.36, 0]], [box(0.56, 0.06, 0.56), "#ef6a1a", [0, 0.03, 0]]]),
  bucket: () => kit([[tube(0.2, 0.42, 0.28), "#2f7fc1", [0, 0.21, 0]], [ring(0.27, 0.015), "#d9dde0", [0, 0.48, 0], [0.5, 0, 0]]]),
  plunger: () => kit([[tube(0.2, 0.18, 0.1), "#b8352a", [0, 0.09, 0]], [tube(0.03, 0.75), "#c99a5b", [0, 0.54, 0]]]),
  paper: () => kit([[box(0.5, 0.02, 0.66), "#fbf6e9", [0, 0.3, 0], [0.9, 0, 0.1]], [box(0.36, 0.025, 0.04), "#7d8288", [0, 0.4, 0.06], [0.9, 0, 0.1]], [box(0.36, 0.025, 0.04), "#7d8288", [0, 0.3, -0.02], [0.9, 0, 0.1]]]),
  key: () => kit([[ring(0.16, 0.05), "#e0a81f", [0, 0.6, 0]], [box(0.08, 0.46, 0.06), "#e0a81f", [0, 0.24, 0]], [box(0.16, 0.06, 0.06), "#e0a81f", [0.08, 0.06, 0]], [box(0.12, 0.06, 0.06), "#e0a81f", [0.07, 0.17, 0]]]),
  flower: () => kit([[tube(0.02, 0.6), "#3f7d34", [0, 0.3, 0]], [ball(0.08), "#f3d02f", [0, 0.64, 0]], ...[0, 1, 2, 3, 4].map((i): Shape => [ball(0.09, 1, 0.6, 1), "#e8558f", [Math.cos(i * 1.257) * 0.14, 0.64, Math.sin(i * 1.257) * 0.14]])]),
  chair: () => kit([[box(0.5, 0.06, 0.5), "#c8321f", [0, 0.46, 0]], [box(0.5, 0.5, 0.06), "#c8321f", [0, 0.74, -0.23]], ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]): Shape => [box(0.05, 0.46, 0.05), "#c8321f", [a * 0.21, 0.23, b * 0.21]])]),
};

/** Body parts for instanced people. Shirt, trousers, skin and hair are tinted per person. */
export const BODY = {
  torso: kit([[box(0.46, 0.6, 0.26), "#ffffff", [0, 1.12, 0]], [box(0.44, 0.1, 0.25), "#ffffff", [0, 0.82, 0]]]),
  head: kit([[ball(0.16, 1, 1.12, 1), "#ffffff", [0, 1.6, 0]], [tube(0.06, 0.1), "#ffffff", [0, 1.45, 0]], [box(0.04, 0.05, 0.05), "#ffffff", [0, 1.6, 0.16]]]),
  hair: kit([[ball(0.175, 1, 0.72, 1), "#ffffff", [0, 1.69, -0.025]], [box(0.3, 0.2, 0.08), "#ffffff", [0, 1.6, -0.13]]]),
  arm: kit([[box(0.12, 0.56, 0.13), "#ffffff", [0, -0.26, 0]], [ball(0.065), "#d9a27a", [0, -0.57, 0]]]),
  leg: kit([[box(0.18, 0.8, 0.19), "#ffffff", [0, -0.4, 0]], [box(0.18, 0.09, 0.3), "#2b2320", [0, -0.8, 0.05]]]),
  phone: kit([[box(0.1, 0.18, 0.02), "#15171a"], [box(0.085, 0.15, 0.025), "#bfe6ff"]]),
};
