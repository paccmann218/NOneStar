import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mockMonid } from "./mock/providers.ts";
import { mocking } from "./mode.ts";

/** Every tool the game uses, with its list price in US dollars and how long an answer stays fresh. */
const MINUTE = 60_000;
const TOOLS = {
  "/google/maps": { provider: "litescrape", price: 0.00015, keep: 24 * 60 * MINUTE },
  "/google/reviews": { provider: "litescrape", price: 0.00015, keep: 7 * 24 * 60 * MINUTE },
  "/google/maps-popular-times": { provider: "litescrape", price: 0.00015, keep: 5 * MINUTE },
  "/google/news": { provider: "litescrape", price: 0.00015, keep: 3 * 60 * MINUTE },
  "/open-meteo/forecast": { provider: "crawl4ai", price: 0.00095, keep: 3 * 60 * MINUTE },
} as const;
export type Tool = keyof typeof TOOLS;

export class MonidError extends Error {}

const CACHE = join(process.env.VERCEL ? tmpdir() : process.cwd(), ".cache", "monid");
const memory = new Map<string, { at: number; output: unknown }>();
let day = "";
let spent = 0;

export const hasMonid = () => mocking() || !!process.env.MONID_API_KEY;

export interface Receipt {
  tool: Tool;
  usd: number;
  cached: boolean;
  ms: number;
}

/** Runs one Monid tool. Answers are cached, and a daily cap stops a busy day from draining the balance. */
export async function run(tool: Tool, queryParams: Record<string, string | number>, receipts?: Receipt[]): Promise<any> {
  const { provider, price, keep } = TOOLS[tool];
  const mock = mocking();
  // Invented answers get their own keys and never reach the disk, so they can't come back later as real ones.
  const key = createHash("sha256").update(JSON.stringify([mock ? "mock" : provider, tool, queryParams])).digest("hex");
  const file = join(CACHE, `${key}.json`);
  const started = Date.now();
  const hit = memory.get(key) ?? (await readFile(file, "utf8").then(JSON.parse).catch(() => undefined));
  if (hit && Date.now() - hit.at < keep) {
    receipts?.push({ tool, usd: 0, cached: true, ms: Date.now() - started });
    return hit.output;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (day !== today) [day, spent] = [today, 0];
  if (!mock && spent + price > Number(process.env.MONID_DAILY_CAP_USD || 0.5)) throw new MonidError("Today's budget for live data is used up.");

  const res = await (mock ? mockMonid : fetch)("https://api.monid.ai/v1/run", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.MONID_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ provider, endpoint: tool, input: { queryParams }, maxCost: price * 4 }),
    signal: AbortSignal.timeout(25_000),
  });
  const body: any = await res.json().catch(() => null);
  const status = body?.providerResponse?.httpStatus;
  // "Not found" means Google has nothing for this place. That is an answer, and it is not billed.
  const empty = status === 404 || res.status === 404;
  if (!empty && (!res.ok || status >= 400 || (body?.status && body.status !== "COMPLETED"))) {
    const why = res.status === 401 ? "the key was rejected" : res.status === 402 ? "the balance is empty" : `${body?.errorCode ?? body?.error?.message ?? body?.message ?? status ?? res.status}`;
    throw new MonidError(`Monid ${tool}: ${why}`);
  }
  const output = empty ? null : (body.output ?? body);
  if (!empty && !mock) spent += price;
  receipts?.push({ tool, usd: empty ? 0 : price, cached: false, ms: Date.now() - started });
  const entry = { at: Date.now(), output };
  if (memory.size > 2000) memory.clear();
  memory.set(key, entry);
  if (!mock) await mkdir(CACHE, { recursive: true }).then(() => writeFile(file, JSON.stringify(entry))).catch(() => {});
  return output;
}
