import { clamp } from "../util.ts";
import { el } from "./phone.ts";

export type Press = "use" | "ride" | "horn" | "next" | "one" | "two" | "code" | "mute" | "phone";
const KEYS: Record<string, Press> = {
  KeyE: "use", KeyF: "ride", KeyH: "horn", KeyN: "next", Digit1: "one", Digit2: "two", KeyO: "code", KeyM: "mute", KeyP: "phone",
};
const PLAYING = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"]);

/** Keyboard, mouse and touch, reduced to a few numbers. */
export class Input {
  x = 0;
  y = 0;
  run = false;
  brake = false;
  /** True while the action button is held down. */
  using = false;
  look = { x: 0, y: 0 };
  readonly touch = matchMedia("(pointer: coarse)").matches;
  pad = el("div", "pad");
  onPress?: (p: Press) => void;
  private down = new Set<string>();
  private stick = { x: 0, y: 0 };
  private touchBrake = false;

  constructor(canvas: HTMLElement) {
    addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (PLAYING.has(e.code)) e.preventDefault();
      if (!e.repeat && KEYS[e.code]) this.press(KEYS[e.code]);
      this.down.add(e.code);
      if (e.code === "KeyE") this.using = true;
    });
    addEventListener("keyup", (e) => {
      this.down.delete(e.code);
      if (e.code === "KeyE") this.using = false;
    });
    addEventListener("blur", () => {
      this.down.clear();
      this.using = false;
    });
    let drag = -1;
    let at = { x: 0, y: 0 };
    canvas.addEventListener("pointerdown", (e) => {
      drag = e.pointerId;
      at = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerId !== drag) return;
      this.look.x += e.clientX - at.x;
      this.look.y += e.clientY - at.y;
      at = { x: e.clientX, y: e.clientY };
    });
    const end = (e: PointerEvent) => e.pointerId === drag && (drag = -1);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    if (this.touch) this.buildPad();
  }

  private press(p: Press) {
    this.onPress?.(p);
  }

  private buildPad() {
    const stick = el("div", "stick", undefined, [el("i")]);
    const knob = stick.firstChild as HTMLElement;
    let id = -1;
    const move = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
      let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const l = Math.hypot(x, y);
      if (l > 1) [x, y] = [x / l, y / l];
      this.stick = { x, y: -y };
      knob.style.transform = `translate(${x * 36}px, ${y * 36}px)`;
    };
    stick.addEventListener("pointerdown", (e) => {
      id = e.pointerId;
      stick.setPointerCapture(id);
      move(e);
    });
    stick.addEventListener("pointermove", (e) => e.pointerId === id && move(e));
    const up = () => {
      id = -1;
      this.stick = { x: 0, y: 0 };
      knob.style.transform = "";
    };
    stick.addEventListener("pointerup", up);
    stick.addEventListener("pointercancel", up);
    const button = (name: string, label: string, on: () => void, off?: () => void) => {
      const b = el("button", name, label);
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        on();
      });
      if (off) for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const) b.addEventListener(ev, off);
      return b;
    };
    this.pad.append(
      stick,
      el("div", "buttons", undefined, [
        button("b-use", "DO IT", () => ((this.using = true), this.press("use")), () => (this.using = false)),
        button("b-ride", "IN / OUT", () => this.press("ride")),
        button("b-horn", "HORN", () => this.press("horn")),
        button("b-brake", "DRIFT", () => (this.touchBrake = true), () => (this.touchBrake = false)),
        button("b-phone", "PHONE", () => this.press("phone")),
      ]),
    );
  }

  update() {
    const d = this.down;
    const key = (a: string, b: string) => (d.has(a) || d.has(b) ? 1 : 0);
    this.x = clamp(key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft") + this.stick.x, -1, 1);
    this.y = clamp(key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown") + (Math.abs(this.stick.y) > 0.15 ? this.stick.y : 0), -1, 1);
    this.run = d.has("ShiftLeft") || d.has("ShiftRight") || Math.hypot(this.stick.x, this.stick.y) > 0.92;
    this.brake = d.has("Space") || this.touchBrake;
  }
}
