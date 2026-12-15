/**
 * npm run check:street
 * Runs the live-data path with stand-in replies shaped like the providers' documented examples.
 * It proves the plumbing and the privacy filters. It does not prove that the real services answer: see check:monid.
 */
process.env.MONID_API_KEY = "stand-in";
process.env.LLM_API_KEY = "stand-in";
process.env.LLM_BASE_URL = "https://writer.test/v1";
process.env.MONID_DAILY_CAP_USD = "0.004";
process.chdir((await import("node:fs")).mkdtempSync((await import("node:path")).join((await import("node:os")).tmpdir(), "one-star-")));

const { handle } = await import("../server/app.ts");
const { scrub } = await import("../server/street.ts");
const { POTATO, SAMPLE_TWISTS } = await import("../server/samples.ts");

let failed = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failed++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
};
const asked: { endpoint: string; q: any }[] = [];
let toWriter = "";
let toNebius: { url: string; key: string; body: any } | undefined;
const frames = (text: string) => `${text.match(/[\s\S]{1,60}/g)!.map((d) => `data: ${JSON.stringify({ choices: [{ delta: { content: d } }] })}\n\n`).join("")}data: [DONE]\n\n`;
const done = (output: unknown) => Response.json({ status: "COMPLETED", providerResponse: { httpStatus: 200 }, output });
const place = (n: number, rating: number, reviews: number) => ({
  title: `Meghana Testwala ${n}`, place_id: `ChIJtestplace000${n}`, rating, reviews, type: "Biryani restaurant", open_state: "Open ⋅ Closes 11 PM",
  gps_coordinates: { latitude: 12.9352 + n * 0.0008, longitude: 77.6245 + n * 0.0006 },
});
globalThis.fetch = (async (url: string, init: any) => {
  const body = JSON.parse(init.body);
  if (String(url).startsWith("https://writer.test")) {
    toWriter = body.messages[1].content;
    return new Response(frames(POTATO));
  }
  if (String(url).includes("nebius")) {
    toNebius = { url: String(url), key: init.headers.Authorization, body };
    return new Response(frames(SAMPLE_TWISTS[0]));
  }
  const q = body.input.queryParams;
  asked.push({ endpoint: body.endpoint, q });
  if (body.endpoint === "/google/maps") return done(q.place_id ? { place_results: place(1, 3.1, 900) } : { local_results: [place(1, 3.1, 900), place(2, 3.4, 300), place(3, 3.9, 120), place(4, 4.6, 80), place(5, 2.0, 4)] });
  if (body.endpoint === "/google/reviews")
    return done({
      reviews: [
        { rating: 1, snippet: "Meghana Testwala gave me biryani with no potato at all. Asked Mr. Ramesh, he said it was implied. Call 98450 12345 for proof.", user: { name: "Priya Example" } },
        { rating: 1, snippet: "Got food poisoning here and ended up in the hospital for two whole days, avoid this place." },
        { rating: 5, snippet: "Absolutely wonderful, would come again every single day of the week." },
      ],
    });
  if (body.endpoint === "/google/maps-popular-times") return q.place_id.endsWith("2") ? Response.json({ status: "COMPLETED", providerResponse: { httpStatus: 404 }, output: null }) : done({ popular_times: { live: { busyness_score: 82 }, usual: { busyness_score: 55 } } });
  if (body.endpoint === "/open-meteo/forecast") return done({ rows: [{ date: "2026-12-15", weather: "Slight rain", temp_max: 24.4 }] });
  return done({ articles: [{ title: "New metro timings from Monday - Some Paper" }, { title: "Man arrested after accident - Other Paper" }] });
}) as any;

const post = (path: string, body: object) => handle(new Request(`http://localhost/api/${path}`, { method: "POST", body: JSON.stringify(body) }));
const here = { lat: 12.9352, lon: 77.6245, area: "Koramangala", city: "Bengaluru", country: "IN" };

const lines = (await (await post("contract", here)).text()).trim().split("\n").map((l) => JSON.parse(l));
const meta = lines.find((l) => l.t === "meta");
check(meta.source === "live" && meta.spots.length >= 3, `live contract with ${meta.spots?.length} places and ${meta.receipts?.length} receipts`);
check(lines.filter((l) => l.t === "text").map((l) => l.d).join("") === POTATO && lines.at(-1).t === "done", "the writer's text arrives complete");
const sent = JSON.parse(toWriter);
check(sent.REVIEWS.length && sent.REVIEWS.every((r: any) => r.stars <= 2), `${sent.REVIEWS.length} petty reviews reach the writer`);
check(!/Meghana|Testwala|Ramesh|Priya|98450/.test(toWriter), "no shop, staff or reviewer names, and no phone numbers");
check(!/poison|hospital/i.test(toWriter), "serious complaints are left out");
check(sent.NEWS.length === 1 && !/arrest/.test(toWriter), "grim headlines are left out");
check(!meta.spots.slice(0, 3).some((s: any) => s.gid.endsWith("5")), "a tiny shop with 4 reviews is never the target");
check(!JSON.stringify(meta).includes("Meghana"), "the browser is not told the real name either");

const tool = async (name: string, gid?: string) => (await (await post("tool", { ...here, name, gid })).json()) as any;
const busy = await tool("foot_traffic", "ChIJtestplace0001");
check(busy.value.live && busy.value.now === 82 && busy.value.label === "Busier than usual", `live busyness ${busy.value.now}, ${busy.value.label}`);
const none = await tool("foot_traffic", "ChIJtestplace0002");
check(!none.value.live && none.value.label.startsWith("Estimate"), "no data for a place becomes a labelled estimate");
check(none.receipts[0].usd === 0, "and is not counted as spending");
const door = await tool("opening_hours", "ChIJtestplace0001");
check(door.value.live && door.value.open && door.value.label === "Open · Closes 11 PM", door.value.label);
const sky = await tool("weather");
check(sky.value.kind === "rain", sky.value.label);
const before = asked.length;
await tool("foot_traffic", "ChIJtestplace0001");
check(asked.length === before, "asking again is free");
const complain = console.error;
console.error = () => {}; // the server reports every refusal, and this causes dozens
for (let i = 0; i < 30; i++) await tool("foot_traffic", `ChIJtestplaceCAP${i}`);
console.error = complain;
check(asked.length - before < 22, `the daily cap stops spending after ${asked.length - before} more calls`);
check(scrub("Try Cafe Blossom! cafe here", "Cafe Blossom") === "Try this place! cafe here", "scrub keeps ordinary words");

delete process.env.LLM_API_KEY;
process.env.NEBIUS_API_KEY = "nebius-stand-in";
const status = (await (await handle(new Request("http://localhost/api/status"))).json()) as any;
check(status.writer === "Nebius", "with only a Nebius key, Nebius is the writer");
const patch = (await (await post("twist", { program: POTATO, source: "live", street: "80 Feet Road", stars: 2, witnesses: 3, ride: "auto" })).text()).trim().split("\n").map((l) => JSON.parse(l));
check(patch.filter((l) => l.t === "text").map((l) => l.d).join("") === SAMPLE_TWISTS[0] && patch.at(-1).t === "done", "a mid-chase patch streams back from it");
check(toNebius?.url === "https://api.tokenfactory.nebius.com/v1/chat/completions" && toNebius.key === "Bearer nebius-stand-in", "the request goes to Token Factory with the server's key");
check(toNebius?.body.stream && toNebius.body.reasoning_effort === "none" && toNebius.body.max_completion_tokens === 700 && toNebius.body.model.startsWith("deepseek-ai/"), `it asks ${toNebius?.body.model} to stream without reasoning first`);

export {};
console.log(failed ? `\n${failed} checks failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
