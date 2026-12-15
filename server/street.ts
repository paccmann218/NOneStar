import { run, type Receipt } from "./monid.ts";

export interface Spot {
  id: string;
  /** Google place id. Sent to the browser so live queries can ask about the same place again. */
  gid: string;
  lat: number;
  lon: number;
  type: string;
  rating: number;
  open: string;
}
export interface Street {
  spots: Spot[];
  reviews: { place: string; type: string; stars: number; text: string }[];
  news: string[];
}
export interface Where {
  lat: number;
  lon: number;
  area: string;
  city: string;
  country: string;
}

const HUNTS = ["restaurants", "cafes", "gyms", "mobile phone repair", "hair salon", "bakery", "laundry", "sweet shop", "furniture store", "supermarket"];

/** Petty complaints only. Anything serious about a real person or place stays out of a comedy. */
const SERIOUS =
  /poison|hospital|sick|vomit|diarr|allerg|injur|blood|bleed|\bdie[ds]?\b|death|dead|kill|assault|attack|hit me|beat|slap|harass|molest|grop|rape|sexual|racis|caste|muslim|hindu|christian|\bjew|religio|north.?indian|south.?indian|gay|police|theft|stole|robb|fraud|scam|court|lawyer|drunk|drug|child|baby|pregnan|disab|suicid|cockroach|\brat\b|worm/i;

/** Strips names, handles, phone numbers and links, so no real shop or person reaches the model. */
export function scrub(text: string, shop: string) {
  let t = text.replace(/https?:\S+|www\.\S+|\S+@\S+|[@#]\w+/g, "").replace(/\+?\d[\d\s-]{7,}\d/g, "");
  const words = shop.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);
  if (shop.length > 2) t = t.replaceAll(new RegExp(shop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "this place");
  for (const w of words) if (!COMMON.test(w)) t = t.replaceAll(new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, "giu"), "this place");
  return t.replace(/\b(mr|mrs|ms|dr|sir|madam)\.?\s+\p{Lu}\p{L}+/giu, "the staff").replace(/(this place[\s,]*){2,}/gi, "this place ").replace(/\s+/g, " ").trim();
}
const COMMON =
  /^(restaurant|cafe|coffee|hotel|bakery|salon|unisex|store|shop|mobile|phone|repair|service|services|centre|center|laundry|fitness|studio|house|kitchen|food|foods|biryani|dosa|pizza|burger|chicken|sweets|sweet|juice|family|veg|indian|chinese|south|north|street|road|block|main|cross|furniture|super|market|supermarket|spa|hair|beauty)$/i;

const metres = (a: Where, lat: number, lon: number) => Math.hypot((lat - a.lat) * 111_320, (lon - a.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180));

/** Reads the real street: places, their worst petty reviews, and today's local news. */
export async function readStreet(w: Where, seen: string[], receipts: Receipt[]): Promise<Street> {
  const gl = w.country.toLowerCase();
  const first = Math.floor(Math.random() * HUNTS.length);
  const hunts = [HUNTS[first], HUNTS[(first + 1 + Math.floor(Math.random() * (HUNTS.length - 1))) % HUNTS.length]];
  const at = { lat: w.lat.toFixed(4), lon: w.lon.toFixed(4), m: 700 };
  const [found, news] = await Promise.all([
    Promise.all(hunts.map((q) => run("/google/maps", { q, type: "search", hl: "en", gl, ...at }, receipts))),
    run("/google/news", { q: w.city || w.area, hl: "en-US", gl: w.country.toUpperCase(), limit: 8 }, receipts).catch(() => null),
  ]);
  const places = found
    .flatMap((f) => f?.local_results ?? [])
    .filter((p: any, i: number, all: any[]) => p.place_id && p.gps_coordinates && all.findIndex((o) => o.place_id === p.place_id) === i)
    .map((p: any) => ({ ...p, lat: Number(p.gps_coordinates.latitude), lon: Number(p.gps_coordinates.longitude) }))
    .filter((p: any) => metres(w, p.lat, p.lon) < 620);
  // Bigger, worse-rated places first: plenty of people have already said it, and no tiny shop gets singled out.
  const ranked = places.filter((p: any) => (p.reviews ?? 0) >= 60 && !seen.includes(p.place_id)).sort((a: any, b: any) => (a.rating ?? 5) - (b.rating ?? 5));
  const targets = ranked.slice(0, 3);
  const rest = places.filter((p: any) => !targets.includes(p)).slice(0, 4);
  const spots: Spot[] = [...targets, ...rest].map((p: any, i) => ({
    id: `p${i + 1}`,
    gid: p.place_id,
    lat: p.lat,
    lon: p.lon,
    type: String(p.type ?? "Shop"),
    rating: Number(p.rating) || 0,
    open: String(p.open_state ?? p.hours ?? ""),
  }));
  const reviews = (
    await Promise.all(
      targets.map(async (p: any, i: number) => {
        const r = await run("/google/reviews", { place_id: p.place_id, sort_by: "ratingLow", num: 20, hl: "en", gl }, receipts).catch(() => null);
        return (r?.reviews ?? [])
          .map((v: any) => ({ place: `p${i + 1}`, type: String(p.type ?? "Shop"), stars: Number(v.rating), text: String(v.snippet ?? v.text ?? "") }))
          .filter((v: any) => v.stars <= 2 && v.text.length > 45 && !SERIOUS.test(v.text))
          .slice(0, 6)
          .map((v: any) => ({ ...v, text: scrub(v.text, String(p.title ?? "")).slice(0, 320) }));
      }),
    )
  ).flat();
  const headlines = (news?.articles ?? [])
    .map((a: any) => String(a.title ?? "").replace(/ - [^-]+$/, ""))
    .filter((t: string) => t && !SERIOUS.test(t) && !/murder|accident|arrest|crash|fire|flood|war|terror|election|minister|party|bjp|congress/i.test(t))
    .slice(0, 4);
  return { spots, reviews, news: headlines };
}

const hour = (lon: number) => (new Date().getUTCHours() + lon / 15 + 24) % 24;

/** Answers a live Query() from the running document. `live` is false when the value is an estimate. */
export async function ask(name: string, a: { gid?: string; lat: number; lon: number; country: string }, live: boolean, receipts: Receipt[]) {
  const usual = Math.round(28 + 45 * Math.max(0, Math.sin(((hour(a.lon) - 8) / 14) * Math.PI)));
  if (name === "foot_traffic") {
    if (live && a.gid) {
      const r = await run("/google/maps-popular-times", { place_id: a.gid, hl: "en", gl: a.country.toLowerCase() }, receipts);
      const t = r?.popular_times;
      const read = (...keys: string[]) => {
        for (const k of keys) {
          const v = t?.[k];
          const n = Number(typeof v === "object" && v ? (v.busyness_score ?? v.busyness ?? v.value ?? v.level ?? v.percent) : v);
          if (v != null && Number.isFinite(n)) return Math.min(100, Math.max(0, n));
        }
      };
      const now = read("live", "live_busyness", "current", "current_busyness", "now");
      const normal = read("usual", "usual_busyness", "typical", "average");
      const value = now ?? normal;
      if (value != null) return { live: true, now: value, usual: normal ?? value, label: now == null ? "Usual for this hour" : normal == null ? "Live" : now > normal + 8 ? "Busier than usual" : now < normal - 8 ? "Quieter than usual" : "About normal" };
    }
    return { live: false, now: usual, usual, label: "Estimate for this hour" };
  }
  if (name === "opening_hours") {
    if (live && a.gid) {
      const r = await run("/google/maps", { place_id: a.gid, type: "place", hl: "en", gl: a.country.toLowerCase() }, receipts);
      const p = r?.place_results ?? r?.local_results?.[0];
      const label = String(p?.open_state ?? p?.hours ?? "");
      if (label) return { live: true, open: !/^\s*(closed|temporarily|permanently)/i.test(label), label: label.replace(/\s*⋅\s*/g, " · ") };
    }
    const open = hour(a.lon) > 9 && hour(a.lon) < 22;
    return { live: false, open, label: open ? "Probably open" : "Probably closed" };
  }
  if (name === "weather") {
    if (live) {
      const r = await run("/open-meteo/forecast", { latitude: a.lat.toFixed(2), longitude: a.lon.toFixed(2), days: 1 }, receipts);
      const d = (Array.isArray(r) ? r : (r?.rows ?? r?.data ?? r?.items ?? r?.results))?.[0];
      if (d) {
        const label = String(d.weather ?? "");
        const kind = /rain|drizzle|shower|thunder|snow/i.test(label) ? "rain" : /fog|mist|haze/i.test(label) ? "fog" : "clear";
        return { live: true, kind, label: d.temp_max != null ? `${label}, ${Math.round(d.temp_max)}°C` : label };
      }
    }
    return { live: false, kind: "clear", label: "Clear (assumed)" };
  }
  throw new Error(`Unknown tool ${name}`);
}
