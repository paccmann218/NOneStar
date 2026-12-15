import * as THREE from "three";
import type { Area, Pt } from "../geo/tiles.ts";
import { projector } from "../geo/tiles.ts";
import { LiveContract } from "../openui/live.ts";
import { ask, stream, type Source } from "../openui/wire.ts";
import type { City } from "../world/city.ts";
import type { Region } from "../world/region.ts";
import type { Stage, Light } from "../world/stage.ts";
import type { Hud } from "../ui/hud.ts";
import type { Input, Press } from "../ui/input.ts";
import type { Phone } from "../ui/phone.ts";
import type { Sound } from "../ui/sound.ts";
import { clamp, damp, dist, pick, wrapAngle } from "../util.ts";
import { JobWorld, pinPlace, placesFromMap, type Place, type Step } from "./job.ts";
import { People, type Person } from "./people.ts";
import { Ride, type Solid } from "./ride.ts";
import { Board, Traffic } from "./traffic.ts";
import { Beacon, board, propGeometry, tag } from "./fx.ts";
import { paint } from "../world/models.ts";

export interface Where {
  lat: number;
  lon: number;
  area: string;
  city: string;
  country: string;
}
export interface Result {
  title: string;
  sign: string;
  caught: boolean;
  peak: number;
  fame: number;
  witnesses: number;
  reviews: { stars: number; text: string }[];
  photo: string;
  source: Source;
  seconds: number;
}

const FAME = "one-star:fame";
const USE_REACH = 9;

export class Game {
  fame = Number(localStorage.getItem(FAME)) || 0;
  people: People;
  traffic: Traffic;
  board: Board;
  ride: Ride;
  job: JobWorld;
  driving = true;
  onResult?: (r: Result) => void;
  private me!: Person;
  private walk = { vx: 0, vz: 0 };
  private cam = { yaw: 0, pitch: 0.2, idle: 9, shake: 0, d: 8 };
  private doc?: LiveContract;
  private places: Place[] = [];
  private abort = new AbortController();
  private source: Source = "sample";
  private sign = "";
  private risk = 1;
  /** Which sample contract comes next, when there is no live one. */
  turn = Math.floor(Math.random() * 3);
  private seen: string[] = [];
  /** Which step is being played, or -1 while there is no job. */
  private at = -1;
  private ready = false;
  private hold = 0;
  private honks = 0;
  private heat = 0;
  private peak = 0;
  private hidden = 0;
  private grabbed = 0;
  private witnesses = 0;
  private posted: { stars: number; text: string }[] = [];
  private queue: { at: number; heat: number }[] = [];
  private photo = "";
  private snap = 0;
  private route: Pt[] = [];
  private rerouted = 0;
  private started = 0;
  private pranked = -99;
  private t = 0;
  private finished = false;

  constructor(
    private stage: Stage,
    private city: City,
    private area: Area,
    private region: Region,
    readonly where: Where,
    private light: Light,
    private ui: { phone: Phone; hud: Hud; input: Input; sound: Sound },
  ) {
    const high = stage.quality === "high";
    this.people = new People(city, high ? 70 : 40);
    this.traffic = new Traffic(city, region, high ? 30 : 16);
    this.board = new Board(city, () => this.job.solids);
    this.ride = new Ride(city, region);
    this.job = new JobWorld(city, this.people, high ? 18 : 10);
    stage.scene.add(this.people.group, this.traffic.group, this.board.group, this.ride.group, this.job.group);
    // In front of the camera and near enough to notice. Fog hides the rest.
    this.people.inView = this.traffic.inView = (x, z) => {
      const c = stage.camera.position;
      const [dx, dz] = [x - c.x, z - c.z];
      const d = Math.hypot(dx, dz);
      return d < 170 && (dx * Math.sin(this.cam.yaw) + dz * Math.cos(this.cam.yaw)) / (d || 1) > 0.5;
    };

    this.job.onSky = (w) => {
      if (w !== stage.weather) stage.setMood(this.light, w);
    };
    this.job.onRadio = (t) => ui.hud.onAir(t);
    this.traffic.onHonk = (x, z) => ui.sound.farHorn(dist(x, z, this.pos.x, this.pos.z));
    this.ride.onCrash = (f) => {
      this.cam.shake = Math.min(0.5, f * 0.035);
      ui.sound.thud(f);
    };
    ui.input.onPress = (p) => this.press(p);
    ui.hud.setFame(this.fame);

    // Park on a proper street near the point that was asked for, on the local side of the road.
    const road = city.graph.nearest(0, 0, { r: 600, ok: (e) => e.drivable && e.cls !== "service" && e.len > 18 }) ?? city.graph.nearest(0, 0, { r: 800 });
    if (!road) throw new Error("There are no streets to drive on here. Try somewhere more built up.");
    const { a, b, len, width } = road.edge;
    const [ux, uz] = [(b.x - a.x) / len, (b.z - a.z) / len];
    const off = width * 0.24 * (region.left ? 1 : -1);
    this.ride.put(road.x + uz * off, road.z - ux * off, Math.atan2(ux, uz));
    this.cam.yaw = this.ride.a;
    this.me = this.people.add({ x: this.ride.x, z: this.ride.z, pose: "drive", look: ["#8a5a2b", "#24303f", "#a86e48", "#17120f"], scale: 1 })!;

    // One of everything a job can put on the street, drawn once out of sight while the city loads.
    // Otherwise the first of each kind freezes the frame it appears in, which is always the dramatic one.
    const kit = new THREE.Group();
    const pile = new THREE.InstancedMesh(propGeometry("potato"), paint, 1);
    pile.castShadow = true;
    const beam = new Beacon();
    beam.show(0, 0);
    kit.add(board("ONE STAR", 2, 0.4, ["#ffc21a", "#1b1b1e"]), tag("ONE STAR"), beam.group, pile, this.board.model().mesh);
    stage.warm(kit, this.ride.x, this.ride.z);
  }

  /** Where the player is, in or out of the vehicle. */
  get pos() {
    return this.driving ? this.ride : this.me;
  }
  get speed() {
    return this.driving ? this.ride.speed : Math.hypot(this.walk.vx, this.walk.vz);
  }
  get step(): Step | undefined {
    return this.ready ? this.job.steps[this.at] : undefined;
  }

  // ── Contracts ──

  async next() {
    this.abort.abort();
    this.doc?.stop();
    this.abort = new AbortController();
    const { signal } = this.abort;
    const { phone, sound, hud } = this.ui;
    Object.assign(this, { at: -1, ready: false, heat: 0, peak: 0, hidden: 0, witnesses: 0, posted: [], queue: [], photo: "", snap: 0, honks: 0, hold: 0, finished: false, route: [] });
    this.board.clear();
    this.job.reset([]);
    hud.setGoal("Someone nearby is typing an angry review", "Incoming");
    phone.waiting("Reading reviews");
    phone.toggle(true);

    const start = () => {
      this.doc?.stop();
      const doc: LiveContract = new LiveContract(
        Object.fromEntries(["foot_traffic", "opening_hours", "weather"].map((name) => [name, (a: Record<string, unknown>) => this.query(name, a)])),
        (c, streaming) => {
          if (doc !== this.doc) return;
          phone.draw(c, streaming);
          this.sign = String(c.street.find((p) => p.type === "Target")?.props.sign ?? this.sign);
          this.risk = Number(c.phone.find((p) => p.type === "Plan" && p.props.chosen)?.props.risk) || this.risk;
          this.job.sync(c, streaming);
        },
      );
      this.doc = doc;
      phone.begin(doc);
      return doc;
    };

    try {
      for await (const m of stream("contract", { ...this.where, seen: this.seen, turn: this.turn }, signal)) {
        if (m.t === "meta") {
          this.source = m.source;
          const { toLocal } = projector(this.area.origin);
          const pinned = (m.spots ?? []).map((s) => pinPlace(this.city, s.id, s, ...toLocal(s))).filter((p) => p !== null);
          this.places = pinned.length > 2 ? pinned : placesFromMap(this.city, this.area, this.pos);
          if (this.places.length < 2) throw new Error("no places");
          this.job.reset(this.places);
          start();
          phone.setSource(m.source, m.receipts, m.reason, m.writer);
          sound.buzz();
        } else if (m.t === "text") this.doc?.append(m.d);
        else if (m.t === "error") throw new Error(m.message);
      }
      this.doc?.finish();
      if (!this.job.steps.length) throw new Error("empty contract");
      const gid = this.places.find((p) => p.id === "p1")?.gid;
      if (gid) this.seen.push(gid);
      this.turn++;
      this.ready = this.job.locked = true;
      this.started = this.t;
      this.at = 0;
      if (innerWidth < 700) setTimeout(() => phone.toggle(false), 4200);
    } catch (e) {
      if (signal.aborted) return;
      console.error(e);
      phone.waiting("No signal");
      hud.setGoal("Press N to try for another contract", "The line dropped");
      this.finished = true;
    }
  }

  private async query(name: string, a: Record<string, unknown>) {
    const p = this.places.find((x) => x.id === a.place) ?? this.places[0];
    const r = await ask(name, { lat: p?.lat ?? this.where.lat, lon: p?.lon ?? this.where.lon, country: this.where.country, gid: this.source === "sample" ? undefined : p?.gid });
    this.ui.phone.addReceipts(r.receipts);
    return r.value;
  }

  /** Right after the prank, the model rewrites a few lines and the street changes around the player. */
  private async twist() {
    const doc = this.doc;
    if (!doc) return;
    try {
      let text = "";
      const facts = { program: doc.program, source: this.source, stars: Math.ceil(this.heat), witnesses: this.witnesses, ride: this.region.rideName, street: this.city.graph.nameAt(this.pos.x, this.pos.z) };
      for await (const m of stream("twist", facts, this.abort.signal)) if (m.t === "text") text += m.d;
      if (doc !== this.doc || this.step?.verb !== "escape") return;
      doc.patch(text);
      this.ui.sound.buzz();
    } catch {
      // The getaway works without a twist.
    }
  }

  // ── Input ──

  private press(p: Press) {
    const { phone, hud, sound } = this.ui;
    if (p === "one") phone.choose(0);
    if (p === "two") phone.choose(1);
    if (p === "code") phone.flip();
    if (p === "phone") phone.toggle();
    if (p === "mute") sound.mute();
    if (p === "next" && (this.finished || this.at < 0)) void this.next();
    if (p === "horn" && this.driving) {
      sound.horn();
      const s = this.step;
      if (s?.verb === "honk" && s.place && dist(this.pos.x, this.pos.z, s.place.x, s.place.z) < 24) {
        this.honks++;
        this.mischief(0.12);
        if (this.honks >= s.count) this.advance();
      }
    }
    if (p === "ride") {
      if (this.driving) {
        if (this.ride.speed > 4) return hud.setPrompt("F", "Slow down first");
        const side = this.region.left ? 1 : -1; // step out on the kerb side
        const spot = { x: this.ride.x + Math.cos(this.ride.a) * 1.7 * side, z: this.ride.z - Math.sin(this.ride.a) * 1.7 * side };
        this.city.walls.push(spot, 0.35);
        Object.assign(this.me, spot, { a: this.ride.a, pose: "stand" });
        this.walk = { vx: 0, vz: 0 };
        this.driving = false;
      } else if (dist(this.me.x, this.me.z, this.ride.x, this.ride.z) < 4) {
        this.driving = true;
        this.me.pose = "drive";
      }
    }
  }

  // ── Rules ──

  private advance() {
    this.ui.sound.pick();
    this.hold = this.honks = 0;
    this.route = [];
    this.at++;
    if (this.at >= this.job.steps.length) this.finish(false);
  }

  /** Everyone who can see you right now writes it up. */
  private mischief(strength: number) {
    const { x, z } = this.pos;
    let n = 0;
    for (const p of this.people.list) {
      if (p === this.me || p.saw || !p.shown) continue;
      const guard = !!p.post?.guard;
      if (dist(p.x, p.z, x, z) > (guard ? 36 : 26) || this.city.walls.clear(p.x, p.z, x, z) < 1) continue;
      p.saw = true;
      p.way = undefined;
      p.post ??= { x: p.x, z: p.z, guard: false, placeId: "" };
      p.pose = guard ? "guard" : Math.random() < 0.72 ? "film" : "cheer";
      this.queue.push({ at: this.t + 0.5 + n * 0.55 + Math.random() * 0.5, heat: (guard ? 0.55 : 0.2) * (0.6 + strength) });
      n++;
    }
  }

  private finish(caught: boolean) {
    if (this.finished) return;
    this.finished = true;
    const won = Math.round((100 * this.risk + this.witnesses * 15 + Math.ceil(this.peak) * 40) * (caught ? 0.5 : 1));
    this.fame += won;
    localStorage.setItem(FAME, String(this.fame));
    const { hud, sound } = this.ui;
    hud.setFame(this.fame);
    hud.setPrompt("");
    hud.setGoal("");
    this.job.beacon.hide();
    this.heat = 0;
    this.board.clear();
    if (caught) {
      hud.shout("ONE-STARRED", "The Review Board has published its findings.", "bad");
      sound.lose();
    } else {
      hud.shout("JUSTICE SERVED", `+${won} fame`, "good");
      sound.win();
    }
    const result: Result = {
      title: this.ui.phone.root.querySelector("h2")?.textContent ?? "", sign: this.sign, caught, peak: Math.max(1, Math.min(5, Math.ceil(this.peak))),
      fame: won, witnesses: this.witnesses, reviews: this.posted.slice(), photo: this.photo, source: this.source, seconds: Math.round(this.t - this.started),
    };
    setTimeout(() => this.onResult?.(result), 2300);
  }

  private rules(dt: number) {
    const { hud, input, sound } = this.ui;
    const { x, z } = this.pos;
    const touch = input.touch;
    const s = this.step;

    for (const q of [...this.queue]) {
      if (q.at > this.t) continue;
      this.queue.splice(this.queue.indexOf(q), 1);
      this.witnesses++;
      const before = Math.floor(this.heat);
      this.heat = Math.min(5, this.heat + q.heat);
      this.peak = Math.max(this.peak, this.heat);
      if (Math.floor(this.heat) > before) sound.star();
      const list = this.job.verdicts;
      if (list.length && this.posted.length < 12) {
        const v = list[this.posted.length % list.length];
        if (this.posted.length < list.length) hud.review(v.stars, v.text);
        this.posted.push(v);
      }
    }

    const safe = this.heat > 0 && this.t > this.pranked + 6 && !this.board.sees && this.board.nearest > 30;
    if (this.heat > 0) {
      this.hidden = safe ? this.hidden + dt : 0;
      if (this.hidden > 2.5) this.heat = Math.max(0, this.heat - dt * 0.5);
      this.grabbed = this.board.grab < 4.2 && this.speed < 2 ? this.grabbed + dt : Math.max(0, this.grabbed - dt);
      if (this.grabbed > 2.4) return this.finish(true);
    } else this.grabbed = 0;
    hud.setHeat(this.heat, safe);

    if (!s || this.finished) return hud.setPrompt("");
    const label = `Step ${this.at + 1} of ${this.job.steps.length}`;
    let goal: { x: number; z: number } | undefined = s.place;
    let prompt: [string, string, number?] = this.grabbed > 0.2 ? ["!", "Move! They are reading you your reviews", this.grabbed / 2.4] : ["", ""];

    if (s.verb === "collect") {
      const items = this.job.stash(s.stash);
      const left = items.filter((i) => !i.taken);
      if (this.job.collect(x, z, this.driving ? 2.8 : 2)) sound.pick();
      goal = left.sort((a, b) => dist(a.x, a.z, x, z) - dist(b.x, b.z, x, z))[0];
      hud.setGoal(s.text, `${label}, ${items.length - left.length}/${items.length}`);
      if (!items.some((i) => !i.taken)) return this.advance();
    } else if (s.verb === "go") {
      hud.setGoal(s.text, label);
      if (goal && dist(x, z, goal.x, goal.z) < 10) return this.advance();
    } else if (s.verb === "honk") {
      hud.setGoal(s.text, `${label}, ${this.honks}/${s.count}`);
      if (goal && dist(x, z, goal.x, goal.z) < 24) prompt = this.driving ? [touch ? "HORN" : "H", "Honk like you mean it", this.honks / s.count] : [touch ? "IN / OUT" : "F", "You need your horn for this"];
    } else if (s.verb === "prank") {
      hud.setGoal(s.text, label);
      if (goal && dist(x, z, goal.x, goal.z) < USE_REACH) {
        const still = this.speed < 2.5;
        this.hold = input.using && still ? this.hold + dt : Math.max(0, this.hold - dt * 2);
        prompt = [touch ? "DO IT" : "E", still ? "Hold to deliver justice" : "Stop the vehicle first", this.hold / 1.4];
        if (this.hold > 1.4) {
          this.job.rain(s.place!);
          sound.dump();
          this.snap = this.t + 1.15;
          this.heat = Math.max(this.heat, 1);
          this.pranked = this.t;
          this.peak = Math.max(this.peak, 1);
          this.mischief(0.7);
          this.advance();
          void this.twist();
          return;
        }
      } else this.hold = 0;
    } else if (s.verb === "escape") {
      hud.setGoal(s.text, safe ? "Stay out of sight" : label);
      goal = undefined;
      if (this.heat <= 0 && !this.queue.length) return this.advance();
    }
    hud.setPrompt(prompt[0], prompt[1], clamp(prompt[2] ?? 0, 0, 1));
    if (goal) this.job.beacon.show(goal.x, goal.z);
    else this.job.beacon.hide();
    if (goal && this.t > this.rerouted) {
      this.rerouted = this.t + 0.7;
      this.route = dist(x, z, goal.x, goal.z) > 18 ? [...this.city.graph.route(x, z, goal.x, goal.z), [goal.x, goal.z]] : [[x, z], [goal.x, goal.z]];
    } else if (!goal) this.route = [];
  }

  // ── Frame ──

  update(dt: number) {
    this.t += dt;
    const { input, hud, sound } = this.ui;
    input.update();
    if (this.driving && this.job.smash(this.ride.x, this.ride.z, this.ride.vx, this.ride.vz)) {
      this.ride.vx *= 0.82;
      this.ride.vz *= 0.82;
      this.cam.shake = 0.4;
      sound.thud(9);
    }
    const solids: Solid[] = this.job.solids;
    if (this.driving) {
      this.ride.update(dt, { go: input.y, steer: input.x, brake: input.brake }, this.stage.grip, solids);
      const [fx, fz] = [Math.sin(this.ride.a), Math.cos(this.ride.a)];
      Object.assign(this.me, { x: this.ride.x + fx * 0.12, z: this.ride.z + fz * 0.12, a: this.ride.a });
      if (this.ride.slip > 3 || (input.brake && this.ride.speed > 6)) {
        const dust = new THREE.Color(this.stage.weather === "rain" ? "#9fb2c4" : "#c9b394");
        for (const s of [-0.5, 0.5]) this.job.puffs.add(this.ride.x - fx * 0.9 + fz * s, 0.35, this.ride.z - fz * 0.9 - fx * s, dust, 1.4, 1.2);
      }
    } else {
      this.stroll(dt, solids);
      this.ride.update(dt, null, this.stage.grip, solids);
    }
    const edge = this.area.radius - 25;
    const far = Math.hypot(this.pos.x, this.pos.z);
    if (far > edge) {
      this.pos.x *= edge / far;
      this.pos.z *= edge / far;
      hud.setPrompt("!", "The city carries on. Your contract does not.");
    }

    const me: Solid & { speed: number } = { x: this.pos.x, z: this.pos.z, r: this.driving ? 1.15 : 0.4, speed: this.speed };
    if (this.driving) me.bump = this.ride.bump;
    this.traffic.update(dt, me, this.stage.quality === "high" ? 28 : 14);
    // A few seconds of grace after the prank: enjoy the view, then run.
    this.board.update(dt, me, this.heat > 0 && this.t > this.pranked + 4 ? Math.ceil(this.heat) : 0);
    this.people.stroll(me.x, me.z, this.stage.quality === "high" ? 26 : 12);
    this.people.update(dt, me);
    this.job.mess.update(dt, [me, ...this.board.vans.map((v) => ({ x: v.x, z: v.z, speed: v.v }))]);
    this.rules(dt);
    this.job.update(dt, this.t, me);

    this.ride.lamp.intensity = this.driving && (this.stage.light === "night" || this.stage.light === "dusk") ? 22 : 0;
    this.camera(dt);
    hud.setPlace(this.city.graph.nameAt(me.x, me.z), this.where.area);
    hud.drawMap({ x: me.x, z: me.z, a: this.driving ? this.ride.a : this.cam.yaw }, this.route, [
      ...this.board.vans.map((v) => ({ x: v.x, z: v.z, color: Math.sin(this.t * 12) > 0 ? "#e0341f" : "#fbf6e9", big: true })),
      ...(this.job.beacon.group.visible ? [{ x: this.job.beacon.group.position.x, z: this.job.beacon.group.position.z, color: "#ffc21a", big: true }] : []),
      ...(this.driving ? [] : [{ x: this.ride.x, z: this.ride.z, color: "#19a06a" }]),
    ]);
    sound.frame({
      driving: this.driving, speed: this.ride.speed, top: this.ride.top, slip: this.ride.slip, t: this.t, rain: this.stage.weather === "rain",
      chase: this.board.vans.length ? clamp(1 - this.board.nearest / 130, 0.05, 1) : 0,
    });
  }

  /** Call right after the frame is drawn: the evidence photo is whatever was on screen. */
  afterRender(canvas: HTMLCanvasElement) {
    if (!this.snap || this.t < this.snap) return;
    this.snap = 0;
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 700;
    const k = Math.max(c.width / canvas.width, c.height / canvas.height);
    c.getContext("2d")!.drawImage(canvas, (c.width - canvas.width * k) / 2, (c.height - canvas.height * k) / 2, canvas.width * k, canvas.height * k);
    // Encoded off the main thread: toDataURL here froze the chase for 80 ms.
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const r = new FileReader();
        r.onload = () => (this.photo = String(r.result));
        r.readAsDataURL(blob);
      },
      "image/jpeg",
      0.86,
    );
  }

  private stroll(dt: number, solids: Solid[]) {
    const { input } = this.ui;
    const m = this.me;
    const l = Math.min(1, Math.hypot(input.x, input.y));
    const top = input.run ? 7.4 : 4.4;
    const [fx, fz] = [Math.sin(this.cam.yaw), Math.cos(this.cam.yaw)];
    const wx = (fx * input.y - fz * input.x) * top;
    const wz = (fz * input.y + fx * input.x) * top;
    this.walk.vx = damp(this.walk.vx, wx, 10, dt);
    this.walk.vz = damp(this.walk.vz, wz, 10, dt);
    m.x += this.walk.vx * dt;
    m.z += this.walk.vz * dt;
    this.city.walls.push(m, 0.36);
    for (const s of [...solids, { x: this.ride.x, z: this.ride.z, r: 0.9 }]) {
      const d = dist(m.x, m.z, s.x, s.z);
      if (d < s.r + 0.36 && d > 0) {
        m.x += ((m.x - s.x) / d) * (s.r + 0.36 - d);
        m.z += ((m.z - s.z) / d) * (s.r + 0.36 - d);
      }
    }
    if (l > 0.1) m.a += wrapAngle(Math.atan2(wx, wz) - m.a) * Math.min(1, dt * 11);
    m.pose = this.speed > 0.5 ? "walk" : this.hold > 0 ? "cheer" : "stand";
    m.speed = Math.max(1, this.speed * 0.5);
  }

  private camera(dt: number) {
    const { input } = this.ui;
    const c = this.cam;
    const moved = Math.abs(input.look.x) + Math.abs(input.look.y) > 0.5;
    c.yaw -= input.look.x * 0.0052;
    c.pitch = clamp(c.pitch + input.look.y * 0.0036, -0.05, 1.1);
    input.look.x = input.look.y = 0;
    c.idle = moved ? 0 : c.idle + dt;
    if (c.idle > 1.1) {
      const back = this.driving && this.ride.forward < -1.5;
      const want = this.driving ? (back ? c.yaw : this.ride.a) : Math.abs(wrapAngle(this.me.a - c.yaw)) < 2.4 && this.speed > 1 ? this.me.a : c.yaw;
      c.yaw += wrapAngle(want - c.yaw) * (1 - Math.exp(-(this.driving ? 1.2 + this.ride.speed * 0.16 : 1.1) * dt));
      c.pitch = damp(c.pitch, this.driving ? 0.2 : 0.17, 1.4, dt);
    }
    const p = this.pos;
    const [fx, fz] = [Math.sin(c.yaw), Math.cos(c.yaw)];
    const want = (this.driving ? 7 + this.ride.speed * 0.09 : 4.7) * (innerWidth < innerHeight ? 1.25 : 1);
    const flat = Math.cos(c.pitch) * want;
    const open = this.city.walls.clear(p.x, p.z, p.x - fx * flat, p.z - fz * flat, 0.5);
    c.d = open < c.d ? Math.max(0.16, open) : damp(c.d, open, 3, dt);
    c.shake = damp(c.shake, 0, 6, dt);
    const j = () => (Math.random() - 0.5) * c.shake;
    const y = (this.driving ? 1.75 : 1.55) + Math.sin(c.pitch) * want + (1 - c.d) * 1.6;
    const cam = this.stage.camera;
    cam.position.set(p.x - fx * flat * c.d + j(), Math.max(0.6, y) + j(), p.z - fz * flat * c.d + j());
    cam.lookAt(p.x + fx * 3.4, this.driving ? 1.75 : 1.6, p.z + fz * 3.4);
  }

  dispose() {
    this.abort.abort();
    this.doc?.stop();
    this.stage.scene.remove(this.people.group, this.traffic.group, this.board.group, this.ride.group, this.job.group);
  }

  /** A tip for someone who has just arrived. */
  static hint(touch: boolean) {
    return pick(touch ? ["Left thumb drives. DRIFT slides."] : ["WASD drives. Space slides. F gets in and out. H is the horn."], 0);
  }
}
