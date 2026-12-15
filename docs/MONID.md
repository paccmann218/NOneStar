# How ONE STAR uses Monid

Monid gives one key and one endpoint for many data providers. ONE STAR uses five tools from two of them, all through `POST https://api.monid.ai/v1/run`. The client is [server/monid.ts](../server/monid.ts), and [server/street.ts](../server/street.ts) turns the answers into a street.

```mermaid
flowchart LR
  subgraph before["Before the contract"]
    A["/google/maps<br/>two kinds of shop"] --> B["/google/reviews<br/>three worst rated"]
    N["/google/news"]
  end
  subgraph clean["server/street.ts"]
    C["Drop serious complaints"] --> D["Remove names,<br/>numbers and links"]
  end
  subgraph during["During the contract"]
    P["/google/maps-popular-times"]
    H["/google/maps<br/>one shop"]
    W["/open-meteo/forecast"]
  end
  B --> C
  N --> C
  D --> MODEL["The writer"]
  MODEL -- "Query() in the document" --> during
  P --> CROWD["Crowd and difficulty"]
  H --> SHUT["Shutters"]
  W --> SKY["Sky and tyre grip"]
```

## Why Monid fits

Without it, this game would need separate accounts, keys, bills and clients for places, reviews, live busyness, news and weather. Here they are five entries in one table. Adding a sixth means adding a line with its provider, its price and how long its answer stays true.

Because each call has a known price, the game can show the player a receipt, stop at a daily limit, and refuse a call that costs more than expected. Because calls are paid one at a time, a street costs nothing until somebody plays it.

## The tools

| Tool | Provider | Used for | Kept for | List price |
|---|---|---|---|---|
| `/google/maps` | litescrape | Shops nearby, and whether the target is open | 24 hours | $0.00015 |
| `/google/reviews` | litescrape | The lowest-rated reviews of three shops | 7 days | $0.00015 |
| `/google/maps-popular-times` | litescrape | How busy a place is right now | 5 minutes | $0.00015 |
| `/google/news` | litescrape | Headlines for the radio host | 3 hours | $0.00015 |
| `/open-meteo/forecast` | crawl4ai | Today's weather | 3 hours | $0.00095 |

Prices are the list prices recorded in `server/monid.ts`. The phone adds them up.

## Two moments, two kinds of call

### Before the contract: finding a grievance

1. Two kinds of shop are picked at random from ten, such as restaurants and gyms, and searched for within 700 m. The city's news is fetched at the same time.
2. Shops with at least 60 reviews are ranked worst first. The bottom three become possible targets.
3. Each one's lowest reviews are fetched, up to 20 at a time.
4. The reviews are filtered and cleaned, as described below.
5. What is left goes to the model with the shops' types, ratings and opening hours.

If fewer than three shops or no usable reviews are found, the game says why on the phone and plays a sample contract.

Two searches, three sets of reviews and the news: six lookups before the model has written a word.

### During the contract: live queries

The model can ask for data inside the document it writes:

```
traffic = Query("foot_traffic", {place: "p1"}, {now: 45, usual: 45, label: "Checking"})
busy = Gauge("People outside right now", traffic.now, traffic.label)
crowd = Crowd("p1", $plan == "front" ? traffic.now : traffic.now / 4)
```

One Monid answer fills the gauge on the phone and decides how many people stand outside the door. More people means more witnesses, and more witnesses means a higher wanted level, so real foot traffic sets the difficulty.

| Query | Monid tool | What it changes |
|---|---|---|
| `foot_traffic` | `/google/maps-popular-times` | Bystanders, and so the risk |
| `opening_hours` | `/google/maps` | Whether the shutters are up |
| `weather` | `/open-meteo/forecast` | Rain, fog or clear sky, and tyre grip |

## What a job costs

| Step | Lookups | Cost |
|---|---|---|
| Shops | 2 | $0.00030 |
| News | 1 | $0.00015 |
| Reviews | 3 | $0.00045 |
| Live queries | 3 | $0.00125 |
| **A job on a new street** | **9** | **$0.00215** |

That assumes all nine are fresh and billed. At that price, the default cap of $0.50 a day pays for about 230 jobs on new streets, and $10 of credit for about 4,600. Playing the same street again costs less, because shops, reviews and news are already cached.

## Keeping the bill small

- **Cache.** Answers are kept in memory and on disk, each for as long as it stays true. Busyness goes stale in minutes. Reviews don't.
- **Daily cap.** When `MONID_DAILY_CAP_USD` is reached, the game stops buying data and switches to samples and estimates.
- **Price guard.** Every request carries a `maxCost` of four times the list price, so a sudden price rise is not paid by accident.
- **Fair shares.** Each address gets 25 contracts and 200 live queries every ten minutes.
- **Receipts.** Every lookup is recorded with its tool and price, and shown on the phone. Hover over the footer for the full list.

A place Google knows nothing about is an answer too. It is cached, shown as an estimate and counted as free.

## What is removed

Reviews are about real people, so they are cleaned before the model sees them. All of it happens in `server/street.ts`.

- **Never read:** the reviewer's name and picture.
- **Removed:** the shop's name, staff names that follow a title such as Mr or Dr, handles, links, email addresses and phone numbers.
- **Dropped entirely:** reviews that mention illness, injury, crime, harassment, religion, ethnicity or children. Headlines go through the same filter, then a second one for accidents, violence and politics.
- **Kept:** one and two star reviews, longer than 45 characters, at most six per shop.

The browser receives each place's Google id, which it needs for live queries, but never the shop's name or the text of the reviews. The model is told to retell the complaint in its own words under an invented name.

The filters are word lists. They err on the side of dropping too much, and they can't catch everything.

## Without a key

When no keys are set, `mockMonid` in [server/mock/providers.ts](../server/mock/providers.ts) answers instead of `api.monid.ai`. It receives the same request and replies in the format Monid documents, so the client, the filters and the receipts can't tell the difference.

It invents five shops around the player for each search. Three are badly rated. One has no busyness data, so that the estimate is used. One has the worst rating of all but only seven reviews, so that the rule protecting small shops is used. The invented reviews include fake staff names, a fake phone number and a serious complaint, and the filters have to remove them all.

The phone marks this as MOCK. The prices in its receipt are list prices, and nothing is spent. Mock answers are never written to the cache on disk.

## Try it

```bash
npm run check:monid                            # Koramangala, Bengaluru
npm run check:monid -- 51.5136 -0.1365 GB      # or anywhere else
```

It sends one street through all five tools and prints the shops, the filtered reviews, the headlines, the raw busyness data and the cost. It needs `MONID_API_KEY`.

`npm run check` tests the same code without a key. It plays mock mode from end to end, and it also uses stand-in replies shaped like the providers' documented examples, and checks that names and phone numbers never reach the model, that serious complaints are dropped, that asking twice is free and that the cap holds.
