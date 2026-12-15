import type { Receipt } from "../ui/phone.ts";

export interface Spot {
  id: string;
  gid: string;
  lat: number;
  lon: number;
  type: string;
}
/** live: real reviews. mock: the whole pipeline, on invented data. sample: a hand-written contract. */
export type Source = "live" | "mock" | "sample";
export type Message =
  | { t: "meta"; source: Source; spots: Spot[] | null; receipts: Receipt[]; reason?: string; writer?: string }
  | { t: "text"; d: string }
  | { t: "done" }
  | { t: "error"; message: string };

const post = (path: string, body: object, signal?: AbortSignal) =>
  fetch(`/api/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });

/** Reads a reply line by line while the model is still writing it. */
export async function* stream(path: "contract" | "twist", body: object, signal: AbortSignal): AsyncGenerator<Message> {
  const res = await post(path, body, signal);
  if (!res.ok || !res.body) throw new Error(`The server answered ${res.status}.`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += value;
    const lines = buf.split("\n");
    buf = lines.pop()!;
    for (const l of lines) if (l) yield JSON.parse(l) as Message;
  }
}

export async function ask(name: string, body: object): Promise<{ value: any; receipts: Receipt[] }> {
  const res = await post("tool", { name, ...body });
  if (!res.ok) throw new Error(`The server answered ${res.status}.`);
  return res.json();
}
