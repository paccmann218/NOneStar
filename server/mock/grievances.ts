import type { Item } from "../../src/openui/library.ts";

/**
 * Invented complaints about invented shops, for mock mode. None of this is real data, and no real review was copied.
 * `review` is what the mock Monid returns. The rest is what the mock Nebius makes of it.
 */
export interface Grievance {
  /** The search that finds it, as in HUNTS in street.ts. */
  hunt: string;
  /** Words that survive the privacy filter, so the writer can tell which review it was given. */
  key: string;
  stars: 1 | 2;
  review: string;
  retold: string;
  title: string;
  tagline: string;
  shop: string;
  /** What to collect, then what lands on the doorstep. */
  item: Item;
  fetch: string;
  count: number;
  mess: Item;
  rain: number;
  prank: string;
  /** Title, detail and risk of each plan, then who is on guard. */
  loud: [title: string, detail: string, risk: number, guard: string];
  quiet: [title: string, detail: string, risk: number, guard: string];
  honk?: string;
  tip: string;
  verdicts: [stars: number, text: string][];
}

export const GRIEVANCES: Grievance[] = [
  {
    hunt: "restaurants", key: "soup of yesterday", stars: 1,
    review: "Asked for the soup of the day at {shop}. It was the soup of yesterday. {staff} confirmed this and seemed proud of it.",
    retold: "Ordered the soup of the day. It was the soup of yesterday. The waiter confirmed it, with pride.",
    title: "Soup of Yesterday", tagline: "The menu said today. The spoon said otherwise.", shop: "Broth & Found",
    item: "onion", fetch: "Pick up five fresh onions", count: 5, mess: "onion", rain: 140, prank: "Donate today's ingredients",
    loud: ["Lunch rush", "Every table gets a view of the delivery.", 4, "Head Ladle"],
    quiet: ["Kitchen door", "Fewer diners, but the chef is out for air.", 2, "Chef On Break"],
    tip: "Fresh onions. They will not recognise them at first.",
    verdicts: [[1, "I cried. It was the onions. Mostly."], [5, "Finally, something from this week."], [2, "Delivery was quick. Portion was unreasonable."]],
  },
  {
    hunt: "restaurants", key: "wobbled all through dinner", stars: 2,
    review: "Our table at {shop} wobbled all through dinner. They fixed it by folding up our menu, so we ordered from memory.",
    retold: "The table wobbled all through dinner. They fixed it with our menu. We ordered from memory.",
    title: "Table for Two Legs", tagline: "Dinner was lovely. It kept moving.", shop: "Tilt & Grill",
    item: "book", fetch: "Find four books to prop things up", count: 4, mess: "book", rain: 120, prank: "Level the tables. All of them",
    loud: ["Full dining room", "Everyone sees the books come down.", 4, "Floor Manager, Sloping"],
    quiet: ["After the starters", "Half the crowd has gone to find a flat table.", 2, "Napkin Engineer"],
    tip: "Thick books. This is structural work.",
    verdicts: [[4, "My table is level and I have started a novel."], [1, "Hit by a thesaurus. Struck, smitten, walloped."], [3, "Good selection. Poor shelving."]],
  },
  {
    hunt: "cafes", key: "cup said Steve", stars: 1,
    review: "Spelled my name three times at {shop}. The cup said Steve. My name has nine letters and none of them are in Steve.",
    retold: "Spelled my name three times. The cup said Steve. I am not a Steve. I have never met one.",
    title: "Not Steve", tagline: "One flat white. Wrong everything else.", shop: "Brew's Mistake",
    item: "cup", fetch: "Collect six cups, all marked Steve", count: 6, mess: "cup", rain: 150, prank: "Call for Steve. Deliver to everyone",
    loud: ["Morning queue", "The whole line turns round at once.", 4, "Barista, Emotional"],
    quiet: ["Side window", "Two regulars and one very alert laptop.", 2, "Loyalty Card Officer"],
    honk: "Honk until somebody answers to Steve",
    tip: "If anyone asks, you are also Steve.",
    verdicts: [[1, "I am Steve. This has been a terrible morning."], [5, "First time they got the order right. All of it."], [2, "Strong coffee. Stronger point."]],
  },
  {
    hunt: "cafes", key: "wifi password", stars: 2,
    review: "The wifi password at {shop} is printed on the receipt, and the receipt is emailed to you. Think about that for a moment.",
    retold: "The wifi password is on the receipt. The receipt is sent by email. I am still standing here.",
    title: "Password Incorrect", tagline: "To get online, first get online.", shop: "Grounds for Appeal",
    item: "paper", fetch: "Gather five printed receipts", count: 5, mess: "paper", rain: 160, prank: "Deliver the receipts by hand",
    loud: ["Front counter", "Every laptop lid goes up.", 4, "Router Guardian"],
    quiet: ["Back patio", "Weak signal, fewer witnesses.", 2, "Muffin Security"],
    tip: "Paper still works offline. Show them.",
    verdicts: [[5, "Found the password. It was 'password'."], [2, "I came for the wifi and got 160 receipts."], [1, "My meeting saw everything. I was not on mute."]],
  },
  {
    hunt: "gyms", key: "out of order for eleven months", stars: 1,
    review: "The treadmill at {shop} has been out of order for eleven months. So is the sign that says so. {staff} told me to imagine the running.",
    retold: "The treadmill has been broken for eleven months. I was told to imagine the running.",
    title: "Out of Order", tagline: "Membership is monthly. Repairs are not.", shop: "Sit-Ups & Downs",
    item: "shoe", fetch: "Pick up five running shoes", count: 5, mess: "shoe", rain: 130, prank: "Return the steps you never took",
    loud: ["Peak hour", "Twelve honks, one for every month.", 4, "Morning Trainer"],
    quiet: ["Cool-down", "They are stretching. They cannot chase you.", 2, "Towel Inspector"],
    honk: "Honk once for every lost month",
    tip: "Warm up first. It is more than they did.",
    verdicts: [[5, "Most movement I have seen in here since spring."], [1, "Dropped my protein. And my guard."], [3, "All left shoes. Respect."]],
  },
  {
    hunt: "mobile phone repair", key: "sold me my own case", stars: 1,
    review: "{shop} fixed my screen, kept my phone case, and then sold me my own case. Call them on 555 010 0199 if you want yours back.",
    retold: "They fixed my screen, kept my case, then sold me my own case. At a discount, they said.",
    title: "Case Closed", tagline: "The repair was free. Getting it back was not.", shop: "Phoney Repairs",
    item: "phone", fetch: "Gather five phones with no cases", count: 5, mess: "phone", rain: 110, prank: "Drop off a few repairs",
    loud: ["The whole queue", "Forty people, all with cameras that work.", 5, "Token Number Guy"],
    quiet: ["Closing time", "One tired clerk and a very loud shutter.", 3, "Screwdriver Intern"],
    tip: "Tell them you need it in an hour. Watch their faces.",
    verdicts: [[1, "Token 84. I saw everything and I am still waiting."], [4, "Quickest drop-off this shop has ever had."], [2, "One of them was ringing. It was for me."]],
  },
  {
    hunt: "hair salon", key: "asked for a small trim", stars: 2,
    review: "I asked for a small trim at {shop}. I now own four hats. {staff} said it would grow back and then checked the calendar.",
    retold: "Asked for a small trim. I now own four hats. She said it would grow back, then checked a calendar.",
    title: "Just a Trim", tagline: "A little off the top. And the sides. And the plan.", shop: "Hair Today",
    item: "bucket", fetch: "Find five buckets. They are hats now", count: 5, mess: "bucket", rain: 100, prank: "Hats for everybody",
    loud: ["Saturday bookings", "Every chair is full and facing the window.", 4, "Senior Fringe Officer"],
    quiet: ["Under the dryers", "Nobody in there can hear a thing.", 2, "Tea And Magazines"],
    tip: "A bucket suits most face shapes.",
    verdicts: [[5, "Better coverage than I left with."], [1, "I was mid-rinse. I am still mid-rinse."], [3, "Bold look. Handle is awkward."]],
  },
  {
    hunt: "bakery", key: "Happy Birthday In Blue", stars: 1,
    review: "I told {shop} to write Happy Birthday, in blue. The cake says Happy Birthday In Blue. In red. My daughter asked who Blue is.",
    retold: "Asked for Happy Birthday, in blue. The cake says HAPPY BIRTHDAY IN BLUE. In red.",
    title: "Happy Birthday In Blue", tagline: "They followed the instructions. All of them.", shop: "Dough Not Disturb",
    item: "cake", fetch: "Collect four cakes with typos", count: 4, mess: "cake", rain: 120, prank: "Return to sender, in writing",
    loud: ["Shop window", "The morning queue gets cake. Quickly.", 4, "Icing Supervisor"],
    quiet: ["Delivery bay", "Just the driver, and he has seen worse.", 2, "Flour Sweeper"],
    tip: "Carry them level. It is the last dignified part.",
    verdicts: [[5, "Came for bread. Left wearing dessert."], [1, "Who is Blue?"], [2, "Sponge was light. Message was heavy."]],
  },
  {
    hunt: "laundry", key: "eight socks", stars: 2,
    review: "Gave {shop} eight socks and got seven back, with a receipt for seven. {staff} asked me whether I was sure I had two feet.",
    retold: "Gave them eight socks. Got seven back, and a receipt for seven. They asked how many feet I had.",
    title: "The Eighth Sock", tagline: "It went in. It did not come out.", shop: "Lost & Fold",
    item: "sock", fetch: "Round up six single socks", count: 6, mess: "sock", rain: 160, prank: "Ask them to find the pair",
    loud: ["Spin cycle", "The whole shop is sitting there with nothing to do.", 4, "Chief Of Folding"],
    quiet: ["Drop-off hatch", "One bell, one clerk, no questions.", 2, "Lint Collector"],
    tip: "None of them match. That is the point.",
    verdicts: [[4, "One of these is mine. I have waited since June."], [1, "Static everywhere. I am stuck to a stranger."], [3, "Clean socks, dirty trick."]],
  },
  {
    hunt: "sweet shop", key: "weighed the box", stars: 1,
    review: "{shop} weighed the box along with the sweets, and the box won. I have paid for cardboard by the kilo.",
    retold: "They weighed the sweets with the box on. The box won. I bought cardboard by the kilo.",
    title: "Net Weight: Box", tagline: "Half a kilo of sweets. Most of it was lid.", shop: "Bitter Sweets",
    item: "lemon", fetch: "Pick up five lemons, unboxed", count: 5, mess: "lemon", rain: 150, prank: "Balance the flavour",
    loud: ["Festival queue", "Everyone is here and nobody is calm.", 5, "Keeper Of The Scale"],
    quiet: ["Tasting counter", "Two aunties. Do not underestimate them.", 3, "Sample Controller"],
    tip: "Life gave you cardboard. Give back lemons.",
    verdicts: [[1, "Lemon in my handbag. Lemon in my life."], [5, "Sold by the piece. No box. Refreshing."], [2, "Sour experience, as advertised."]],
  },
  {
    hunt: "furniture store", key: "one screw short", stars: 2,
    review: "My chair from {shop} came one screw short. They sent a replacement chair, two screws short. I am building a pattern.",
    retold: "The chair came one screw short. The replacement came two short. I have stopped sitting down.",
    title: "Some Assembly", tagline: "Everything you need, apart from one thing.", shop: "Flatly Packed",
    item: "key", fetch: "Find five of the missing parts", count: 5, mess: "chair", rain: 60, prank: "Return the chairs, assembled by gravity",
    loud: ["Showroom floor", "Families are watching from the sofas.", 4, "Sofa Consultant"],
    quiet: ["Loading bay", "Only the forklift, and it is slow.", 2, "Forklift Poet"],
    tip: "Do not read the instructions. They did not.",
    verdicts: [[3, "Landed in my basket. Ninety percent of a chair."], [1, "I was testing a bed. I was asleep."], [5, "Best assembly service in the city."]],
  },
  {
    hunt: "supermarket", key: "trolley pulls to the left", stars: 2,
    review: "Every trolley pulls to the left at {shop}. I went in for milk and have only ever seen the pickle aisle.",
    retold: "Every trolley pulls left. I went in for milk. I have only ever seen the pickle aisle.",
    title: "Pulls Left", tagline: "You can shop anywhere, as long as it is left.", shop: "Aisle Be Back",
    item: "cone", fetch: "Collect five traffic cones", count: 5, mess: "cone", rain: 110, prank: "Mark out a straight line",
    loud: ["Main entrance", "Doors open, people come out, cones come down.", 4, "Trolley Marshal"],
    quiet: ["Bottle return", "Quiet, sticky, one witness.", 2, "Bag Checker"],
    tip: "Steer right. Always right.",
    verdicts: [[5, "Walked straight to the milk. I wept."], [2, "Unexpected cone in the bagging area."], [1, "I have been in pickles since Tuesday."]],
  },
];

export const ANYONE: [stars: number, text: string][] = [
  [1, "Very loud. Very specific."],
  [3, "Aim was good. Attitude could be warmer."],
  [2, "Committed to the bit. Terrible parking."],
  [4, "Would be a witness again."],
];

/** Invented headlines. The last two are there to be caught by the filter. */
export const HEADLINES = [
  "Pigeon found riding the same bus every morning - The Mock Times",
  "Council promises to finish bench - The Mock Times",
  "Local choir asks everyone to please stop humming along - Example Herald",
  "Roundabout wins award for being round - Example Herald",
  "Man arrested after argument over parking - The Mock Times",
  "Election results due tonight - Example Herald",
];
