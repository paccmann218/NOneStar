/**
 * npm run check:mock
 * Plays mock mode end to end with the network switched off: invented reviews go through the real Monid client and
 * privacy filters, the mock writer streams contracts through the real API, and the real OpenUI runtime runs them.
 */
for (const k of ["MONID_API_KEY", "NEBIUS_API_KEY", "LLM_API_KEY", "THESYS_API_KEY", "MOCK"]) delete process.env[k];
globalThis.fetch = (async (url: string) => {
  throw new Error(`mock mode tried to reach ${url}`);
}) as any;

const { handle } = await import("../server/app.ts");
const { ask, readStreet } = await import("../server/street.ts");
const { mockContract, mockTwist } = await import("../server/mock/providers.ts");
const { GRIEVANCES } = await import("../server/mock/grievances.ts");
const { LiveContract } = await import("../src/openui/live.ts");

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failed++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
};
const post = async (path: string, body: object) => (await handle(new Request(`http://localhost/api/${path}`, { method: "POST", body: JSON.stringify(body) }))).text();
const messages = (text: string) => text.trim().split("\n").map((l) => JSON.parse(l));
const here = { lat: 51.5136, lon: -0.1365, area: "Soho", city: "London", country: "GB" };

/** Runs a program the way the game does, and reports what would stop it from being played. */
async function play(program: string, patch?: string) {
  let now: any;
  const doc = new LiveContract(
    { foot_traffic: async () => ({ now: 70, usual: 50, label: "Busier than usual" }), opening_hours: async () => ({ open: true, label: "Open" }), weather: async () => ({ kind: "fog", label: "Fog" }) },
    (c) => (now = c),
  );
  doc.append(program);
  doc.finish();
  await wait(60);
  const of = (t: string) => now.street.filter((p: any) => p.type === t);
  const faults: string[] = doc.errors.map((e) => e.message);
  const verbs = now.steps.map((s: any) => s.props.verb).join(" ");
  if (!/^collect (go|honk) prank escape$/.test(verbs)) faults.push(`steps are ${verbs}`);
  if (of("Target")[0]?.props.placeId === of("Stash")[0]?.props.placeId) faults.push("the stash is at the target");
  if (of("Target")[0]?.props.sign.length > 22) faults.push("the sign is too long");
  if (of("Sky")[0]?.props.weather !== "fog") faults.push("the weather never arrived");
  if (of("Verdict").length < 4) faults.push("too few verdicts");
  const before = JSON.stringify([of("Crowd"), of("Lookout")]);
  const other = now.phone.find((p: any) => p.type === "Plan" && !p.props.chosen);
  doc.tap(other?.props.title, other?.props.action);
  await wait(60);
  if (before === JSON.stringify([of("Crowd"), of("Lookout")])) faults.push("the second plan changes nothing");
  if (patch !== undefined) {
    const parts = now.street.length;
    doc.patch(patch);
    await wait(60);
    if (now.street.length !== parts + 1) faults.push("the patch added nothing to the street");
    if (now.steps.length !== 4 || now.steps.at(-1).props.text === "Lose the Review Board") faults.push("the patch did not change the goal");
    faults.push(...doc.errors.map((e) => `after the patch: ${e.message}`));
  }
  doc.stop();
  return faults;
}

console.log("\nEvery mock contract, with every mock patch");
for (const g of GRIEVANCES) {
  const program = mockContract(g, "p1", "p2", 'A "quoted" headline');
  const faults = (await Promise.all([0, 1, 2].map((n) => play(program, mockTwist({ STREET: 'St "Giles" High Street', WITNESSES: 4, VEHICLE: "taxi" }, program, n))))).flat();
  check(!faults.length, `${g.title} ${[...new Set(faults)].join("; ")}`);
}

console.log("\nInvented reviews through the real filters");
const found = new Set<string>();
let sent = "";
for (let i = 0; i < 80 && found.size < GRIEVANCES.length; i++) {
  const street = await readStreet({ ...here, lat: here.lat + i * 0.01 }, [], []);
  sent += JSON.stringify([street.reviews, street.news]);
  for (const g of GRIEVANCES) if (street.reviews.some((r) => r.text.includes(g.key))) found.add(g.title);
}
check(found.size === GRIEVANCES.length, `all ${GRIEVANCES.length} complaints can be found ${GRIEVANCES.filter((g) => !found.has(g.title)).map((g) => g.title).join(", ")}`);
check(!/Testwick|Placeholder|555 010/i.test(sent), "shop names, staff names and phone numbers are removed");
check(!/poison|lawyer|arrest|election/i.test(sent), "the serious review and headlines are dropped");

console.log("\nThrough the API, with no network");
const status = (await (await handle(new Request("http://localhost/api/status"))).json()) as any;
check(status.mock === true && status.writer === "mock Nebius", "the server says that it is mocking");
const reply = messages(await post("contract", here));
const meta = reply.find((m) => m.t === "meta");
const program = reply.filter((m) => m.t === "text").map((m) => m.d).join("");
check(reply.filter((m) => m.t === "meta").length === 1 && meta.source === "mock", "the contract is labelled mock, never live");
check(meta.spots.length >= 3 && meta.receipts.length === 6, `${meta.spots.length} places from ${meta.receipts.length} mock lookups`);
const faults = await play(program);
check(!faults.length && reply.at(-1).t === "done", `it streams in ${reply.length - 2} pieces and can be played ${faults.join("; ")}`);
const patch = messages(await post("twist", { program, source: "mock", street: "Wardour Street", stars: 2, witnesses: 3, ride: "taxi" })).filter((m) => m.t === "text").map((m) => m.d).join("");
check(/^twist = /m.test(patch) && !(await play(program, patch)).length, "a patch streams back and lands");
const busy = JSON.parse(await post("tool", { ...here, name: "foot_traffic", gid: meta.spots[0].gid }));
check(busy.value.now >= 0 && busy.receipts.length === 1, `busyness for the target: ${busy.value.now}, ${busy.value.label}`);
const quiet: any = await ask("foot_traffic", { ...here, gid: "mock-place-0-x-3" }, true, []);
check(!quiet.live && quiet.label.startsWith("Estimate"), "a place with no data becomes a labelled estimate");

export {};
console.log(failed ? `\n${failed} checks failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
