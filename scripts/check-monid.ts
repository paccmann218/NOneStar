/**
 * npm run check:monid
 * Makes one real call to each Monid tool for a real street, prints what came back, and what it cost.
 * Usage: npm run check:monid -- 12.9352 77.6245 IN
 */
import { hasMonid, run, type Receipt } from "../server/monid.ts";
import { ask, readStreet } from "../server/street.ts";

process.env.MOCK = "0"; // only the real service counts here
if (!hasMonid()) {
  console.log("No MONID_API_KEY found. Copy .env.example to .env.local, add the key, and run this again.");
  process.exit(1);
}
const [lat = "12.9352", lon = "77.6245", country = "IN"] = process.argv.slice(2);
const where = { lat: Number(lat), lon: Number(lon), area: "", city: "Bengaluru", country };
const receipts: Receipt[] = [];
const street = await readStreet(where, [], receipts);
console.log(`\nPlaces: ${street.spots.length}`);
for (const s of street.spots) console.log(`  ${s.id}  ${s.type}, ${s.rating} stars, "${s.open}"`);
console.log(`\nPetty reviews after filtering: ${street.reviews.length}`);
for (const r of street.reviews.slice(0, 6)) console.log(`  ${r.place} ${r.stars}★ ${r.text.slice(0, 150)}`);
console.log(`\nHeadlines: ${street.news.length}`);
street.news.forEach((n) => console.log(`  ${n}`));
console.log("\nLive busyness (the go or no-go check):");
let live = 0;
for (const s of street.spots) {
  const raw = await run("/google/maps-popular-times", { place_id: s.gid, hl: "en", gl: country.toLowerCase() }, receipts).catch((e) => e.message);
  const v: any = await ask("foot_traffic", { ...where, gid: s.gid }, true, receipts);
  if (v.live) live++;
  console.log(`  ${s.id}  ${v.live ? `${v.now}/100, ${v.label}` : "no data"}   raw: ${JSON.stringify(raw?.popular_times ?? raw)?.slice(0, 160)}`);
}
console.log(`  ${live} of ${street.spots.length} places have live data here`);
console.log("\nHours:  ", await ask("opening_hours", { ...where, gid: street.spots[0]?.gid }, true, receipts));
console.log("Weather:", await ask("weather", where, true, receipts));
const paid = receipts.filter((r) => !r.cached);
console.log(`\n${paid.length} paid calls, $${paid.reduce((s, r) => s + r.usd, 0).toFixed(5)} at list price`);
