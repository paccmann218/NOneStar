import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { clamp } from "../util.ts";

export type Light = "dawn" | "day" | "dusk" | "night";
export type Weather = "clear" | "rain" | "fog";

interface Mood {
  top: string;
  mid: string;
  low: string;
  sun: string;
  power: number;
  sky: string;
  ground: string;
  fill: number;
  lit: number;
  fog: number;
  /** Sun height in degrees. */
  height: number;
  exposure: number;
}

const MOODS: Record<Light, Mood> = {
  dawn: { top: "#5f86c9", mid: "#b9b4d6", low: "#ffcfa6", sun: "#ffd0a0", power: 2.5, sky: "#b9cdf0", ground: "#a08a78", fill: 1.35, lit: 0.35, fog: 0.0019, height: 16, exposure: 1.02 },
  day: { top: "#3f8fd2", mid: "#8fc4e6", low: "#f3e7cf", sun: "#fff1d6", power: 3.3, sky: "#c9e2f7", ground: "#b59c80", fill: 1.55, lit: 0, fog: 0.0012, height: 48, exposure: 0.98 },
  dusk: { top: "#3a3278", mid: "#c9507e", low: "#ffb056", sun: "#ff9a52", power: 3.1, sky: "#d3a9c9", ground: "#a67a66", fill: 1.9, lit: 0.8, fog: 0.0019, height: 13, exposure: 1.08 },
  night: { top: "#0a0f2a", mid: "#1b2450", low: "#4a3f74", sun: "#8ea6e8", power: 0.75, sky: "#7d8fd6", ground: "#5a4d63", fill: 1.7, lit: 1, fog: 0.0022, height: 40, exposure: 1.2 },
};

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.45, 2600);
  light: Light = "dusk";
  weather: Weather = "clear";
  /** Called whenever the light or the weather changes. */
  onMood?: (lit: number, wet: number) => void;

  private sun = new THREE.DirectionalLight();
  private fill = new THREE.HemisphereLight();
  /** A faint light from the camera, so the side of things that the player sees is never a silhouette. */
  private face = new THREE.DirectionalLight("#fff1dc", 0.7);
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private composer?: EffectComposer;
  private bloom?: UnrealBloomPass;
  private rain: THREE.LineSegments;
  private wet = 0;
  private ratio: number;
  private pace: Pace;
  private warming?: { kit: THREE.Object3D; frames: number };

  /** glow adds bloom: lovely at night, but it costs more than the whole city on a laptop, so only when asked. */
  constructor(
    canvas: HTMLCanvasElement,
    readonly quality: "high" | "low",
    glow = false,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !glow, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const top = Math.min(devicePixelRatio, quality === "high" ? 1.5 : 1.25);
    this.pace = new Pace(this.renderer, top, (r) => {
      this.ratio = r;
      this.resize();
    }, () => this.smallerShadows());
    this.ratio = top;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(quality === "high" ? 2048 : 1024);
    const s = this.sun.shadow.camera;
    const half = quality === "high" ? 95 : 60;
    [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-half, half, half, -half, 1, 520];
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.25;
    this.scene.add(this.sun, this.sun.target, this.fill, this.face, this.face.target);
    this.scene.fog = new THREE.FogExp2("#ffffff", 0.002);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(2200, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Color() },
          dir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 }, cloud: { value: 0.45 }, time: { value: 0 },
        },
        vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `
varying vec3 vDir;
uniform vec3 top, mid, low, sun, dir;
uniform float night, cloud, time;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return n(p) * 0.5 + n(p * 2.1 + 7.0) * 0.27 + n(p * 4.3 + 3.0) * 0.15 + n(p * 8.7) * 0.08; }
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.2, y));
  c = mix(c, top, smoothstep(0.12, 0.65, y));
  float s = max(dot(d, dir), 0.0);
  c += sun * (pow(s, 7.0) * 0.26 + pow(s, 64.0) * 0.3) * (1.0 - night * 0.7);
  c = mix(c, vec3(1.0, 0.97, 0.86) * mix(1.7, 1.15, night), smoothstep(0.9988, 0.9993, s));
  if (d.y > 0.02) {
    vec2 p = d.xz / (d.y + 0.16) * 1.5 + time * 0.004;
    float k = smoothstep(1.0 - cloud, 1.35 - cloud * 0.7, fbm(p) * 1.25) * smoothstep(0.02, 0.2, d.y);
    c = mix(c, mix(mix(low, vec3(1.0), 0.35), mid, night), k * mix(0.75, 0.3, night));
    vec2 g = floor(d.xz / (d.y + 0.3) * 190.0);
    c += step(0.9975, h(g)) * night * (1.0 - k) * smoothstep(0.1, 0.4, d.y) * 0.8;
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      }),
    );
    // Drawn after everything solid, so the clouds are only worked out where the sky actually shows.
    this.dome.renderOrder = 10;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);

    const drops = quality === "high" ? 1400 : 600;
    const pos = new Float32Array(drops * 6);
    for (let i = 0; i < drops; i++) {
      const [x, y, z] = [(Math.random() - 0.5) * 44, Math.random() * 22, (Math.random() - 0.5) * 44];
      pos.set([x, y, z, x + 0.05, y - 0.75, z], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#cfe0f2", transparent: true, opacity: 0.34, fog: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);

    if (glow) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.6, 0.92);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.setMood(this.light, this.weather);
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(this.ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 74 : 62;
    this.camera.updateProjectionMatrix();
  }

  setMood(light: Light, weather: Weather) {
    this.light = light;
    this.weather = weather;
    const m = MOODS[light];
    const grey = weather === "clear" ? 0 : weather === "rain" ? 0.55 : 0.4;
    const haze = new THREE.Color(light === "night" ? "#2c3350" : "#aab2bd");
    const mix = (c: string, k = grey) => new THREE.Color(c).lerp(haze, k);
    const u = this.dome.material.uniforms;
    u.top.value.copy(mix(m.top));
    u.mid.value.copy(mix(m.mid));
    u.low.value.copy(mix(m.low));
    u.sun.value.copy(mix(m.sun, grey * 0.6)).multiplyScalar(1 - grey);
    u.night.value = light === "night" ? 1 : 0;
    u.cloud.value = weather === "clear" ? 0.46 : 0.85;
    this.sun.color.set(m.sun);
    this.sun.intensity = m.power * (1 - grey * 0.75);
    this.fill.color.copy(mix(m.sky));
    this.fill.groundColor.set(m.ground);
    this.fill.intensity = m.fill * (1 + grey * 0.35);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(mix(m.low).lerp(mix(m.mid), 0.35));
    fog.density = m.fog * (weather === "fog" ? 4.2 : weather === "rain" ? 1.9 : 1);
    this.renderer.toneMappingExposure = m.exposure;
    this.rain.visible = weather === "rain";
    this.wet = weather === "rain" ? 1 : 0;
    if (this.bloom) this.bloom.strength = light === "night" ? 0.42 : light === "dusk" ? 0.3 : 0.16;
    this.onMood?.(clamp(m.lit + grey * 0.4, 0, 1), this.wet);
  }

  /** Tyre grip under the current weather, 1 on a dry road. */
  get grip() {
    return this.weather === "rain" ? 0.62 : 1;
  }

  render(dt: number, focus: THREE.Vector3) {
    const m = MOODS[this.light];
    const az = this.light === "dawn" ? 0.35 : this.light === "dusk" ? Math.PI + 0.45 : 2.3;
    const el = (m.height * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    this.dome.material.uniforms.dir.value.copy(dir);
    this.dome.material.uniforms.time.value += dt;
    this.dome.position.copy(this.camera.position);
    // Snap the shadow box to its own texels so shadow edges do not crawl as the player moves.
    const step = 190 / 1024;
    this.sun.target.position.set(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step);
    this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 230);
    this.face.position.copy(this.camera.position).y += 3;
    this.face.target.position.set(focus.x, 1, focus.z);
    if (this.rain.visible) {
      this.rain.position.set(this.camera.position.x, this.camera.position.y - 9 - ((performance.now() / 1000) * 26) % 7, this.camera.position.z);
    }
    this.pace.begin();
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    this.pace.end(dt);
    if (this.warming && --this.warming.frames <= 0) {
      this.scene.remove(this.warming.kit);
      this.warming = undefined;
    }
  }

  /** Compiles the shaders of things that only appear later, under the street where nobody sees them. */
  warm(kit: THREE.Object3D, x: number, z: number) {
    kit.position.set(x, -40, z);
    // Never culled, so the shadow pass draws them as well: shadows have shaders of their own.
    kit.traverse((o) => (o.frustumCulled = false));
    this.scene.add(kit);
    const rain = this.rain.visible;
    this.rain.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.rain.visible = rain;
    this.warming = { kit, frames: 3 };
  }

  private smallerShadows() {
    const s = this.sun.shadow;
    if (s.mapSize.x <= 1024) return false;
    s.mapSize.setScalar(1024);
    s.map?.dispose();
    s.map = null;
    return true;
  }
}

/**
 * Keeps each frame inside its budget by lowering the resolution, never the gameplay.
 * It reads how long the graphics card really took where the browser allows it, and otherwise the frame times.
 * Changes are rare and in clear steps: a resize itself costs a frame, and resolution that keeps moving looks broken.
 */
class Pace {
  private gl: WebGL2RenderingContext;
  private timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private open: WebGLQuery | null = null;
  private waiting: WebGLQuery[] = [];
  private gpu: number[] = [];
  private frames: number[] = [];
  private clock = -2;
  private steps: number[];
  private level = 0;
  private strikes = 0;
  private calm = 0;
  /** How many times each level has proved too slow: twice, and it is never tried again. */
  private failed: number[];

  constructor(
    renderer: THREE.WebGLRenderer,
    top: number,
    private setRatio: (r: number) => void,
    private lastResort: () => boolean,
  ) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.timer = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.steps = [top];
    while (this.steps.at(-1)! * 0.86 > 0.6) this.steps.push(+(this.steps.at(-1)! * 0.86).toFixed(3));
    this.failed = this.steps.map(() => 0);
  }

  begin() {
    if (!this.timer || this.open || this.waiting.length > 3) return;
    this.open = this.gl.createQuery();
    if (this.open) this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.open);
  }

  end(dt: number) {
    const { gl, timer } = this;
    if (timer && this.open) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      this.waiting.push(this.open);
      this.open = null;
    }
    while (timer && this.waiting.length && gl.getQueryParameter(this.waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.waiting.shift()!;
      const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) this.gpu.push(ms);
    }
    // A tab in the background, or a city being built, says nothing about the graphics card.
    if (dt > 0.25 || document.hidden) return;
    this.frames.push(dt * 1000);
    this.clock += dt;
    if (this.clock < 1) return;
    this.clock = 0;
    const gpu = this.gpu.length > 20 ? median(this.gpu) : 0;
    const frame = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.gpu = [];
    this.frames = [];
    // 60 frames a second leaves 16.7 ms, and the browser needs some of the graphics card too.
    const slow = gpu ? gpu > 13 : frame > 19.5;
    const easy = gpu ? gpu < 7.5 : false;
    if (slow) {
      this.calm = 0;
      if (++this.strikes < 2) return;
      this.strikes = 0;
      this.failed[this.level]++;
      if (this.level < this.steps.length - 1) this.move(this.level + 1);
      else this.lastResort();
    } else {
      this.strikes = 0;
      this.calm = easy ? this.calm + 1 : 0;
      if (this.calm >= 6 && this.level > 0 && this.failed[this.level - 1] < 2) this.move(this.level - 1);
    }
  }

  private move(level: number) {
    this.level = level;
    this.calm = 0;
    this.clock = -1;
    this.setRatio(this.steps[level]);
  }
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

/** What the light should be like right now in the real place. */
export function lightAt(lon: number, now = new Date()): Light {
  const h = (now.getUTCHours() + now.getUTCMinutes() / 60 + lon / 15 + 24) % 24;
  return h < 5.3 || h >= 19.2 ? "night" : h < 7.6 ? "dawn" : h < 16.6 ? "day" : "dusk";
}
