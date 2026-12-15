import { hash, rng } from "../../src/util.ts";
import type { Tool } from "../monid.ts";
import { ANYONE, GRIEVANCES, HEADLINES, type Grievance } from "./grievances.ts";

/**
 * Stand-ins for Monid and Nebius. They answer with invented data in the shape of the real services, so the client code,
 * the privacy filters, the streaming and the OpenUI runtime all run exactly as they would with keys.
 * The pauses only make the streaming visible. They say nothing about how fast the real services are.
 */
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

// ── Monid ──

const hunts = [...new Set(GRIEVANCES.map((g) => g.hunt))];
/** Each id says which search it came from, so later questions about the place need no memory. */
const placeId = (hunt: number, spot: string, n: number) => `mock-place-${hunt}-${spot}-${n}`;

/** Five invented shops near a point: three poorly rated, one without busyness data, and one too small to pick on. */
function shops(hunt: number, lat: number, lon: number) {
  const spot = hash(`${hunt}:${lat.toFixed(3)}:${lon.toFixed(3)}`).toString(36);
  const r = rng(hash(spot));
  const turn = r() * Math.PI * 2;
  return [0, 1, 2, 3, 4].map((n) => {
    const angle = turn + (n / 5) * Math.PI * 2 + (r() - 0.5) * 0.6;
    const away = 130 + r() * 170;
    const tiny = n === 4;
    return {
      place_id: placeId(hunt, spot, n),
      title: `Testwick ${hunts[hunt]} ${n + 1}`,
      type: hunts[hunt].replace(/s$/, ""),
      rating: tiny ? 2.1 : Math.round((2.9 + n * 0.3 + r() * 0.2) * 10) / 10,
      reviews: tiny ? 7 : 90 + Math.floor(r() * 800),
      open_state: r() < 0.7 ? "Open ⋅ Closes 10 PM" : "Closed ⋅ Opens 9 AM",
      gps_coordinates: { latitude: lat + (Math.cos(angle) * away) / 111_320, longitude: lon + (Math.sin(angle) * away) / (111_320 * Math.cos((lat * Math.PI) / 180)) },
    };
  });
}

function answer(tool: Tool, q: Record<string, string | number>): unknown {
  const [, , huntId, spot, n] = String(q.place_id ?? "").split("-");
  const r = rng(hash(`${tool}:${q.place_id ?? q.latitude}:${new Date().toISOString().slice(0, 13)}`));
  if (tool === "/google/maps" && q.place_id) return { place_results: { place_id: q.place_id, open_state: hash(spot + n) % 10 < 7 ? "Open ⋅ Closes 10 PM" : "Closed ⋅ Opens 9 AM" } };
  if (tool === "/google/maps") return { local_results: shops(Math.max(0, hunts.indexOf(String(q.q))), Number(q.lat), Number(q.lon)) };
  if (tool === "/google/reviews") {
    const shop = `Testwick ${hunts[Number(huntId)]} ${Number(n) + 1}`;
    const petty = GRIEVANCES.filter((g) => g.hunt === hunts[Number(huntId)]).map((g) => ({ rating: g.stars, snippet: g.review.replaceAll("{shop}", shop).replaceAll("{staff}", "Mr. Placeholder") }));
    // The filters have to earn their keep here too.
    return { reviews: [...petty, { rating: 1, snippet: `Got food poisoning at ${shop} and had to call a lawyer about it the next day.` }, { rating: 5, snippet: `Wonderful place, ${shop} never disappoints and I come here every single week.` }] };
  }
  if (tool === "/google/maps-popular-times") {
    if (n === "3") return null;
    const usual = 30 + Math.round(r() * 40);
    return { popular_times: { live: { busyness_score: Math.max(8, Math.min(98, usual + Math.round((r() - 0.4) * 50))) }, usual: { busyness_score: usual } } };
  }
  if (tool === "/google/news") return { articles: HEADLINES.map((title) => ({ title })) };
  const sky = ["Clear sky", "Clear sky", "Partly cloudy", "Slight rain", "Fog"][Math.floor(r() * 5)];
  return { rows: [{ date: new Date().toISOString().slice(0, 10), weather: sky, temp_max: 12 + Math.round(r() * 20) }] };
}

/** Takes the request that would go to Monid and replies as Monid documents it. */
export async function mockMonid(_url: string, init: RequestInit): Promise<Response> {
  const { endpoint, input } = JSON.parse(String(init.body));
  await wait(120 + Math.random() * 260);
  const output = answer(endpoint, input.queryParams);
  return Response.json({ status: "COMPLETED", providerResponse: { httpStatus: output ? 200 : 404 }, output });
}

// ── Nebius ──

const str = (s: string) => JSON.stringify(s.replace(/["\\\n]/g, ""));

/** Turns one complaint into a contract in OpenUI Lang, in the order the real prompt asks for. */
export function mockContract(g: Grievance, target: string, stash: string, news = ""): string {
  const { loud, quiet } = g;
  const people = [...g.verdicts, ...ANYONE.slice(0, 2)];
  const steps = [
    `Step("collect", ${str(g.fetch)}, null, "stash")`,
    g.honk ? `Step("honk", ${str(g.honk)}, ${str(target)}, null, $plan == "loud" ? 9 : 4)` : `Step("go", ${str(`Drive to ${g.shop}`)}, ${str(target)})`,
    `Step("prank", ${str(g.prank)}, ${str(target)})`,
    `Step("escape", "Lose the Review Board")`,
  ];
  const radio = news ? `In the news: ${news}. In other news, somebody is buying a lot of ${g.item}s. Stay calm.` : `Somebody nearby is buying a lot of ${g.item}s. We are not saying why. Stay calm.`;
  return `root = Contract(${str(g.title)}, ${str(g.tagline)}, phone, street, steps)
$plan = "loud"
phone = [complaint, busy, hours, loud, quiet, tip]
street = [target, crowd, guard, stash, weather, radio, mess, ${people.map((_, i) => `v${i + 1}`).join(", ")}]
steps = [${steps.map((_, i) => `s${i + 1}`).join(", ")}]
complaint = Complaint(${g.stars}, ${str(g.retold)}, ${str(g.shop)})
traffic = Query("foot_traffic", {place: ${str(target)}}, {now: 45, usual: 45, label: "Checking"})
door = Query("opening_hours", {place: ${str(target)}}, {open: true, label: "Checking"})
sky = Query("weather", {}, {kind: "clear", label: "Clear"})
busy = Gauge("People outside right now", traffic.now, traffic.label)
hours = Fact("Shutters", door.label, door.open ? "bad" : "good")
loud = Plan(${str(loud[0])}, ${str(loud[1])}, ${loud[2]}, $plan == "loud", Action([@Set($plan, "loud")]))
quiet = Plan(${str(quiet[0])}, ${str(quiet[1])}, ${quiet[2]}, $plan == "quiet", Action([@Set($plan, "quiet")]))
tip = Tip(${str(g.tip)})
target = Target(${str(target)}, ${str(g.shop.toUpperCase())})
crowd = Crowd(${str(target)}, $plan == "loud" ? traffic.now : traffic.now / 4)
guard = Lookout(${str(target)}, $plan == "loud" ? ${str(loud[3])} : ${str(quiet[3])}, $plan == "loud" ? 2 : 1)
stash = Stash("stash", ${str(g.item)}, ${str(stash)}, ${g.count})
weather = Sky(sky.kind)
radio = Radio(${str(radio)})
mess = Mess(${str(g.mess)}, ${g.rain})
${people.map(([stars, text], i) => `v${i + 1} = Verdict(${stars}, ${str(text)})`).join("\n")}
${steps.map((s, i) => `s${i + 1} = ${s}`).join("\n")}
`;
}

/** Rewrites a few lines of the running contract, using what just happened to the player. */
export function mockTwist(facts: { STREET?: string; WITNESSES?: number; VEHICLE?: string }, program: string, which = Math.floor(Math.random() * 3)): string {
  const street = program.match(/^street = \[(.*)\]$/m)?.[1];
  const escape = program.match(/^(\w+) = Step\("escape"/m)?.[1];
  const target = program.match(/Target\("(\w+)"/)?.[1] ?? "p1";
  if (!street || !escape) return "";
  const road = facts.STREET || "the street";
  const ride = facts.VEHICLE || "vehicle";
  const seen = facts.WITNESSES ? `${facts.WITNESSES} witnesses` : "Several witnesses";
  const [extra, radio, goal] = [
    [`Blockade(${str(target)}, "REVIEW PENDING")`, `Breaking: the Review Board has closed ${road}. They brought clipboards.`, "They closed the street. Find another way"],
    [`Blockade(${str(target)}, "STOP AND BE RATED")`, `${seen} describe one ${ride}, moving quickly and smelling of justice.`, `They know the ${ride}. Use the lanes`],
    [`Lookout(${str(target)}, "Emergency Reviewer", 3)`, `The Review Board has called in emergency reviewers near ${road}. Some of them are off duty and furious.`, "More eyes outside. Stay out of sight"],
  ][which % 3];
  return `street = [${street}, twist]
twist = ${extra}
radio = Radio(${str(radio)})
${escape} = Step("escape", ${str(goal)})
`;
}

/** Takes the chat request that would go to Nebius and streams a reply in the same server-sent format. */
export async function mockNebius(_url: string, init: RequestInit): Promise<Response> {
  const user: string = JSON.parse(String(init.body)).messages[1].content;
  const [first, ...rest] = user.split("\n");
  const asked = JSON.parse(first);
  let text: string;
  if (asked.REVIEWS) {
    const known = asked.REVIEWS.flatMap((r: { place: string; text: string }) => GRIEVANCES.filter((g) => r.text.includes(g.key)).map((g) => ({ g, place: r.place })));
    const { g, place } = known.length ? any<{ g: Grievance; place: string }>(known) : { g: any(GRIEVANCES), place: asked.PLACES[0].id };
    const others = asked.PLACES.map((p: { id: string }) => p.id).filter((id: string) => id !== place);
    text = mockContract(g, place, any(others), any(asked.NEWS));
  } else text = mockTwist(asked, rest.join("\n"));
  const enc = new TextEncoder();
  const signal = init.signal;
  return new Response(
    new ReadableStream({
      async start(c) {
        await wait(350);
        for (const d of text.match(/[\s\S]{1,24}/g) ?? []) {
          if (signal?.aborted) return;
          c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: d } }] })}\n\n`));
          await wait(14);
        }
        c.enqueue(enc.encode("data: [DONE]\n\n"));
        c.close();
      },
    }),
  );
}
