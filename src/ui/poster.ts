import type { Result, Where } from "../game/game.ts";
import { el, stars } from "./phone.ts";

const W = 1080;
const H = 1350;

function wrap(x: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (x.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines.length > max ? [...lines.slice(0, max - 1), `${lines[max - 1]}…`] : lines;
}

function fit(x: CanvasRenderingContext2D, text: string, font: (n: number) => string, size: number, width: number) {
  do x.font = font(size);
  while (x.measureText(text).width > width && (size -= 2) > 20);
  return size;
}

/** The thing people share: evidence photo, stars, and what the street said about you. */
export async function drawPoster(r: Result, where: Where): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const big = (n: number) => `${n}px "Bowlby One", sans-serif`;
  const body = (n: number, w = 600) => `${w} ${n}px "Instrument Sans Variable", sans-serif`;
  x.fillStyle = "#ffc21a";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#16181b";
  x.fillRect(0, 0, W, 34);
  x.fillRect(0, H - 34, W, 34);
  for (let i = 0; i < 28; i++) {
    x.fillStyle = i % 2 ? "#0b6b45" : "#16181b";
    x.fillRect((i * W) / 28, 34, W / 28, 16);
    x.fillRect((i * W) / 28, H - 50, W / 28, 16);
  }
  x.fillStyle = "#16181b";
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  fit(x, "WANTED", big, 210, W - 120);
  x.fillText("WANTED", W / 2, 250);
  const place = `IN ${where.area}`.toUpperCase();
  fit(x, place, big, 64, W - 140);
  x.fillText(place, W / 2, 328);

  const [px, py, pw, ph] = [70, 366, W - 140, 500];
  x.fillRect(px - 8, py - 8, pw + 16, ph + 16);
  if (r.photo) {
    const img = new Image();
    img.src = r.photo;
    await img.decode();
    const k = Math.max(pw / img.width, ph / img.height);
    x.save();
    x.beginPath();
    x.rect(px, py, pw, ph);
    x.clip();
    x.drawImage(img, px + (pw - img.width * k) / 2, py + (ph - img.height * k) / 2, img.width * k, img.height * k);
    x.restore();
  }
  x.font = big(104);
  x.fillStyle = "#e0341f";
  x.fillText("★".repeat(r.peak), W / 2 + 0, 984);
  // Shiro, the Burn The Chat mascot, signs every poster beside the stars.
  const shiro = new Image();
  shiro.src = "/shiro/shiro.webp";
  if (await shiro.decode().then(() => true, () => false)) {
    x.save();
    x.translate(W - 160, 935);
    x.rotate(0.1);
    x.drawImage(shiro, -85, -85, 170, 170);
    x.restore();
  }
  x.fillStyle = "#16181b";
  fit(x, r.title, big, 60, W - 160);
  x.fillText(r.title, W / 2, 1062);
  const quote = r.reviews.find((v) => v.stars === 1) ?? r.reviews[0];
  x.font = body(36);
  const lines = wrap(x, quote ? `${stars(quote.stars)}  “${quote.text}”` : "No witnesses came forward. Suspicious.", W - 200, 3);
  lines.forEach((l, i) => x.fillText(l, W / 2, 1124 + i * 46));
  x.font = big(38);
  x.fillText("ONE STAR", W / 2, H - 78);
  return c;
}

/** Shown when a job ends. Resolves when the player asks for the next one. */
export function showResult(r: Result, where: Where, onNext: () => void) {
  const link = `${location.origin}/?at=${where.lat.toFixed(5)},${where.lon.toFixed(5)}&area=${encodeURIComponent(where.area)}&cc=${where.country}`;
  const said = `I am wanted in ${where.area} with ${r.peak} star${r.peak > 1 ? "s" : ""} for "${r.title}". Now play it on your own street: ${link}`;
  const art = el("div", "art");
  const status = el("small", "", { live: "Based on real reviews from this street", mock: "Mock contract. The complaint is invented", sample: "Sample contract" }[r.source]);
  const next = el("button", "main", "Next contract");
  const share = el("button", "", "Share poster");
  const save = el("button", "", "Save image");
  const seen = new Set<string>();
  const list = el("ul", "", undefined, r.reviews.filter((v) => !seen.has(v.text) && seen.add(v.text)).slice(0, 4).map((v) => el("li", "", undefined, [el("b", "", stars(v.stars)), el("span", "", v.text)])));
  const card = el("dialog", "result", undefined, [
    art,
    el("div", "facts", undefined, [
      el("h2", "", r.caught ? "One-starred" : "Justice served"),
      el("p", "", `+${r.fame} fame. ${r.witnesses} ${r.witnesses === 1 ? "person" : "people"} reviewed you in ${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, "0")}.`),
      list,
      el("div", "row", undefined, [next, share, save]),
      status,
    ]),
  ]);
  document.body.append(card);
  let poster: HTMLCanvasElement | undefined;
  void drawPoster(r, where).then((c) => {
    poster = c;
    art.append(c);
  });
  const blob = () => new Promise<Blob | null>((ok) => (poster ? poster.toBlob(ok, "image/png") : ok(null)));
  const close = () => {
    card.close();
    card.remove();
    onNext();
  };
  next.onclick = close;
  card.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  save.onclick = async () => {
    const b = await blob();
    if (!b) return;
    const a = el("a");
    a.href = URL.createObjectURL(b);
    a.download = `one-star-${where.area.toLowerCase().replace(/\W+/g, "-")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  share.onclick = async () => {
    const b = await blob();
    const file = b && new File([b], "one-star.png", { type: "image/png" });
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: said });
      else {
        await navigator.clipboard.writeText(said);
        status.textContent = "Copied. Save the image and paste this next to it.";
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") status.textContent = "Sharing is blocked here. Save the image instead.";
    }
  };
  card.showModal();
  next.focus();
}
