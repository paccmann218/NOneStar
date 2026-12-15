import * as THREE from "three";
import { pick, rng } from "../util.ts";

/**
 * Windows, balconies and shutters are drawn in the shader, so thousands of buildings need no textures.
 * aWall = metres along the wall, metres up, a per-building seed, then packWall(). aKind = what the surface is.
 */
export const KIND = { home: 0, shop: 1, tower: 2, roof: 3, awning: 4 };
/** Two numbers in one slot: wall length to 10 cm, and building height. */
export const packWall = (len: number, height: number) => Math.round(len * 10) + height / 200;

export function facadeMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.userData.night = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = m.userData.night;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aWall;\nattribute float aKind;\nvarying vec4 vWall;\nvarying float vKind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWall = aWall; vKind = aKind;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 vWall;
varying float vKind;
uniform float uNight;
vec3 glowOut = vec3(0.0);
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rect(vec2 p, vec2 a, vec2 b, vec2 w){
  vec2 s = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p));
  return s.x * s.y;
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (vKind < 2.5) {
  float seed = vWall.z, u = vWall.x, v = vWall.y, len = max(floor(vWall.w) * 0.1, 0.1), top = fract(vWall.w) * 200.0;
  float bays = max(1.0, floor(len / (2.4 + seed * 1.2)));
  vec2 g = vec2(u / len * bays, v / 3.2);
  vec2 id = floor(g), f = fract(g);
  vec2 w = max(fwidth(g), vec2(0.0005));
  float near = clamp(1.6 - max(w.x, w.y) * 2.0, 0.0, 1.0);
  float r = h21(id + seed * 91.7);
  float on = step(1.0 - 0.42 * uNight, r);
  float whole = step((id.y + 1.0) * 3.2, top + 0.05);
  vec3 wall = diffuseColor.rgb * (0.88 + 0.12 * smoothstep(0.0, 2.2, v));
  if (vKind > 1.5) {
    float pane = rect(f, vec2(0.05, 0.1), vec2(0.95, 0.94), w);
    vec3 glass = mix(vec3(0.16, 0.27, 0.34), vec3(0.36, 0.5, 0.56), r * 0.8);
    diffuseColor.rgb = mix(wall, glass, mix(0.72, pane, near));
    glowOut = mix(vec3(1.0, 0.82, 0.55), vec3(0.75, 0.9, 1.0), step(0.7, h21(id.yx + seed))) * on * pane * 0.6;
  } else if (vKind > 0.5 && id.y < 0.5) {
    float unit = len / max(1.0, floor(len / 3.8));
    float n = floor(u / unit), su = fract(u / unit);
    float open = step(0.3, h21(vec2(n, seed * 33.0)));
    float door = rect(vec2(su, v), vec2(0.05, 0.05), vec2(0.95, 2.75), max(vec2(fwidth(u / unit), fwidth(v)), vec2(0.001)));
    float shelf = step(0.5, fract(v * 1.4)), item = h21(vec2(floor(u * 3.0), floor(v * 1.4)) + seed);
    vec3 goods = mix(vec3(0.2, 0.12, 0.08), mix(vec3(0.75, 0.3, 0.12), vec3(0.85, 0.7, 0.3), item) * (0.45 + 0.6 * fract(item * 7.0)), shelf * near * 0.75);
    vec3 shutter = mix(vec3(0.45, 0.5, 0.52), wall, 0.3) * (1.0 - 0.18 * near * step(0.5, fract(v * 5.0)));
    diffuseColor.rgb = mix(wall * 0.8, mix(shutter, goods, open), door);
    glowOut = (vec3(1.0, 0.62, 0.28) * 0.28 + goods * 0.6) * door * open * (0.12 + 0.7 * uNight);
  } else {
    float style = floor(seed * 4.0);
    vec2 a = style < 1.0 ? vec2(0.22, 0.3) : style < 2.0 ? vec2(0.3, 0.26) : style < 3.0 ? vec2(0.14, 0.34) : vec2(0.26, 0.2);
    vec2 b = style < 1.0 ? vec2(0.78, 0.8) : style < 2.0 ? vec2(0.7, 0.84) : style < 3.0 ? vec2(0.86, 0.78) : vec2(0.74, 0.86);
    float win = rect(f, a, b, w) * whole;
    float frame = rect(f, a - 0.045, b + 0.045, w) * whole;
    float bar = rect(vec2(f.x, 0.5), vec2(0.487, 0.0), vec2(0.513, 1.0), vec2(w.x, 0.01));
    float ledge = rect(f, vec2(a.x - 0.09, b.y + 0.04), vec2(b.x + 0.09, b.y + 0.1), w) * whole;
    float slab = 1.0 - smoothstep(0.03, 0.05 + w.y * 1.5, f.y);
    vec3 glass = mix(vec3(0.15, 0.19, 0.22), vec3(0.33, 0.4, 0.42), r);
    vec3 col = mix(wall, wall * 0.78, slab * 0.8);
    col = mix(col, vec3(0.94, 0.92, 0.86), frame * 0.7);
    col = mix(col, mix(glass, vec3(0.8), bar * 0.6), win);
    col = mix(col, wall * 1.15, ledge);
    diffuseColor.rgb = mix(wall * 0.84, col, near);
    glowOut = mix(vec3(1.0, 0.78, 0.44), vec3(0.8, 0.92, 1.0), step(0.78, h21(id.yx * 3.1 + seed))) * on * win * (1.0 - bar) * 0.62 * near;
  }
} else if (vKind > 3.5) {
  float band = step(0.5, fract(vWall.x * 1.15));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.92, 0.84), band);
  glowOut = diffuseColor.rgb * 0.18 * uNight;
}`,
      )
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowOut;");
  };
  return m;
}

/** aLane = metres across, metres along, street length, then 0 for footpath or 1 + width/100 for tarmac. */
export function roadMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.userData.wet = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uWet = m.userData.wet;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aLane;\nvarying vec4 vLane;\nvarying vec2 vAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLane = aLane; vAt = position.xz;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 vLane;
varying vec2 vAt;
uniform float uWet;
float r21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Painted lines, filtered over the pixel they fall in: far away they fade to grey instead of crawling.
float stripe(float x, float hw, float fw){ fw = max(fw, 1e-4); return (clamp(x + fw * 0.5, -hw, hw) - clamp(x - fw * 0.5, -hw, hw)) / fw; }
float dashSum(float y, float gap){ return floor(y) * (1.0 - gap) + max(fract(y) - gap, 0.0); }
float dash(float y, float gap, float fy){ fy = max(fy, 1e-4); return (dashSum(y + fy * 0.5, gap) - dashSum(y - fy * 0.5, gap)) / fy; }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(r21(i), r21(i + vec2(1, 0)), f.x), mix(r21(i + vec2(0, 1)), r21(i + vec2(1, 1)), f.x), f.y);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  float grain = noise(vAt * 0.35) * 0.6 + noise(vAt * 2.3) * 0.4;
  if (vLane.w < 0.5) {
    vec2 t = abs(fract(vAt * 0.8) - 0.5), fw = fwidth(vAt * 0.8);
    float joint = max(smoothstep(0.46 - fw.x, 0.49, t.x), smoothstep(0.46 - fw.y, 0.49, t.y)) * clamp(1.0 - max(fw.x, fw.y) * 2.0, 0.0, 1.0);
    diffuseColor.rgb = vec3(0.6, 0.56, 0.5) * (0.84 + 0.22 * grain) * (1.0 - joint * 0.16);
  } else {
    vec3 tar = vec3(0.2, 0.2, 0.215) * (0.8 + 0.4 * grain);
    float width = fract(vLane.w) * 100.0, edge = width * 0.5, u = vLane.x, d = min(vLane.y, vLane.z - vLane.y);
    float fw = fwidth(u), open = smoothstep(edge + 1.0, edge + 2.0, d), paint = 0.0;
    if (width > 8.0) {
      paint = stripe(u, 0.07, fw) * dash(vLane.y / 6.0, 0.45, fwidth(vLane.y / 6.0));
      paint = max(paint, stripe(abs(u) - edge + 0.35, 0.05, fw));
    } else if (width > 6.0) {
      paint = stripe(u, 0.05, fw) * dash(vLane.y / 7.0, 0.62, fwidth(vLane.y / 7.0)) * 0.7;
    }
    tar = mix(tar, vec3(0.84, 0.81, 0.72), paint * open * (0.5 + 0.5 * noise(vAt * 1.7)));
    float puddle = smoothstep(0.52, 0.66, noise(vAt * 0.16)) * uWet;
    diffuseColor.rgb = mix(tar * (1.0 - 0.35 * uWet), vec3(0.42, 0.5, 0.6), puddle * 0.55);
  }
}`,
      );
  };
  return m;
}

export const SIGN_COLS = 4;
export const SIGN_ROWS = 10;
const BOARDS: [string, string][] = [
  ["#d7263d", "#fff4d6"], ["#0b6e4f", "#ffd23f"], ["#14213d", "#fca311"], ["#f7b801", "#1b1b1e"], ["#f2efe6", "#b3001b"],
  ["#3d348b", "#f7f3e3"], ["#e4572e", "#fff7e0"], ["#005f73", "#f4e8c1"], ["#1b1b1e", "#ff5d8f"], ["#f4e8c1", "#14532d"],
];

export function drawSign(x: CanvasRenderingContext2D, text: string, px: number, py: number, w: number, h: number, [bg, fg]: [string, string], framed: boolean) {
  x.fillStyle = bg;
  x.fillRect(px, py, w, h);
  x.strokeStyle = x.fillStyle = fg;
  x.lineWidth = h * 0.03;
  if (framed) x.strokeRect(px + h * 0.07, py + h * 0.07, w - h * 0.14, h - h * 0.14);
  x.textAlign = "center";
  x.textBaseline = "middle";
  // Width grows with the font size, so one measurement finds the size that fits.
  // (Trying sizes one by one cost 50 ms a sign, and signs go up mid-chase.)
  x.font = `100px "Bowlby One", sans-serif`;
  const size = Math.max(10, Math.min(h * 0.58, Math.floor((100 * (w - h * 0.46)) / Math.max(1, x.measureText(text).width))));
  x.font = `${size}px "Bowlby One", sans-serif`;
  x.fillText(text, px + w / 2, py + h / 2 + h * 0.03);
}

export function signAtlas(names: string[], seed: number) {
  const rand = rng(seed + 3);
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 1000;
  const x = c.getContext("2d")!;
  const w = c.width / SIGN_COLS;
  const h = c.height / SIGN_ROWS;
  for (let i = 0; i < SIGN_COLS * SIGN_ROWS; i++)
    drawSign(x, names[i % names.length], (i % SIGN_COLS) * w, Math.floor(i / SIGN_COLS) * h, w, h, pick(BOARDS, rand()), rand() > 0.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Soft round spot, for lamp light on the road and other glows. */
export function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.5, "#555");
  g.addColorStop(1, "#000");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
