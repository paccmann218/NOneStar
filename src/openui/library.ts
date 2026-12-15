import { createLibrary, defineComponent } from "@openuidev/lang-core";
import { z } from "zod/v4";

/**
 * One OpenUI Lang document describes a whole contract. Two renderers read the same live document:
 * the burner phone draws `phone`, the 3D street builds `street`, and the rules engine plays `steps`.
 * Shared $variables mean a tap on the phone rearranges the street with no extra model call.
 */

export const ITEMS = [
  "potato", "onion", "lemon", "chilli", "samosa", "cup", "cake", "fish", "egg", "shoe", "sock", "book",
  "phone", "speaker", "balloon", "duck", "chicken", "cone", "bucket", "plunger", "paper", "key", "flower", "chair",
] as const;
export const VERBS = ["collect", "go", "prank", "honk", "escape"] as const;
export type Item = (typeof ITEMS)[number];
export type Verb = (typeof VERBS)[number];

const place = z.string().describe('a place id from PLACES, such as "p1"');
const item = z.enum(ITEMS);
const none = () => null;

const Contract = defineComponent({
  name: "Contract",
  description: "The whole contract",
  props: z.object({
    title: z.string().describe("2 to 4 words, like a film title"),
    tagline: z.string().describe("one dry sentence, under 12 words"),
    phone: z.array(z.any()).describe("Complaint, Fact, Gauge, Plan and Tip"),
    street: z.array(z.any()).describe("Target, Crowd, Lookout, Blockade, Stash, Sky, Radio, Verdict and Mess"),
    steps: z.array(z.any()).describe("3 to 5 Step, in playing order"),
  }),
  component: none,
});

// ── On the phone ──
const Complaint = defineComponent({
  name: "Complaint",
  description: "The review behind the job, retold in your own words. Never copy it and never name a real business or person",
  props: z.object({ stars: z.number().describe("1 or 2"), text: z.string().describe("under 30 words, first person"), about: z.string().describe("invented parody shop name") }),
  component: none,
});
const Fact = defineComponent({
  name: "Fact",
  description: "A short label and value from a live Query",
  props: z.object({ label: z.string(), value: z.any(), tone: z.enum(["good", "bad", "plain"]).optional() }),
  component: none,
});
const Gauge = defineComponent({
  name: "Gauge",
  description: "A 0 to 100 bar, for live foot traffic",
  props: z.object({ label: z.string(), value: z.number(), note: z.string().optional() }),
  component: none,
});
const Plan = defineComponent({
  name: "Plan",
  description: "One way to do the job. Tapping it changes the street",
  props: z.object({
    title: z.string().describe("under 4 words"),
    detail: z.string().describe("what changes, under 14 words"),
    risk: z.number().describe("1 to 5"),
    chosen: z.any().describe('a comparison, such as $plan == "loud"'),
    action: z.any().describe('Action([@Set($plan, "loud")])'),
  }),
  component: none,
});
const Tip = defineComponent({ name: "Tip", description: "One line of advice from your fixer", props: z.object({ text: z.string() }), component: none });

// ── On the street ──
const Target = defineComponent({
  name: "Target",
  description: "The building the job is about. Its signboard changes to the parody name",
  props: z.object({ placeId: place, sign: z.string().describe("the same parody name, in capitals, under 22 letters") }),
  component: none,
});
const Crowd = defineComponent({
  name: "Crowd",
  description: "Bystanders outside a place. Each one who sees you posts a review of you, which raises your wanted stars",
  props: z.object({ placeId: place, busyness: z.number().describe("0 to 100, from the foot_traffic Query") }),
  component: none,
});
const Lookout = defineComponent({
  name: "Lookout",
  description: "Staff on guard who spot you from further away and raise the alarm",
  props: z.object({ placeId: place, role: z.string().describe("funny job title, under 4 words"), count: z.number().describe("1 to 3") }),
  component: none,
});
const Blockade = defineComponent({
  name: "Blockade",
  description: "Barriers across the street by a place",
  props: z.object({ placeId: place, reason: z.string().describe("sign on the barrier, under 4 words") }),
  component: none,
});
const Stash = defineComponent({
  name: "Stash",
  description: "Things to pick up, scattered near a place",
  props: z.object({ id: z.string(), item, placeId: place, count: z.number().describe("1 to 6") }),
  component: none,
});
const Sky = defineComponent({
  name: "Sky",
  description: "Weather over the street, from the weather Query. Rain makes the road slippery",
  props: z.object({ weather: z.any().describe('"clear", "rain" or "fog"') }),
  component: none,
});
const Radio = defineComponent({
  name: "Radio",
  description: "What the local radio host says as you drive. Use the local news given, kept light. Never joke about deaths, crime or tragedy",
  props: z.object({ text: z.string().describe("under 30 words") }),
  component: none,
});
const Verdict = defineComponent({
  name: "Verdict",
  description: "A review a bystander posts about YOU, the player, when they catch you. Give 4 to 6, all different",
  props: z.object({ stars: z.number().describe("1 to 5"), text: z.string().describe("under 16 words, deadpan") }),
  component: none,
});
const Mess = defineComponent({
  name: "Mess",
  description: "What rains on the doorstep when you finish a prank step. It should answer the complaint",
  props: z.object({ item, count: z.number().describe("40 to 160") }),
  component: none,
});

// ── The rules ──
const Step = defineComponent({
  name: "Step",
  description: "One objective. collect = pick up a whole stash. go = reach a place. prank = hold the action button at a place. honk = use the horn outside a place. escape = lose the wanted stars",
  props: z.object({
    verb: z.enum(VERBS),
    text: z.string().describe("what to do, under 9 words"),
    placeId: place.optional().describe("needed for go, prank and honk"),
    stashId: z.string().optional().describe("needed for collect"),
    count: z.number().optional().describe("for honk: 3 to 12"),
  }),
  component: none,
});

export const library = createLibrary({
  id: "one-star",
  root: "Contract",
  components: [Contract, Complaint, Fact, Gauge, Plan, Tip, Target, Crowd, Lookout, Blockade, Stash, Sky, Radio, Verdict, Mess, Step],
  componentGroups: [
    { name: "Phone", components: ["Complaint", "Fact", "Gauge", "Plan", "Tip"] },
    { name: "Street", components: ["Target", "Crowd", "Lookout", "Blockade", "Stash", "Sky", "Radio", "Verdict", "Mess"] },
    { name: "Rules", components: ["Step"] },
  ],
});

/** Live data the document can ask for while the player is inside it. Each call is one Monid request. */
export const TOOLS = [
  {
    name: "foot_traffic",
    description: "How busy a place is this minute, from 0 to 100. `usual` is normal for this hour.",
    inputSchema: { type: "object", properties: { place: { type: "string" } }, required: ["place"] },
    outputSchema: { type: "object", properties: { now: { type: "number" }, usual: { type: "number" }, label: { type: "string" } } },
  },
  {
    name: "opening_hours",
    description: "Whether a place is open right now.",
    inputSchema: { type: "object", properties: { place: { type: "string" } }, required: ["place"] },
    outputSchema: { type: "object", properties: { open: { type: "boolean" }, label: { type: "string" } } },
  },
  {
    name: "weather",
    description: "Today's weather on this street.",
    inputSchema: { type: "object", properties: {} },
    outputSchema: { type: "object", properties: { kind: { type: "string" }, label: { type: "string" } } },
  },
];
