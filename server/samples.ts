/**
 * Hand-written contracts in the same language the model writes. They double as examples in the prompt,
 * and the game plays them, marked SAMPLE on screen, when no API keys are set.
 */
export const POTATO = `root = Contract("The Missing Potato", "One biryani. Zero potatoes. Somebody pays.", phone, street, steps)
$plan = "front"
phone = [complaint, busy, hours, front, back, tip]
street = [target, crowd, guard, sack, weather, radio, mess, v1, v2, v3, v4, v5]
steps = [s1, s2, s3, s4]
complaint = Complaint(1, "Paid for a special biryani and searched it like a crime scene. No potato. Manager said it was 'implied'.", "Biryani Baazi")
traffic = Query("foot_traffic", {place: "p1"}, {now: 45, usual: 45, label: "Checking"})
door = Query("opening_hours", {place: "p1"}, {open: true, label: "Checking"})
sky = Query("weather", {}, {kind: "clear", label: "Clear"})
busy = Gauge("People outside right now", traffic.now, traffic.label)
hours = Fact("Shutters", door.label, door.open ? "bad" : "good")
front = Plan("Front door", "Full audience. Double the fame, double the heat.", 4, $plan == "front", Action([@Set($plan, "front")]))
back = Plan("Round the back", "Fewer witnesses, but the cook takes his break there.", 2, $plan == "back", Action([@Set($plan, "back")]))
tip = Tip("Potatoes first. Justice second. Then drive like the bill is coming.")
target = Target("p1", "BIRYANI BAAZI")
crowd = Crowd("p1", $plan == "front" ? traffic.now : traffic.now / 4)
guard = Lookout("p1", $plan == "front" ? "Queue Manager" : "Cook On Break", $plan == "front" ? 1 : 2)
sack = Stash("sack", "potato", "p2", 5)
weather = Sky(sky.kind)
radio = Radio("Good evening to everyone stuck at the signal. Reports of a person buying potatoes with intent. Stay hydrated.")
mess = Mess("potato", 140)
v1 = Verdict(1, "Came for lunch. Left with eleven potatoes and no answers.")
v2 = Verdict(2, "Very committed. Terrible parking.")
v3 = Verdict(5, "Finally someone said it. With vegetables.")
v4 = Verdict(1, "My dog has not stopped staring at the wall since.")
v5 = Verdict(3, "Aim was good. Attitude could be warmer.")
s1 = Step("collect", "Collect five potatoes", null, "sack")
s2 = Step("go", "Take them to Biryani Baazi", "p1")
s3 = Step("prank", "Return the missing potatoes. All of them.", "p1")
s4 = Step("escape", "Lose the Review Board")
`;

export const GYM = `root = Contract("Leg Day, 5 AM", "Their speakers start before the sun. So will yours.", phone, street, steps)
$plan = "loud"
phone = [complaint, busy, sky_now, loud, quiet, tip]
street = [target, crowd, guard, ducks, weather, radio, mess, v1, v2, v3, v4, v5]
steps = [s1, s2, s3, s4]
complaint = Complaint(1, "I live above this gym. At 5 AM the bass moves my fridge. They offered me a trial membership.", "Iron & Regret")
traffic = Query("foot_traffic", {place: "p1"}, {now: 30, usual: 30, label: "Checking"})
sky = Query("weather", {}, {kind: "clear", label: "Clear"})
busy = Gauge("Lifters inside right now", traffic.now, traffic.label)
sky_now = Fact("Street weather", sky.label, sky.kind == "rain" ? "bad" : "plain")
loud = Plan("Horn recital", "Twelve honks, no warm-up, everybody looks.", 4, $plan == "loud", Action([@Set($plan, "loud")]))
quiet = Plan("Duck delivery", "Swap the bass for ducks while they stretch.", 2, $plan == "quiet", Action([@Set($plan, "quiet")]))
tip = Tip("Hit the horn outside the door. Let the neighbourhood heal.")
target = Target("p1", "IRON & REGRET")
crowd = Crowd("p1", $plan == "loud" ? traffic.now + 20 : traffic.now / 2)
guard = Lookout("p1", $plan == "loud" ? "Morning Trainer" : "Protein Sommelier", $plan == "loud" ? 2 : 1)
ducks = Stash("ducks", "duck", "p3", 4)
weather = Sky(sky.kind)
radio = Radio("It is early, it is loud, and somebody has finally stopped pretending to enjoy it. This one goes out to the second floor.")
mess = Mess("duck", 90)
v1 = Verdict(1, "Honked through my entire plank. I have never held one longer.")
v2 = Verdict(5, "Best cardio this gym has ever caused.")
v3 = Verdict(2, "Unprofessional. The ducks were lovely.")
v4 = Verdict(1, "He looked at me, nodded, and honked again.")
v5 = Verdict(4, "My upstairs neighbour is crying. Happy tears.")
s1 = Step("collect", "Pick up four ducks", null, "ducks")
s2 = Step("honk", "Honk outside Iron & Regret", "p1", null, $plan == "loud" ? 12 : 4)
s3 = Step("prank", "Release the ducks", "p1")
s4 = Step("escape", "Disappear before the cool-down")
`;

export const REPAIR = `root = Contract("Ready By Evening", "They said one hour. That was in March.", phone, street, steps)
$plan = "sorry"
phone = [complaint, busy, hours, sorry, queue, tip]
street = [target, crowd, guard, box, block, weather, radio, mess, v1, v2, v3, v4, v5]
steps = [s1, s2, s3, s4]
complaint = Complaint(1, "Gave my phone for a cracked screen. Got back a different phone, also cracked. They called it an upgrade.", "Quick Fix-ish")
traffic = Query("foot_traffic", {place: "p1"}, {now: 40, usual: 40, label: "Checking"})
door = Query("opening_hours", {place: "p1"}, {open: true, label: "Checking"})
sky = Query("weather", {}, {kind: "clear", label: "Clear"})
busy = Gauge("Customers still waiting", traffic.now, traffic.label)
hours = Fact("Counter", door.label, door.open ? "bad" : "good")
sorry = Plan("Say it with cake", "Looks like an apology. Is not an apology.", 3, $plan == "sorry", Action([@Set($plan, "sorry")]))
queue = Plan("Everyone's phones", "The whole queue films it. Very bright, very risky.", 5, $plan == "queue", Action([@Set($plan, "queue")]))
tip = Tip("They measure time in 'just five minutes'. You do not.")
target = Target("p1", "QUICK FIX-ISH")
crowd = Crowd("p1", $plan == "queue" ? traffic.now + 35 : traffic.now)
guard = Lookout("p1", "Token Number Guy", $plan == "queue" ? 2 : 1)
box = Stash("box", $plan == "queue" ? "phone" : "cake", "p4", $plan == "queue" ? 6 : 3)
block = Blockade("p1", "COMING SOON SINCE 2019")
weather = Sky(sky.kind)
radio = Radio("If you are waiting for a repair, we are also still waiting. Here is some music for the next five to nine business weeks.")
mess = Mess($plan == "queue" ? "phone" : "cake", 110)
v1 = Verdict(1, "Waited two hours for my phone. This was the first service I received.")
v2 = Verdict(5, "Faster than the shop.")
v3 = Verdict(2, "Cake was dry. Message was clear.")
v4 = Verdict(1, "I am token number 84 and I saw everything.")
v5 = Verdict(4, "Would be a witness again.")
s1 = Step("collect", $plan == "queue" ? "Gather six broken phones" : "Pick up three cakes", null, "box")
s2 = Step("go", "Get to Quick Fix-ish", "p1")
s3 = Step("prank", "Make your delivery", "p1")
s4 = Step("escape", "Leave before they say five minutes")
`;

/** The potato job, retold for places where biryani is not the obvious lunch. */
export const FRIES = POTATO.replace('"The Missing Potato", "One biryani. Zero potatoes. Somebody pays."', '"Seven Fries", "One large fries. Seven fries. Somebody pays."')
  .replace(`"Paid for a special biryani and searched it like a crime scene. No potato. Manager said it was 'implied'.", "Biryani Baazi"`, `"Ordered large fries and counted seven. They said the bag is mostly air, for freshness.", "Fry Hard"`)
  .replace('Target("p1", "BIRYANI BAAZI")', 'Target("p1", "FRY HARD")')
  .replace("stuck at the signal", "stuck at the lights")
  .replace('"Take them to Biryani Baazi"', '"Take them to Fry Hard"')
  .replace('"Return the missing potatoes. All of them."', '"Return the missing fries. In potato form."');

export const SAMPLES = [POTATO, GYM, REPAIR, FRIES];
const SOUTH_ASIA = new Set(["IN", "PK", "BD", "LK", "NP"]);
/** The jobs played without API keys, in turn: the same three everywhere, with lunch adjusted to the region. */
export const samplesFor = (country: string) => [SOUTH_ASIA.has(country.toUpperCase()) ? POTATO : FRIES, GYM, REPAIR];

/** What the model would send mid-job: a few changed lines that rewrite the street around the player. */
export const SAMPLE_TWISTS = [
  `street = [target, crowd, guard, weather, radio, mess, v1, v2, v3, v4, v5, shut]
shut = Blockade("p1", "REVIEW BOARD AHEAD")
radio = Radio("Breaking: the Review Board has closed the street. They brought clipboards. This is now serious.")
tip = Tip("They have blocked the street. Take the small lanes, not the main road.")
phone = [complaint, busy, tip]
s4 = Step("escape", "They closed the street. Use the lanes.")`,
];
