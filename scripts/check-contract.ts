/**
 * npm run check:contract
 * Streams every sample contract through the real OpenUI runtime and checks that it is playable:
 * it parses, its queries run, tapping the second plan changes the street, and a mid-job patch lands.
 */
import { LiveContract, type Contract } from "../src/openui/live.ts";
import { SAMPLES, SAMPLE_TWISTS } from "../server/samples.ts";
import { contractPrompt, twistPrompt } from "../server/prompt.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failed++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
};

for (const text of SAMPLES) {
  const asked: string[] = [];
  let now!: Contract;
  let frames = 0;
  const doc = new LiveContract(
    {
      foot_traffic: async (a) => (asked.push(`foot_traffic ${a.place}`), { now: 80, usual: 60, label: "Busier than usual" }),
      opening_hours: async (a) => (asked.push(`opening_hours ${a.place}`), { open: true, label: "Open" }),
      weather: async () => (asked.push("weather"), { kind: "rain", label: "Rain" }),
    },
    (c) => ((now = c), frames++),
  );
  let firstPhone = -1;
  for (let i = 0; i < text.length; i += 40) {
    doc.append(text.slice(i, i + 40));
    await wait(32);
    if (firstPhone < 0 && now?.phone.length) firstPhone = i;
  }
  doc.finish();
  await wait(120);
  const of = (t: string) => now.street.filter((p) => p.type === t);
  console.log(`\n${now.title}`);
  check(doc.errors.length === 0, `no errors ${doc.errors.map((e) => e.message).join("; ")}`);
  check(firstPhone < text.length * 0.5, `phone starts filling at ${Math.round((100 * firstPhone) / text.length)}% of the text`);
  check(now.steps.some((s) => s.props.verb === "prank") && now.steps.at(-1)?.props.verb === "escape", `${now.steps.length} steps, ends in an escape`);
  check(of("Sky")[0]?.props.weather === "rain", "live weather reached the street");
  check(asked.length >= 2, `asked for ${[...new Set(asked)].join(", ")}`);
  const before = JSON.stringify([of("Crowd"), of("Lookout"), of("Stash")]);
  const plans = now.phone.filter((p) => p.type === "Plan");
  check(plans.length === 2 && plans.filter((p) => p.props.chosen).length === 1, "two plans, one chosen");
  const other = plans.find((p) => !p.props.chosen)!;
  doc.tap(other.props.title, other.props.action);
  await wait(120);
  check(before !== JSON.stringify([of("Crowd"), of("Lookout"), of("Stash")]), `tapping "${other.props.title}" changed the street`);
  if (text === SAMPLES[0]) {
    doc.patch(SAMPLE_TWISTS[0]);
    await wait(120);
    check(of("Blockade").length === 1 && now.steps.at(-1)?.props.text.startsWith("They closed"), "mid-job patch added a blockade and changed the last step");
    check(doc.errors.length === 0, `no errors after the patch ${doc.errors.map((e) => e.message).join("; ")}`);
  }
  doc.stop();
}
console.log(`\nprompts: contract ${contractPrompt().length} characters, twist ${twistPrompt().length}`);
console.log(failed ? `\n${failed} checks failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
