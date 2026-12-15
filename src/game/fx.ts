import * as THREE from "three";
import { ITEMS, type Item } from "../openui/library.ts";
import { PROPS, paint } from "../world/models.ts";
import { drawSign, glowTexture } from "../world/materials.ts";

const geos = new Map<Item, THREE.BufferGeometry>();
export function propGeometry(item: string) {
  const k = (ITEMS as readonly string[]).includes(item) ? (item as Item) : "potato";
  let g = geos.get(k);
  if (!g) geos.set(k, (g = PROPS[k]()));
  return g;
}

/** A signboard with any text on it. */
export function board(text: string, w: number, h: number, colors: [string, string], framed = true) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  drawSign(c.getContext("2d")!, text, 0, 0, c.width, c.height, colors, framed);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const face = new THREE.MeshLambertMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.55 });
  const side = new THREE.MeshLambertMaterial({ color: "#1b1b1e" });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), [side, side, side, side, face, face]);
  m.castShadow = true;
  return m;
}

/** Small floating label that always faces the camera. */
export function tag(text: string, bg = "#1b1b1e", fg = "#ffc21a") {
  const c = document.createElement("canvas");
  const x = c.getContext("2d")!;
  const font = '44px "Bowlby One", sans-serif';
  x.font = font;
  c.width = Math.ceil(x.measureText(text).width) + 48;
  c.height = 72;
  x.fillStyle = bg;
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, 14);
  x.fill();
  x.font = font;
  x.fillStyle = fg;
  x.textBaseline = "middle";
  x.fillText(text, 24, 39);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, fog: false, toneMapped: false }));
  s.scale.set((c.width / c.height) * 0.5, 0.5, 1);
  return s;
}

/** The pillar of light over whatever the player should go to next. */
export class Beacon {
  group = new THREE.Group();
  private ring: THREE.Mesh;
  private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  constructor() {
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 60, 24, 1, true).translate(0, 30, 0),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { color: { value: new THREE.Color("#ffc21a") } },
        vertexShader: "varying float h; void main(){ h = position.y / 60.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "varying float h; uniform vec3 color; void main(){ gl_FragColor = vec4(color, pow(1.0 - h, 2.2) * 0.5); }",
      }),
    );
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.2, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ffc21a", transparent: true, opacity: 0.95, depthWrite: false, fog: false }),
    );
    this.ring.position.y = 0.22;
    this.group.add(this.beam, this.ring);
    this.group.visible = false;
  }
  show(x: number, z: number) {
    this.group.visible = true;
    this.group.position.set(x, 0, z);
  }
  hide() {
    this.group.visible = false;
  }
  update(t: number, player: { x: number; z: number }) {
    const k = 1 + Math.sin(t * 4) * 0.12;
    this.ring.scale.set(k, 1, k);
    // Fade out up close, so it never hides the joke.
    const d = Math.hypot(player.x - this.group.position.x, player.z - this.group.position.z);
    this.beam.visible = d > 7;
  }
}

/** Justice, delivered from above: up to a few hundred props that fall, bounce and pile up. */
export class Mess {
  group = new THREE.Group();
  private runs: { im: THREE.InstancedMesh; p: Float32Array; v: Float32Array; r: Float32Array; live: boolean }[] = [];

  rain(item: string, count: number, x: number, z: number) {
    const n = Math.max(20, Math.min(220, Math.round(count)));
    const im = new THREE.InstancedMesh(propGeometry(item), paint, n);
    im.castShadow = true;
    im.frustumCulled = false;
    im.userData = { x, z };
    const p = new Float32Array(n * 3);
    const v = new Float32Array(n * 3);
    const r = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const d = Math.sqrt(Math.random()) * 2.6;
      p.set([x + Math.cos(a) * d, 9 + i * 0.09 + Math.random() * 2, z + Math.sin(a) * d], i * 3);
      v.set([(Math.random() - 0.5) * 1.6, -3, (Math.random() - 0.5) * 1.6], i * 3);
      r.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
    }
    this.group.add(im);
    this.runs.push({ im, p, v, r, live: true });
  }

  clear() {
    for (const r of this.runs) r.im.dispose();
    this.runs = [];
    this.group.clear();
  }

  /** Players and vans kick things about as they pass. */
  update(dt: number, kickers: { x: number; z: number; speed: number }[]) {
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const E = new THREE.Euler();
    const V = new THREE.Vector3();
    const S = new THREE.Vector3(1.25, 1.25, 1.25);
    for (const run of this.runs) {
      const { p, v, r } = run;
      const n = p.length / 3;
      let moving = false;
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        for (const k of kickers) {
          const dx = p[j] - k.x;
          const dz = p[j + 2] - k.z;
          const d = dx * dx + dz * dz;
          if (d < 1.9 && k.speed > 1.5 && p[j + 1] < 1.5) {
            const l = Math.sqrt(d) || 1;
            v[j] = (dx / l) * k.speed * 0.6;
            v[j + 1] = 2 + Math.random() * 2;
            v[j + 2] = (dz / l) * k.speed * 0.6;
          }
        }
        const speed = Math.abs(v[j]) + Math.abs(v[j + 1]) + Math.abs(v[j + 2]);
        // A cheap pile: things near the middle come to rest higher up.
        const c = run.im.userData;
        const floor = 0.12 + Math.max(0, 0.75 - Math.hypot(p[j] - c.x, p[j + 2] - c.z) * 0.22) * ((i % 7) / 7);
        if (speed < 0.06 && p[j + 1] <= floor + 0.02) continue;
        moving = true;
        v[j + 1] -= 16 * dt;
        p[j] += v[j] * dt;
        p[j + 1] += v[j + 1] * dt;
        p[j + 2] += v[j + 2] * dt;
        r[j] += v[j + 2] * dt * 1.8;
        r[j + 2] -= v[j] * dt * 1.8;
        if (p[j + 1] < floor) {
          p[j + 1] = floor;
          v[j + 1] = v[j + 1] < -1.2 ? -v[j + 1] * 0.34 : 0;
          v[j] *= 0.62;
          v[j + 2] *= 0.62;
        }
      }
      if (!moving && !run.live) continue;
      run.live = moving;
      for (let i = 0; i < n; i++) run.im.setMatrixAt(i, M.compose(V.fromArray(p, i * 3), Q.setFromEuler(E.set(r[i * 3], r[i * 3 + 1], r[i * 3 + 2])), S));
      run.im.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Dust from tyres and little bursts when something is picked up. */
export class Puffs {
  points: THREE.Points;
  private i = 0;
  private life: Float32Array;
  private vel: Float32Array;
  constructor(private n = 160) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.life = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.1, map: glowTexture(), alphaMap: glowTexture(), transparent: true, depthWrite: false, opacity: 0.5, vertexColors: true }));
    this.points.frustumCulled = false;
  }
  add(x: number, y: number, z: number, color: THREE.Color, spread = 1, up = 1) {
    const i = this.i++ % this.n;
    this.life[i] = 0.7;
    (this.points.geometry.getAttribute("position") as THREE.BufferAttribute).setXYZ(i, x, y, z);
    (this.points.geometry.getAttribute("color") as THREE.BufferAttribute).setXYZ(i, color.r, color.g, color.b);
    this.vel.set([(Math.random() - 0.5) * spread, Math.random() * up, (Math.random() - 0.5) * spread], i * 3);
  }
  burst(x: number, y: number, z: number, color: string, n = 10) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) this.add(x, y, z, c, 5, 4);
  }
  update(dt: number) {
    const p = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) p.setXYZ(i, 0, -999, 0);
      else p.setXYZ(i, p.getX(i) + this.vel[i * 3] * dt, p.getY(i) + this.vel[i * 3 + 1] * dt, p.getZ(i) + this.vel[i * 3 + 2] * dt);
    }
    p.needsUpdate = true;
    this.points.geometry.getAttribute("color").needsUpdate = true;
  }
}
