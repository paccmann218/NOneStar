import "@fontsource/bowlby-one";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import * as THREE from "three";
import { loadArea } from "./geo/tiles.ts";
import { Game, type Where } from "./game/game.ts";
import { buildCity, type City } from "./world/city.ts";
import { regionFor } from "./world/region.ts";
import { Stage, lightAt, type Light } from "./world/stage.ts";
import { Hud } from "./ui/hud.ts";
import { Input } from "./ui/input.ts";
import { Phone, el } from "./ui/phone.ts";
import { Sound } from "./ui/sound.ts";
import { showResult } from "./ui/poster.ts";
import { pokeable, wake } from "./ui/shiro.ts";
import { EVERYWHERE, FEATURED } from "./spots.ts";

const RADIUS = 850;
const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const canvas = $<HTMLCanvasElement>("game");
const small = matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
// ?quality=low for old phones, high to skip the phone guess, ultra for bloom on a strong graphics card.
const wanted = params.get("quality");
const stage = new Stage(canvas, wanted === "low" || (small && !wanted) ? "low" : "high", wanted === "ultra");
const hud = new Hud();
const phone = new Phone();
const sound = new Sound();
const input = new Input(canvas);

let city: City | undefined;
let game: Game | undefined;
let busy = false;

function showCity(next: City, radius: number) {
  if (city) {
    stage.scene.remove(city.group);
    city.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
  city = next;
  stage.scene.add(next.group);
  stage.onMood = next.setMood;
  hud.setCity(next, radius);
}

async function load(where: Where, note: (t: string) => void) {
  note("Reading the map");
  const area = await loadArea(where, RADIUS, (done, all) => note(all > 1 ? `Reading the map, ${done} of ${all}` : "Reading the map"));
  if (!area.roads.length) throw new Error("There are no mapped streets there. Try somewhere more built up.");
  note(`Building ${area.buildings.length.toLocaleString()} real buildings`);
  await new Promise((r) => setTimeout(r, 30));
  const region = regionFor(where.country);
  showCity(buildCity(area, region, stage.quality), RADIUS);
  return { area, region };
}

async function play(where: Where) {
  if (busy) return;
  busy = true;
  const status = $("status");
  const note = (t: string) => {
    status.textContent = t;
    status.classList.remove("bad");
  };
  document.body.classList.add("loading");
  sound.start(regionFor(where.country).ride === "auto");
  try {
    const { area, region } = await load(where, note);
    const light = (params.get("light") as Light) || lightAt(where.lon);
    stage.setMood(light, "clear");
    game?.dispose();
    game = new Game(stage, city!, area, region, where, light, { phone, hud, input, sound });
    game.onResult = (r) => showResult(r, where, () => void game?.next());
    history.replaceState(null, "", `?at=${where.lat.toFixed(5)},${where.lon.toFixed(5)}&area=${encodeURIComponent(where.area)}&cc=${where.country}`);
    document.body.classList.remove("loading");
    document.body.classList.add("playing");
    hud.shout(where.area, Game.hint(input.touch));
    setTimeout(() => void game?.next(), 1600);
    if (import.meta.env.DEV) {
      // ?job=0, 1 or 2 picks the sample contract while testing.
      if (params.has("job")) game.turn = Number(params.get("job"));
      Object.assign(window, { game, stage });
    }
  } catch (e) {
    console.error(e);
    document.body.classList.remove("loading");
    status.textContent = (e as Error).message || "That street would not load. Try another.";
    status.classList.add("bad");
  }
  busy = false;
}

// ── Start screen ──

const form = $<HTMLFormElement>("find");
const box = $<HTMLInputElement>("address");
const results = $("results");
let found: (Where & { label: string })[] = [];
let timer = 0;
let asked = 0;

async function search(q: string) {
  const mine = ++asked;
  const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`).then((r) => r.json()).catch(() => ({ error: "You seem to be offline." }));
  if (mine !== asked) return;
  found = res.places ?? [];
  results.replaceChildren(
    ...(found.length
      ? found.map((p) => {
          const b = el("button", "", p.label);
          b.type = "button";
          b.onclick = () => void play(p);
          return b;
        })
      : [el("p", "", res.error ?? "Nothing found. Try adding the city.")]),
  );
}
box.addEventListener("input", () => {
  clearTimeout(timer);
  const q = box.value.trim();
  if (q.length < 3) return results.replaceChildren();
  timer = window.setTimeout(() => void search(q), 350);
});
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearTimeout(timer);
  const q = box.value.trim();
  if (!q) return box.focus();
  await search(q);
  if (found[0]) void play(found[0]);
});
$("here").addEventListener("click", () => {
  $("status").textContent = "Asking your browser where you are";
  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      const at = { lat: coords.latitude, lon: coords.longitude };
      const r = await fetch(`/api/geocode?lat=${at.lat.toFixed(4)}&lon=${at.lon.toFixed(4)}`).then((x) => x.json()).catch(() => ({}));
      void play({ area: "Your street", city: "", country: "US", ...r.places?.[0], ...at });
    },
    () => ($("status").textContent = "Your browser kept your location private. Type an address instead."),
    { timeout: 9000 },
  );
});
const surprise = el("button", "dice", "Surprise me");
surprise.type = "button";
surprise.title = `Any of ${EVERYWHERE.length} famous streets`;
surprise.onclick = () => void play(any(EVERYWHERE));
$("spots").append(
  surprise,
  ...FEATURED.map((s) => {
    const b = el("button", "", s.area, [el("span", "", s.city)]);
    b.type = "button";
    b.onclick = () => void play(s);
    return b;
  }),
);
// Shiro on the title: comes alive once his animation has loaded, and hops when poked.
const shiro = document.querySelector<HTMLElement>("#title .shiro-hop");
if (shiro) {
  pokeable(shiro);
  wake(shiro.querySelector("img")!);
}
// The title is a world tour: a different city behind it, and in the hint, each visit.
const backdrop = any(FEATURED);
const hint = any(EVERYWHERE);
box.placeholder = `${hint.area}, ${hint.city}`;

document.body.append(hud.root, phone.root, input.pad);

// ── Loop ──

let last = performance.now();
const focus = new THREE.Vector3();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) {
    game.update(dt);
    focus.set(game.pos.x, 0, game.pos.z);
  } else {
    // Behind the title, the camera circles a real neighbourhood.
    const a = now / 26000 + 0.6;
    stage.camera.position.set(Math.cos(a) * 190, 74, Math.sin(a) * 190);
    stage.camera.lookAt(Math.cos(a + 1.6) * 60, 8, Math.sin(a + 1.6) * 60);
    focus.set(0, 0, 0);
  }
  stage.render(dt, focus);
  game?.afterRender(canvas);
  requestAnimationFrame(frame);
}

await document.fonts.load('40px "Bowlby One"').catch(() => {});
requestAnimationFrame(frame);
const at = params.get("at")?.split(",").map(Number);
if (at?.length === 2 && at.every(Number.isFinite)) {
  // A shared link: show that street behind the title, and start on one tap so that sound is allowed.
  const where: Where = { lat: at[0], lon: at[1], area: (params.get("area") ?? "This street").slice(0, 60), city: "", country: (params.get("cc") ?? "US").slice(0, 2) };
  const go = el("button", "go", `Play in ${where.area}`);
  go.type = "button";
  go.onclick = () => void play(where);
  $("spots").replaceChildren(go);
  if (params.has("autoplay")) void play(where);
  else await load(where, () => {}).catch(() => {});
} else await load(backdrop, () => {}).catch(() => {});
if (!game) stage.setMood("dusk", "clear");
