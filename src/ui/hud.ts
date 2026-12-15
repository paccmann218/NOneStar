import type { City } from "../world/city.ts";
import type { Pt } from "../geo/tiles.ts";
import { el, stars } from "./phone.ts";

const ROAD: Record<string, string> = { motorway: "#f4f1ea", trunk: "#f4f1ea", primary: "#f4f1ea", secondary: "#e6e0d2", tertiary: "#cfc9bb", minor: "#8d8f92", service: "#66696e" };

/** Everything on screen that is not the phone. */
export class Hud {
  root = el("div", "hud");
  private street = el("b");
  private area = el("span");
  private wanted = el("div", "wanted");
  private fame = el("div", "fame");
  private goal = el("div", "goal");
  private prompt = el("div", "prompt");
  private feed = el("div", "feed");
  private radio = el("div", "radio");
  private banner = el("div", "banner");
  private map = el("canvas", "map");
  private tiles?: HTMLCanvasElement;
  private scale = 0.9;
  private half = 0;
  private said: [string, string, string] = ["", "", ""];

  constructor() {
    this.map.width = this.map.height = 360;
    for (let i = 0; i < 5; i++) this.wanted.append(el("i", "", "★"));
    this.goal.setAttribute("aria-live", "polite");
    this.root.append(
      el("div", "where", undefined, [this.street, this.area]),
      el("div", "score", undefined, [this.wanted, this.fame]),
      this.feed, this.radio, this.map, this.goal, this.prompt, this.banner,
    );
  }

  setCity(city: City, radius: number) {
    this.half = radius + 60;
    const size = Math.round(this.half * 2 * this.scale);
    const c = (this.tiles = document.createElement("canvas"));
    c.width = c.height = size;
    const x = c.getContext("2d")!;
    const at = (v: number) => (v + this.half) * this.scale;
    x.fillStyle = "#2a2d31";
    x.fillRect(0, 0, size, size);
    x.fillStyle = "#3d4146";
    for (const b of city.buildings) {
      x.beginPath();
      b.ring.forEach((p, i) => x[i ? "lineTo" : "moveTo"](at(p[0]), at(p[1])));
      x.fill();
    }
    x.lineCap = "round";
    for (const e of [...city.graph.edges].sort((a, b) => a.width - b.width)) {
      if (!ROAD[e.cls]) continue;
      x.strokeStyle = ROAD[e.cls];
      x.lineWidth = Math.max(2, e.width * this.scale * 0.8);
      x.beginPath();
      x.moveTo(at(e.a.x), at(e.a.z));
      x.lineTo(at(e.b.x), at(e.b.z));
      x.stroke();
    }
  }

  setPlace(street: string, area: string) {
    if (this.said[0] !== street + area) {
      this.said[0] = street + area;
      this.street.textContent = street || area;
      this.area.textContent = street ? area : "";
    }
  }
  setHeat(heat: number, hiding: boolean) {
    [...this.wanted.children].forEach((s, i) => (s.className = heat >= i + 1 ? "on" : heat > i ? "half" : ""));
    this.wanted.classList.toggle("hiding", hiding && heat > 0);
  }
  setFame(n: number) {
    const t = `${n.toLocaleString()} fame`;
    if (this.fame.textContent !== t) this.fame.textContent = t;
  }
  setGoal(text: string, step = "") {
    if (this.said[1] === text + step) return;
    this.said[1] = text + step;
    this.goal.replaceChildren(...(text ? [el("small", "", step), el("b", "", text)] : []));
    this.goal.classList.remove("in");
    void this.goal.offsetWidth;
    if (text) this.goal.classList.add("in");
  }
  /** progress from 0 to 1 fills the prompt while a button is held. */
  setPrompt(key: string, text = "", progress = 0) {
    if (this.said[2] !== key + text) {
      this.said[2] = key + text;
      this.prompt.replaceChildren(...(key ? [el("kbd", "", key), el("span", "", text)] : []));
    }
    this.prompt.style.setProperty("--p", `${progress * 100}%`);
  }

  /** A bystander has posted about you. */
  review(n: number, text: string) {
    const card = el("div", "verdict", undefined, [el("b", "", stars(n)), el("span", "", text)]);
    this.feed.prepend(card);
    while (this.feed.childElementCount > 4) this.feed.lastChild!.remove();
    setTimeout(() => card.classList.add("out"), 6500);
    setTimeout(() => card.remove(), 7000);
  }
  onAir(text: string) {
    this.radio.replaceChildren(el("b", "", "ON AIR"), el("span", "", text));
    this.radio.classList.add("in");
    setTimeout(() => this.radio.classList.remove("in"), 4500 + text.length * 55);
  }
  shout(text: string, sub = "", tone = "") {
    this.banner.className = `banner ${tone}`;
    this.banner.replaceChildren(el("b", "", text), el("span", "", sub));
    void this.banner.offsetWidth;
    this.banner.classList.add("in");
    setTimeout(() => this.banner.classList.remove("in"), 2900);
  }

  drawMap(p: { x: number; z: number; a: number }, route: Pt[], marks: { x: number; z: number; color: string; big?: boolean }[]) {
    const c = this.map.getContext("2d")!;
    const S = this.map.width;
    const zoom = 1.5;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath();
    c.arc(S / 2, S / 2, S / 2 - 4, 0, 7);
    c.clip();
    c.fillStyle = "#2a2d31";
    c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2 + 46);
    c.rotate(p.a - Math.PI);
    c.scale(zoom, zoom);
    c.translate(-p.x * this.scale, -p.z * this.scale);
    if (this.tiles) c.drawImage(this.tiles, -this.half * this.scale, -this.half * this.scale);
    if (route.length > 1) {
      c.strokeStyle = "#ffc21a";
      c.lineWidth = 5;
      c.lineJoin = c.lineCap = "round";
      c.beginPath();
      c.moveTo(p.x * this.scale, p.z * this.scale);
      for (const [x, z] of route.slice(1)) c.lineTo(x * this.scale, z * this.scale);
      c.stroke();
    }
    c.restore();
    // Marks stay inside the rim, so there is always a direction to follow.
    const cos = Math.cos(p.a - Math.PI);
    const sin = Math.sin(p.a - Math.PI);
    for (const m of marks) {
      const dx = (m.x - p.x) * this.scale * zoom;
      const dz = (m.z - p.z) * this.scale * zoom;
      let x = dx * cos - dz * sin;
      let y = dx * sin + dz * cos + 46;
      const r = Math.hypot(x, y);
      const max = S / 2 - 16;
      if (r > max) [x, y] = [(x / r) * max, (y / r) * max];
      c.fillStyle = m.color;
      c.strokeStyle = "#16181b";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(S / 2 + x, S / 2 + y, m.big ? 10 : 6, 0, 7);
      c.fill();
      c.stroke();
    }
    c.translate(S / 2, S / 2 + 46);
    c.fillStyle = "#fbf6e9";
    c.strokeStyle = "#16181b";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -15);
    c.lineTo(11, 12);
    c.lineTo(0, 6);
    c.lineTo(-11, 12);
    c.closePath();
    c.fill();
    c.stroke();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.strokeStyle = "#16181b";
    c.lineWidth = 7;
    c.beginPath();
    c.arc(S / 2, S / 2, S / 2 - 4, 0, 7);
    c.stroke();
  }
}
