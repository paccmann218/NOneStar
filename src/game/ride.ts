import * as THREE from "three";
import type { City } from "../world/city.ts";
import { autoRickshaw, paint, taxi } from "../world/models.ts";
import type { Region } from "../world/region.ts";
import { clamp, damp } from "../util.ts";

/** Anything round that takes up space. `bump` lets heavier things shove it. */
export interface Solid {
  x: number;
  z: number;
  r: number;
  bump?: (nx: number, nz: number, depth: number, loss: number) => void;
}

export interface Controls {
  /** -1 to 1 each. Steer is positive to the right. */
  go: number;
  steer: number;
  brake: boolean;
}

/** The player's vehicle: quick to turn, happy to slide, worse in the rain. */
export class Ride {
  x = 0;
  z = 0;
  a = 0;
  vx = 0;
  vz = 0;
  r = 1.05;
  group = new THREE.Group();
  /** Sideways slip in metres per second, for tyre noise and marks. */
  slip = 0;
  onCrash?: (force: number) => void;
  readonly top: number;
  private body: THREE.Mesh;
  private lean = 0;

  constructor(
    private city: City,
    region: Region,
  ) {
    const auto = region.ride === "auto";
    this.top = auto ? 19 : 23;
    this.body = new THREE.Mesh(auto ? autoRickshaw(...region.paint) : taxi(...region.paint), paint);
    this.body.castShadow = true;
    this.group.add(this.body);
    const lamp = new THREE.SpotLight("#fff0c4", 0, 34, 0.5, 0.6, 1.2);
    lamp.position.set(0, 1, 1.3);
    lamp.target.position.set(0, 0, 12);
    this.group.add(lamp, lamp.target);
    this.lamp = lamp;
  }
  readonly lamp: THREE.SpotLight;

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  get forward() {
    return this.vx * Math.sin(this.a) + this.vz * Math.cos(this.a);
  }

  put(x: number, z: number, a: number) {
    [this.x, this.z, this.a, this.vx, this.vz] = [x, z, a, 0, 0];
    this.draw(0);
  }

  bump = (nx: number, nz: number, depth: number, loss: number) => {
    this.x += nx * depth;
    this.z += nz * depth;
    const into = this.vx * nx + this.vz * nz;
    if (into < 0) {
      this.vx -= nx * into * (1 + loss * 0.4);
      this.vz -= nz * into * (1 + loss * 0.4);
      if (into < -2.5) this.onCrash?.(-into);
    }
  };

  update(dt: number, c: Controls | null, grip: number, solids: Solid[]) {
    const fx = Math.sin(this.a);
    const fz = Math.cos(this.a);
    let f = this.vx * fx + this.vz * fz;
    let l = this.vx * fz - this.vz * fx;
    const go = c?.go ?? 0;
    if (go > 0) f += (f < 0 ? 22 : 11 * (1 - Math.max(0, f) / this.top)) * go * dt;
    else if (go < 0) f += (f > 0 ? 20 : 8 * (1 - Math.min(0, f) / -7)) * go * dt;
    f *= Math.exp(-(c ? (go ? 0.05 : 0.7) : 2.6) * dt);
    if (c?.brake) f *= Math.exp(-1.5 * dt);
    const hold = (c?.brake ? 1.5 : 7.5) * grip;
    l *= Math.exp(-hold * dt);
    const bite = clamp(Math.abs(f) / 5, 0, 1) * (f < -0.3 ? -1 : 1);
    const turn = (c?.steer ?? 0) * bite * (c?.brake ? 2.7 : 2.15 - clamp(f / this.top, 0, 1) * 0.75);
    this.a -= turn * dt;
    // The body turns first and the momentum follows, which is what makes it slide.
    this.vx = fx * f + fz * l;
    this.vz = fz * f - fx * l;
    const nfx = Math.sin(this.a);
    const nfz = Math.cos(this.a);
    this.slip = Math.abs(this.vx * nfz - this.vz * nfx);
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    for (const s of [0.75, -0.75]) {
      const p = { x: this.x + nfx * s, z: this.z + nfz * s };
      const [ox, oz] = [p.x, p.z];
      const n = this.city.walls.push(p, this.r);
      if (n) {
        this.x += p.x - ox;
        this.z += p.z - oz;
        const into = this.vx * n.x + this.vz * n.z;
        if (into < 0) {
          this.vx -= n.x * into * 1.25;
          this.vz -= n.z * into * 1.25;
          this.vx *= 0.985;
          this.vz *= 0.985;
          if (into < -3) this.onCrash?.(-into);
        }
      }
    }
    for (const s of solids) {
      const d = Math.hypot(this.x - s.x, this.z - s.z);
      if (d < s.r + this.r && d > 0) this.bump((this.x - s.x) / d, (this.z - s.z) / d, s.r + this.r - d, 0.5);
    }
    this.lean = damp(this.lean, clamp(turn * this.speed * 0.006, -0.16, 0.16), 6, dt);
    this.draw(performance.now() / 1000);
  }

  private draw(t: number) {
    this.group.position.set(this.x, 0.12, this.z);
    this.group.rotation.set(0, this.a, 0);
    this.body.rotation.z = -this.lean;
    this.body.position.y = Math.sin(t * 42) * 0.006 + Math.sin(t * 9) * Math.min(0.015, this.speed * 0.001);
  }
}
