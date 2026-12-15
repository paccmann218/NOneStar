/**
 * npm run check:nebius
 * Asks the real model for one contract about a made-up street, plays it through the real OpenUI runtime,
 * and prints how fast it streamed and whether the game could use it. Needs NEBIUS_API_KEY, not Monid.
 */
import { write, writer } from "../server/app.ts";
import { contractPrompt } from "../server/prompt.ts";
import { LiveContract, type Contract } from "../src/openui/live.ts";

process.env.MOCK = "0"; // only the real service counts here
const w = writer();
if (!w) {
  console.log("No NEBIUS_API_KEY found. Copy .env.example to .env.local, add the key, and run this again.");
  process.exit(1);
}
console.log(`Writer: ${w.name}, ${w.model}`);
const street = {
  STREET: { area: "Koramangala", city: "Bengaluru", country: "IN" },
  PLACES: [
    { id: "p1", type: "Biryani restaurant", rating: 3.1, hours: "Open · Closes 11 PM" },
    { id: "p2", type: "Supermarket", rating: 3.9, hours: "Open · Closes 10 PM" },
    { id: "p3", type: "Gym", rating: 4.2, hours: "Open 24 hours" },
  ],
  REVIEWS: [
    { place: "p1", type: "Biryani restaurant", stars: 1, text: "Ordered the special biryani and there was no potato in it. When I asked, they said it was implied." },
    { place: "p1", type: "Biryani restaurant", stars: 2, text: "Waited fifty minutes and the raita arrived a day before the rice, or so it felt." },
  ],
  NEWS: ["New metro timings from Monday"],
};

let now: Contract | undefined;
const doc = new LiveContract(
  {
    foot_traffic: async () => ({ now: 60, usual: 45, label: "Busier than usual" }),
    opening_hours: async () => ({ open: true, label: "Open" }),
    weather: async () => ({ kind: "clear", label: "Clear" }),
  },
  (c) => (now = c),
);
const started = performance.now();
const since = () => `${((performance.now() - started) / 1000).toFixed(1)} s`;
let first = "";
for await (const d of write(contractPrompt(), JSON.stringify(street), 2600, AbortSignal.timeout(60_000))) {
  first ||= since();
  doc.append(d);
}
doc.finish();
await new Promise((r) => setTimeout(r, 200));
console.log(`First words after ${first}, finished after ${since()}\n\n${doc.program}\n`);

const verbs = now?.steps.map((s) => s.props.verb) ?? [];
const checks: [boolean, string][] = [
  [doc.errors.length === 0, `no errors ${doc.errors.map((e) => e.message).join("; ")}`],
  [!!now?.title && now.phone.length > 2 && now.street.length > 4, `"${now?.title}": ${now?.phone.length} parts on the phone, ${now?.street.length} on the street`],
  [now?.phone.filter((p) => p.type === "Plan").length === 2, "two plans to choose from"],
  [verbs.includes("prank") && verbs.at(-1) === "escape", `steps: ${verbs.join(", ")}`],
];
for (const [ok, what] of checks) console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
doc.stop();
process.exit(checks.every(([ok]) => ok) ? 0 : 1);
