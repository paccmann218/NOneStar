/** Shiro, the Burn The Chat mascot, peeking over the title's search box and out of the phone. */
const STILL = "/shiro/shiro.webp";
const MOVING = "/shiro/shiro-anim.webp";
let loaded: Promise<boolean> | undefined;

/** Swaps in the animated Shiro once it has loaded, so he never blinks out while it downloads. */
export function wake(img: HTMLImageElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  loaded ??= new Promise((ok) => {
    const moving = new Image();
    moving.src = MOVING;
    moving.decode().then(() => ok(true), () => ok(false));
  });
  void loaded.then((ok) => {
    if (ok) img.src = MOVING;
  });
}

/** Poke him and he hops. */
export function pokeable(hop: HTMLElement) {
  hop.addEventListener("pointerdown", () => {
    hop.classList.remove("boop");
    void hop.offsetWidth; // restarts the hop when poked again mid-hop
    hop.classList.add("boop");
  });
  hop.addEventListener("animationend", (e) => e.animationName === "shiro-boop" && hop.classList.remove("boop"));
}

/** The same markup as the title's Shiro in index.html. */
export function makeShiro(): HTMLElement {
  const div = (cls: string, kid: Node) => {
    const d = document.createElement("div");
    d.className = cls;
    d.append(kid);
    return d;
  };
  const img = document.createElement("img");
  img.src = STILL;
  img.alt = "";
  img.width = img.height = 480;
  img.decoding = "async";
  img.draggable = false;
  const hop = div("shiro-hop", img);
  const root = div("shiro", div("shiro-peek", div("shiro-bob", hop)));
  root.setAttribute("aria-hidden", "true");
  pokeable(hop);
  wake(img);
  return root;
}
