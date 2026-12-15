import type { Contract, LiveContract, Part } from "../openui/live.ts";
import type { Source } from "../openui/wire.ts";
import { clamp } from "../util.ts";
import { makeShiro } from "./shiro.ts";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string, kids: Node[] = []) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  e.append(...kids);
  return e;
}
export const stars = (n: number, of = 5) => "★".repeat(clamp(Math.round(n), 0, of)) + "☆".repeat(of - clamp(Math.round(n), 0, of));
const say = (v: unknown) => (v === null || v === undefined || typeof v === "object" ? "" : String(v));

export interface Receipt {
  tool: string;
  usd: number;
  cached: boolean;
}

/** The phone's renderer for OpenUI Lang. The street has its own; both read the same document. */
export class Phone {
  root = el("aside", "phone");
  onNew?: () => void;
  private head = el("div", "head");
  private body = el("div", "screen");
  private code = el("pre", "code");
  private foot = el("footer");
  private cards = new Map<string, { sig: string; node: HTMLElement }>();
  private doc?: LiveContract;
  private plans: Part[] = [];
  private receipts: Receipt[] = [];
  private source: Source = "sample";
  private reason = "";
  private writer = "";
  private flipped = false;

  constructor() {
    this.root.setAttribute("aria-label", "Burner phone");
    const flip = el("button", "flip", "</>");
    flip.title = "Show the OpenUI Lang behind this contract (O)";
    flip.onclick = () => this.flip();
    // Shiro lives in the header, beside the text that changes with each contract.
    this.root.append(el("i", "speaker"), el("header", "", undefined, [this.head, makeShiro()]), this.body, this.code, this.foot, flip);
    this.code.hidden = true;
    this.waiting("Waiting for a complaint");
  }

  flip() {
    this.flipped = !this.flipped;
    this.code.hidden = !this.flipped;
    this.body.hidden = this.flipped;
    this.drawCode();
  }

  toggle(open?: boolean) {
    this.root.classList.toggle("open", open);
  }

  waiting(text: string) {
    this.cards.clear();
    this.plans = [];
    this.head.replaceChildren(el("h2", "", text), el("p", "", "Keep driving. The phone will buzz."));
    this.body.replaceChildren(el("div", "dots", "", [el("i"), el("i"), el("i")]));
  }

  begin(doc: LiveContract) {
    this.doc = doc;
    this.receipts = [];
    this.cards.clear();
    this.body.replaceChildren();
    this.head.replaceChildren(el("h2", "", "Incoming"));
    this.root.classList.add("buzz");
    setTimeout(() => this.root.classList.remove("buzz"), 900);
  }

  setSource(source: Source, receipts: Receipt[], reason = "", writer = "") {
    this.source = source;
    this.reason = reason;
    this.writer = writer;
    this.addReceipts(receipts);
  }

  addReceipts(list: Receipt[]) {
    this.receipts.push(...list);
    const paid = this.receipts.filter((r) => !r.cached);
    const usd = paid.reduce((s, r) => s + r.usd, 0);
    const n = this.receipts.length;
    const what = {
      live: `${n} Monid lookups, $${usd.toFixed(5)}${this.writer && `, written on ${this.writer}`}`,
      mock: `${n} mock Monid lookups, ${this.writer} writer`,
      sample: this.reason || "Sample contract",
    };
    this.foot.className = this.source;
    this.foot.replaceChildren(
      el("b", "", this.source.toUpperCase()),
      el("span", "", what[this.source]),
    );
    this.foot.title = this.receipts.map((r) => `${r.tool}  ${r.cached ? "cached" : `$${r.usd}${this.source === "mock" ? " at list price, not spent" : ""}`}`).join("\n");
  }

  /** Number keys 1 and 2 pick a plan without touching the mouse. */
  choose(i: number) {
    const p = this.plans[i];
    if (p) this.doc?.tap(say(p.props.title), p.props.action);
  }

  draw(c: Contract, streaming: boolean) {
    this.root.classList.toggle("streaming", streaming);
    if (c.title) this.head.replaceChildren(el("h2", "", c.title), el("p", "", c.tagline));
    this.plans = c.phone.filter((p) => p.type === "Plan");
    const seen = new Map<string, number>();
    const order: HTMLElement[] = [];
    for (const p of c.phone) {
      const n = seen.get(p.type) ?? 0;
      seen.set(p.type, n + 1);
      const key = `${p.type}:${n}`;
      const { action: _action, ...shown } = p.props;
      const sig = JSON.stringify(shown);
      let card = this.cards.get(key);
      if (!card || card.sig !== sig) {
        const node = this.card(p, n);
        if (!node) continue;
        if (!card) node.classList.add("in");
        card = { sig, node };
        this.cards.set(key, card);
      }
      order.push(card.node);
    }
    if (order.length && (order.length !== this.body.childElementCount || order.some((n, i) => this.body.children[i] !== n))) this.body.replaceChildren(...order);
    this.drawCode();
  }

  private drawCode() {
    if (!this.flipped || !this.doc) return;
    this.code.textContent = this.doc.program;
    if (this.doc.streaming) this.code.scrollTop = this.code.scrollHeight;
  }

  private card(part: Part, n: number): HTMLElement | null {
    const p = part.props;
    switch (part.type) {
      case "Complaint":
        return el("section", "complaint", undefined, [
          el("div", "rate", stars(Number(p.stars) || 1)),
          el("blockquote", "", say(p.text)),
          el("cite", "", say(p.about) && `About ${say(p.about)}`),
        ]);
      case "Fact":
        return el("section", `fact ${say(p.tone)}`, undefined, [el("span", "", say(p.label)), el("b", "", say(p.value))]);
      case "Gauge": {
        const v = clamp(Number(p.value) || 0, 0, 100);
        const bar = el("i");
        bar.style.width = `${v}%`;
        return el("section", `gauge ${v > 65 ? "hot" : ""}`, undefined, [
          el("span", "", say(p.label)), el("b", "", `${Math.round(v)}`), el("div", "bar", undefined, [bar]), el("small", "", say(p.note)),
        ]);
      }
      case "Plan": {
        const risk = clamp(Math.round(Number(p.risk) || 1), 1, 5);
        const b = el("button", `plan${p.chosen ? " chosen" : ""}`, undefined, [
          el("kbd", "", `${n + 1}`), el("b", "", say(p.title)), el("span", "", say(p.detail)), el("em", "", `Heat ${stars(risk)}`),
        ]);
        b.setAttribute("aria-pressed", String(!!p.chosen));
        b.onclick = () => this.doc?.tap(say(p.title), p.action);
        return b;
      }
      case "Tip":
        return el("section", "tip", say(p.text));
      default:
        return null;
    }
  }
}
