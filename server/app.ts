import { MonidError, hasMonid, type Receipt } from "./monid.ts";
import { ask, readStreet, type Street, type Where } from "./street.ts";
import { contractPrompt, twistPrompt } from "./prompt.ts";
import { SAMPLE_TWISTS, samplesFor } from "./samples.ts";
import { mockNebius } from "./mock/providers.ts";
import { mocking } from "./mode.ts";

const NEBIUS = "https://api.tokenfactory.nebius.com/v1";
const NEBIUS_MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
const env = (name: string) => process.env[name]?.trim() || "";

interface Writer {
  name: string;
  url: string;
  key: string;
  model: string;
}
/** Who writes the contracts: Nebius Token Factory, unless LLM_API_KEY points at another OpenAI-compatible endpoint. */
export function writer(): Writer | null {
  if (mocking()) return { name: "mock Nebius", url: NEBIUS, key: "mock", model: NEBIUS_MODEL };
  if (env("LLM_API_KEY") && env("LLM_BASE_URL")) return { name: new URL(env("LLM_BASE_URL")).host, url: env("LLM_BASE_URL"), key: env("LLM_API_KEY"), model: env("LLM_MODEL") };
  if (env("NEBIUS_API_KEY")) return { name: "Nebius", url: NEBIUS, key: env("NEBIUS_API_KEY"), model: env("NEBIUS_MODEL") || NEBIUS_MODEL };
  if (env("THESYS_API_KEY")) return { name: "OpenUI Gateway", url: "https://api.thesys.dev/v1", key: env("THESYS_API_KEY"), model: env("LLM_MODEL") || "google/gemini-3.6-flash-free" };
  return null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
/** Expected trouble, such as an empty budget, gets one line. Anything else gets its stack. */
const complain = (e: unknown) => console.error(e instanceof MonidError ? e.message : e);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** A public game must not be able to burn its own keys: each address gets a fair share. */
const hits = new Map<string, number[]>();
function tooMany(req: Request, bucket: string, max: number) {
  const key = `${bucket}:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local"}`;
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, list);
  return list.length > max;
}

/** Streams plain text from the writer's chat endpoint. */
export async function* write(system: string, user: string, maxTokens: number, signal: AbortSignal): AsyncGenerator<string> {
  const w = writer();
  if (!w) throw new Error("No model key is set.");
  const nebius = w.url === NEBIUS;
  // The player is waiting in the street, so on Nebius the model answers without thinking first.
  const effort = env("LLM_REASONING_EFFORT") || (nebius ? "none" : "");
  const res = await (mocking() ? mockNebius : fetch)(`${w.url}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${w.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: w.model,
      stream: true,
      temperature: 0.9,
      [nebius ? "max_completion_tokens" : "max_tokens"]: maxTokens,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      ...(effort ? { reasoning_effort: effort } : {}),
    }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`The model answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += value;
    const lines = buf.split("\n");
    buf = lines.pop()!;
    for (const l of lines) {
      if (!l.startsWith("data:") || l.includes("[DONE]")) continue;
      try {
        const t = JSON.parse(l.slice(5)).choices?.[0]?.delta?.content;
        if (t) yield t;
      } catch {
        // Keep-alive comments and partial frames carry no text.
      }
    }
  }
}

async function* paced(text: string) {
  for (let i = 0; i < text.length; i += 24) {
    yield text.slice(i, i + 24);
    await wait(14);
  }
}

/** Sends one JSON message per line, so the page can build the street while the model is still writing. */
function lines(run: (send: (m: object) => void, signal: AbortSignal) => Promise<void>, req: Request) {
  const enc = new TextEncoder();
  const stop = new AbortController();
  req.signal?.addEventListener("abort", () => stop.abort());
  return new Response(
    new ReadableStream({
      async start(c) {
        const send = (m: object) => {
          if (!stop.signal.aborted) c.enqueue(enc.encode(`${JSON.stringify(m)}\n`));
        };
        try {
          await run(send, stop.signal);
        } catch (e) {
          complain(e);
          send({ t: "error", message: "The contract could not be finished." });
        }
        if (!stop.signal.aborted) c.close();
      },
      cancel: () => stop.abort(),
    }),
    { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" } },
  );
}

const where = (b: any): Where | null =>
  Number.isFinite(b?.lat) && Number.isFinite(b?.lon) && Math.abs(b.lat) <= 85 && Math.abs(b.lon) <= 180
    ? { lat: b.lat, lon: b.lon, area: str(b.area, 80), city: str(b.city, 80), country: /^[A-Za-z]{2}$/.test(b.country) ? b.country : "US" }
    : null;

async function contract(req: Request) {
  const b: any = await req.json().catch(() => null);
  const w = where(b);
  if (!w) return json({ error: "Where are you?" }, 400);
  const seen = Array.isArray(b.seen) ? b.seen.filter((s: unknown) => typeof s === "string").slice(0, 40) : [];
  const turn = Number.isInteger(b.turn) ? b.turn : 0;
  const limited = tooMany(req, "contract", 25);
  return lines(async (send, signal) => {
    const receipts: Receipt[] = [];
    let street: Street | null = null;
    let reason = limited ? "You have taken a lot of contracts. Live ones return in a few minutes." : !hasMonid() || !writer() ? "This server needs both a Monid key and a model key." : "";
    if (!reason) {
      try {
        street = await readStreet(w, seen, receipts);
        if (street.spots.length < 3 || !street.reviews.length) reason = "No petty enough reviews within walking distance.";
      } catch (e) {
        complain(e);
        reason = e instanceof MonidError ? e.message : "Live reviews are not answering.";
      }
    }
    if (!reason && street) {
      send({ t: "meta", source: mocking() ? "mock" : "live", spots: street.spots, receipts, reviews: street.reviews.length, writer: writer()?.name });
      const user = JSON.stringify({
        STREET: { area: w.area, city: w.city, country: w.country },
        PLACES: street.spots.map((s) => ({ id: s.id, type: s.type, rating: s.rating, hours: s.open })),
        REVIEWS: street.reviews,
        NEWS: street.news,
      });
      let wrote = 0;
      try {
        const slow = AbortSignal.any([signal, AbortSignal.timeout(60_000)]);
        for await (const d of write(contractPrompt(), user, 2600, slow)) {
          wrote += d.length;
          send({ t: "text", d });
        }
        if (wrote > 400) return send({ t: "done" });
        reason = "The model sent nothing back.";
      } catch (e) {
        if (signal.aborted) return;
        complain(e);
        reason = "The contract writer is not answering.";
      }
    }
    send({ t: "meta", source: "sample", spots: null, receipts, reason });
    const jobs = samplesFor(w.country);
    for await (const d of paced(jobs[turn % jobs.length])) send({ t: "text", d });
    send({ t: "done" });
  }, req);
}

async function twist(req: Request) {
  const b: any = await req.json().catch(() => null);
  const program = str(b?.program, 9000);
  if (!program) return json({ error: "No contract to change." }, 400);
  const live = (b.source === "live" || b.source === "mock") && !!writer() && !tooMany(req, "twist", 25);
  return lines(async (send, signal) => {
    try {
      if (live) {
        let wrote = 0;
        const facts = JSON.stringify({ STREET: str(b.street, 80), WANTED_STARS: Number(b.stars) || 0, WITNESSES: Number(b.witnesses) || 0, VEHICLE: str(b.ride, 20) });
        const slow = AbortSignal.any([signal, AbortSignal.timeout(20_000)]);
        for await (const d of write(twistPrompt(), `${facts}\n\nThe running contract:\n${program}`, 700, slow)) {
          wrote += d.length;
          send({ t: "text", d });
        }
        if (wrote) return send({ t: "done" });
      }
    } catch (e) {
      if (signal.aborted) return;
      complain(e);
    }
    if (live) return send({ t: "error", message: "No twist this time." });
    for await (const d of paced(SAMPLE_TWISTS[0])) send({ t: "text", d });
    send({ t: "done" });
  }, req);
}

async function tool(req: Request) {
  const b: any = await req.json().catch(() => null);
  const w = where(b);
  const gid = /^[\w-]{10,200}$/.test(b?.gid ?? "") ? b.gid : undefined;
  if (!w || !["foot_traffic", "opening_hours", "weather"].includes(b.name)) return json({ error: "Unknown request." }, 400);
  const receipts: Receipt[] = [];
  const live = hasMonid() && !tooMany(req, "tool", 200);
  const value = await ask(b.name, { ...w, gid }, live, receipts).catch((e) => {
    complain(e);
    return ask(b.name, w, false, receipts);
  });
  return json({ value, receipts });
}

async function geocode(url: URL) {
  const q = str(url.searchParams.get("q"), 120).trim();
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  const target = q ? `https://photon.komoot.io/api/?limit=5&lang=en&q=${encodeURIComponent(q)}` : `https://photon.komoot.io/reverse?lang=en&lat=${lat}&lon=${lon}`;
  if (!q && !(lat || lon)) return json({ error: "Type a street, area or city." }, 400);
  const res = await fetch(target, { headers: { "User-Agent": "web-game/1.0" }, signal: AbortSignal.timeout(9000) }).catch(() => null);
  if (!res?.ok) return json({ error: "The address book is not answering. Try again in a moment." }, 502);
  const data: any = await res.json();
  return json({
    places: (data.features ?? []).map((f: any) => {
      const p = f.properties;
      const area = q ? p.name : (p.locality ?? p.district ?? p.name ?? p.city);
      const city = p.city ?? p.county ?? p.state ?? "";
      return {
        lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], country: p.countrycode ?? "US",
        area: area ?? city, city, label: [...new Set([area, p.district, p.city ?? p.county, p.state, p.country].filter(Boolean))].slice(0, 4).join(", "),
      };
    }),
  });
}

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const route = `${req.method} ${url.pathname}`;
  if (route === "GET /api/status") return json({ mock: mocking(), monid: hasMonid(), writer: writer()?.name ?? null });
  if (route === "GET /api/geocode") return geocode(url);
  if (route === "POST /api/contract") return contract(req);
  if (route === "POST /api/twist") return twist(req);
  if (route === "POST /api/tool") return tool(req);
  return json({ error: "Not found" }, 404);
}
