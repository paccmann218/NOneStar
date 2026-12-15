/** Local flavour: which side to drive on, what you drive, and what the walls and signs look like. */
const DRIVE_LEFT = new Set(
  "IN GB IE AU NZ JP ZA KE UG TZ PK BD LK NP BT TH MY SG ID HK MO CY MT JM TT BB GY SR FJ MU MZ ZM ZW BW NA LS SZ MW BN TL PG".split(" "),
);
const SOUTH_ASIA = new Set(["IN", "PK", "BD", "LK", "NP"]);
const THREE_WHEELS = new Set(["TH", "KE", "NG", "EG", "ID", "TZ", "UG", "ET"]);
const EAST_ASIA = new Set("JP KR CN HK MO TW SG VN TH MY PH ID KH".split(" "));
const EUROPE = new Set("GB IE FR DE NL BE LU ES PT IT AT CH DK SE NO FI IS PL CZ SK HU SI HR RS GR TR RO BG UA EE LV LT MT CY".split(" "));
const LATIN = new Set("MX GT CU DO PR CO VE EC PE BO CL AR UY PY BR CR PA".split(" "));
const AFRICA_GULF = new Set("NG GH KE TZ UG ET ZA EG MA DZ TN SN CI CM RW AE SA QA OM KW BH JO LB IL IQ IR".split(" "));

export type Ride = "auto" | "taxi";
export interface Region {
  country: string;
  left: boolean;
  ride: Ride;
  rideName: string;
  /** Body and roof of the taxi, or body and hood of the three-wheeler. */
  paint: [string, string];
  walls: string[];
  ground: string;
  signs: string[];
  tanks: boolean;
}

const DESI_SIGNS = [
  "PANEER PRESSURE", "NAAN STOP", "MOMO SAPIENS", "IDLI WORSHIP", "SAMOSA SYNDICATE", "CHAI & REGRET", "DOSA DHARMA", "VADA POWER",
  "BHEL LABS", "PG FOR INTROVERTS", "DEPOSIT NOT REFUNDED PG", "XEROX & DREAMS", "MOBILE REPAIR & ASTROLOGY", "PARATHA REPUBLIC",
  "KIRANA KINGDOM", "MEDICAL 24x6", "LASSI COME HOME", "TUITION IMPOSSIBLE", "THALI HO", "CURRY UP", "SALON & THERAPY",
  "10 MIN DELIVERY (45)", "JUICE OF WISDOM", "EMI MOTORS", "FILTER KAAPI COURT", "BIRYANI BAAZI", "GOBI DESERT", "CUTTING EDGE CHAI",
  "STARTUP GARAGE", "TAILOR MADE UP", "ROLL NUMBER ONE", "NO PARKING PARKING",
];
const EAST_ASIA_SIGNS = [
  "NOODLE AROUND", "UDON KNOW ME", "SAKE TO ME", "MATCHA DO ABOUT NOTHING", "DIM SUM DIM ALL", "WONTON DESTRUCTION", "RICE TO MEET YOU",
  "KIMCHI CHANGES", "SEOUL FOOD", "TOFU GOOD TO BE TRUE", "BUBBLE TROUBLE TEA", "KARAOKE OR NOT", "GYOZA LOT OF NERVE", "BAO DOWN",
  "PHO REAL", "RAMEN HOLIDAY", "SOY VEY", "MISO HAPPY", "CAPSULE HOTEL (1 BED)", "24H MART (ISH)", "SOJU SORRY", "DUMPLING DRAMA",
  "CLAW MACHINE KINGS", "GACHA LUCK", "CHOPSTICK TO IT", "TEMPURA TANTRUM", "K-BBQ & REGRET", "PHOTO BOOTH 4 CUTS", "CURRY RICE CRISIS",
  "VENDING MACHINE CAFE", "TAKOYAKI TAKEOVER", "MOCHI PROBLEMS",
];
const EUROPE_SIGNS = [
  "THE CODFATHER", "FISH & QUIPS", "PINT OF NO RETURN", "BRIE-LIEVE IT", "BAGUETTE ABOUT IT", "CROISSANT CRIMES", "PASTA LA VISTA",
  "WURST CASE SCENARIO", "TAPAS TOPPED", "OLIVE OR NOTHING", "PANINI IN THE STREETS", "ESPRESSO YOURSELF", "CREPE EXPECTATIONS",
  "TO LET (NOT YOU)", "VINTAGE-ISH", "BIKES & REGRET", "STROOPWAFEL STROLL", "PRETZEL LOGIC", "NO WIFI, TALK", "SPATI ALWAYS OPEN",
  "BEER GARDEN OF EDEN", "FULL ENGLISH, HALF EMPTY", "THE GREASY SPOON", "KEBAB & AWE", "GELATO GELATO", "CHURRO-SITY",
  "QUICHE ME QUICK", "CHEESE LOUISE", "BRUNCH & BLAME", "LAUNDRETTE & LIES", "BAKERY OF DOUBT", "OPEN-ISH",
];
const LATIN_SIGNS = [
  "TACO 'BOUT IT", "GUAC & ROLL", "QUESO WHAT", "CHURRO TEMPTATION", "NACHO AVERAGE", "SALSA & SADNESS", "EMPANADA PANIC",
  "MATE & MORE MATE", "CAFE CON PRISA", "PAN DULCE VITA", "AGUA FRESCA FRESCA", "LUCHA LIBRE GYM", "TORTA-LLY", "PALETAS & PROBLEMS",
  "MERCADITO MAYBE", "TAMALE TOMORROW", "MICHELADA MONDAY", "AREPA REPAIR", "CEVICHE SERVICE", "ACAI & CRY", "PASTEL & PRAYERS",
  "BRIGADEIRO BRIGADE", "QUINCEANERA QUEENS", "FARMACIA FOREVER", "TACO TUESDAY (DAILY)", "TORTILLA TOWER", "MOLE MONEY",
  "HORCHATA HOTLINE", "CHIMICHURRI CHURCH", "DULCE DE LECHE-ISH", "BIKE & BOLERO", "SALON BONITA",
];
const AFRICA_GULF_SIGNS = [
  "SUYA LATER", "JOLLOF WARS", "FALAFEL APART", "HUMMUS AMONG US", "SHAWARMA DRAMA", "KOSHARI & SORRY", "PEPPER SOUP & PRAYER",
  "GOD'S TIME PHONES", "NO WAHALA HAIR", "CHOP LIFE CAFE", "PUFF PUFF & PATIENCE", "OKADA EXPRESS", "NYAMA CHOMA CORNER",
  "CHAPATI CHAPTER", "KEBAB & AWE", "MINT TEA TIME", "SPICE SPICE BABY", "GENERATOR & SONS", "BLESSED CUTS SALON", "TRUST GOD AUTOS",
  "KARAK O'CLOCK", "MANDAZI MONDAY", "PLANTAIN & SIMPLE", "SHISHA & SHAME", "DATES & DEADLINES", "BUKKA OF DOUBT",
  "OUD & OUT", "LIGHT DEY, LIGHT NO DEY", "TAILOR OF TOMORROW", "MALL OF MAYBE", "BOLE & BEANS", "MOBILE MONEY MONEY",
];
const WORLD_SIGNS = [
  "BEAN THERE", "WOK THIS WAY", "LORD OF THE FLIES", "BREW HA HA", "CURL UP & DYE", "NACHO AVERAGE", "PITA PLAN", "GRILL SEEKERS",
  "LETTUCE EAT", "SOLE SURVIVOR", "RENT IS DUE", "OPEN-ISH", "COLD BREW COURT", "THE LAST STRAW", "DOUGH NOT DISTURB", "LAUNDRY & LIES",
  "PIZZA THE ACTION", "SUSHI & SONS", "BAO DOWN", "PRESSED FOR TIME", "GYM & TONIC", "PHONE CASE CLOSED", "CHEESY DOES IT", "KEBAB & AWE",
  "24 HOURS (MOST DAYS)", "VAPOUR & PAPER", "MILK & MONEY", "FRY HARD", "THE DAILY CRUMB", "THREAD & BUTTER", "PLANTS & REGRET", "WASH & WONDER",
];

const WALLS = {
  desi: ["#e9d9b6", "#f0b7a0", "#b9d8c2", "#f2df8f", "#b5cfe3", "#e3a678", "#d9c6df", "#f4ead5", "#c98a68", "#a9c7a0", "#f3c9b5", "#d7d2c6"],
  // Tiled concrete, white and grey, with the odd warm one.
  east: ["#e8e6e1", "#cfd2d4", "#b9bec2", "#f1efe8", "#d9d2c5", "#9aa3a8", "#e4dccb", "#c7c0b5", "#f3e4d2", "#a8b3b9", "#d6d9de", "#8d969c"],
  // Stone, stucco and brick.
  europe: ["#e9dcc2", "#d8c3a0", "#c98f6b", "#b7674f", "#efe5d2", "#d9b98a", "#c4b5a0", "#e7cfa9", "#a9744f", "#f2e8d8", "#cdb79b", "#8e5b45"],
  latin: ["#f2c14e", "#e07a5f", "#81b29a", "#f4f1de", "#e9a8b9", "#5fa8d3", "#f6bd60", "#c97b84", "#84a59d", "#f7ede2", "#e5989b", "#b5838d"],
  // Sand, render and whitewash.
  sand: ["#e8d5b5", "#d9b48f", "#c9a27c", "#f1e3c8", "#b9896a", "#e2c79f", "#d4bfa0", "#cfae8a", "#f3ead7", "#a97f5f", "#e6d2ac", "#c7b299"],
  world: ["#d9d0c0", "#b98a6c", "#a65f48", "#c9c4ba", "#e6dfd0", "#8f9aa3", "#d7b98f", "#b7aca0", "#cfd5d8", "#9c7a64", "#e0cdb2", "#7f8a86"],
};

/** What the local taxis look like: body, then roof. A detail people from there notice straight away. */
const CABS: Record<string, [string, string]> = {
  GB: ["#1c1e22", "#1c1e22"], FR: ["#2b2e33", "#2b2e33"], NL: ["#1c1e22", "#1c1e22"], DE: ["#efe6c8", "#efe6c8"], AT: ["#efe6c8", "#efe6c8"],
  JP: ["#26304a", "#26304a"], KR: ["#e8762b", "#e8762b"], HK: ["#c8202a", "#d9d9d9"], SG: ["#2f63b6", "#2f63b6"], MX: ["#e64a8a", "#f4f4f2"],
  AR: ["#1c1e22", "#f6c21c"], ES: ["#f4f4f2", "#f4f4f2"], IT: ["#f4f4f2", "#f4f4f2"], AU: ["#f4f4f2", "#f4f4f2"], CA: ["#f4f4f2", "#f4f4f2"],
  EG: ["#f4f4f2", "#f4f4f2"], AE: ["#d9c9a3", "#c8202a"], VN: ["#f4f4f2", "#2e8b57"], PT: ["#1c1e22", "#2e8b57"], TR: ["#f6c21c", "#f6c21c"],
};
/** The same for three-wheelers: body, then hood. */
const THREE_WHEELERS: Record<string, [string, string]> = {
  TH: ["#1d6fb8", "#e8e2d4"], NG: ["#f2c21b", "#0b6b45"], KE: ["#c8202a", "#1c1e22"], EG: ["#1c1e22", "#c8202a"], ID: ["#2e8b57", "#f2c21b"],
};

export function regionFor(country: string): Region {
  const c = country.toUpperCase();
  const desi = SOUTH_ASIA.has(c);
  const auto = desi || THREE_WHEELS.has(c);
  const kind = desi ? "desi" : EAST_ASIA.has(c) ? "east" : EUROPE.has(c) ? "europe" : LATIN.has(c) ? "latin" : AFRICA_GULF.has(c) ? "sand" : "world";
  return {
    country: c,
    left: DRIVE_LEFT.has(c),
    ride: auto ? "auto" : "taxi",
    rideName: auto ? (desi ? "auto" : "tuk-tuk") : "taxi",
    paint: auto ? (THREE_WHEELERS[c] ?? ["#0d7a4f", "#f6c21c"]) : (CABS[c] ?? ["#f6c21c", "#f6c21c"]),
    walls: WALLS[kind],
    ground: auto ? "#b3997a" : kind === "sand" ? "#c2ab8a" : "#9c9a92",
    signs: { desi: DESI_SIGNS, east: EAST_ASIA_SIGNS, europe: EUROPE_SIGNS, latin: LATIN_SIGNS, sand: AFRICA_GULF_SIGNS, world: WORLD_SIGNS }[kind],
    tanks: auto,
  };
}
