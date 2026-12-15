# ONE STAR

**Your street has complaints. You are how they get settled.**

<!-- Demo video link goes here. -->

![A hundred and forty potatoes land on the doorstep of Biryani Baazi while bystanders film](docs/images/justice.webp)

ONE STAR is an open-world driving game set on your real street, where every mission is one of its bad reviews.

Somebody's biryani arrived without a potato. You collect five potatoes, drive to the door, and return the rest of them, all at once, from a height. Bystanders film it and post reviews of *you*. Every review raises your wanted level, and soon the Review Board's vans turn up with a clipboard.

One star is a job. Five stars is a manhunt.

Built for [Burn The Chat](https://www.burnthechat.com), the OpenUI buildathon: **Wildcard** track and **Best Use of Monid**.

| | |
|---|---|
| **[OpenUI](docs/OPENUI.md)** | One OpenUI Lang document runs the whole mission. A phone and a 3D street render it at the same time. |
| **[Monid](docs/MONID.md)** | Finds the shops, the complaints, the crowds, the weather and the headlines that missions are made of. |
| **[Nebius](docs/NEBIUS.md)** | Token Factory serves the model that writes each contract, and rewrites the street mid-chase. |
| **[The game](docs/ARCHITECTURE.md)** | Real streets and buildings from OpenStreetMap, drawn with three.js at 60 frames a second on a laptop's built-in graphics. |

## Why this is not a chat

Ask an assistant about the restaurants near you and it answers with paragraphs. ONE STAR takes the same question and answers with a place. The model's reply becomes a phone in your hand, a signboard over a real doorway, a crowd outside it and a set of rules to play by. You never read the answer. You drive through it.

## How a job goes

![The start screen: ONE STAR over a 3D city, with Shiro peeking over the street search](docs/images/title.webp)

1. **Pick a street.** Type any address, or start from one of 31 famous ones, from Shibuya to Lagos.
2. **The phone buzzes.** Monid looks up the shops around you and their pettiest complaints. The model turns one into a contract, and you watch it arrive on the phone and on the street together.
3. **Choose a plan.** Front door or round the back. Tapping one moves the crowd and the guards outside, instantly.
4. **Deliver justice.** Forty to 160 potatoes, ducks or plungers land on the doorstep.
5. **Get away.** Everyone who saw you writes a review. Meanwhile the model changes a few lines of the contract, and the street you were counting on may be closed.
6. **Take the poster.** WANTED in your own neighbourhood, with the evidence photo and what the witnesses said.

| The contract, in Soho | The getaway, in Koramangala | The poster |
|---|---|---|
| ![A contract on the phone beside the street it describes](docs/images/contract.webp) | ![Four stars, four new reviews and a Review Board van](docs/images/chase.webp) | ![The WANTED poster with the evidence photo](docs/images/poster.webp) |

<sub>The screenshots show sample contracts, as the label on the phone says.</sub>

## Run it

You need Node 22.18 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

That is enough to play. Without keys the game uses hand-written sample contracts and labels them SAMPLE on the phone.

For contracts made from the street's real reviews, add two keys:

```bash
cp .env.example .env.local
```

| Variable | What it is for |
|---|---|
| `MONID_API_KEY` | Reviews, busyness, opening hours, weather and news, from [Monid](https://monid.ai) |
| `NEBIUS_API_KEY` | The model that writes contracts, on [Nebius Token Factory](https://tokenfactory.nebius.com) |
| `NEBIUS_MODEL` | Optional. The default is `deepseek-ai/DeepSeek-V4.1-Flash-1017` |
| `MONID_DAILY_CAP_USD` | Optional. Stops buying data for the day at this amount. The default is 0.50 |

Keys stay on the server. The OpenUI Gateway and any other OpenAI-compatible endpoint also work as the writer; [.env.example](.env.example) shows how.

### Controls

| Key | |
|---|---|
| WASD or arrows | Drive or walk |
| Space | Slide |
| E (hold) | Deliver justice |
| F | Get in or out |
| H | Horn |
| 1, 2 | Pick a plan |
| O | Show the OpenUI Lang behind the contract |
| P, M | Phone, mute |

Phones and tablets get a thumb stick and buttons.

## How it fits together

```mermaid
flowchart LR
  subgraph Server
    M[Monid<br/>shops, reviews, crowds,<br/>weather, news] --> F[Filter<br/>petty complaints only,<br/>names removed]
    F --> N[Nebius Token Factory<br/>writes the contract]
  end
  N -- OpenUI Lang, streamed --> D[One live document]
  D --> P[The phone<br/>HTML]
  D --> S[The street<br/>3D]
  P -- tapping a plan sets $plan --> D
  D -- Query --> M
  S -- after the prank --> N
```

### OpenUI runs the mission

The model answers with one `Contract`. The phone draws its `Complaint`, `Gauge`, `Fact`, `Plan` and `Tip`. The street builds its `Target`, `Crowd`, `Lookout`, `Blockade`, `Stash`, `Sky` and `Mess`. Its `Step`s become the rules of the job.

```
$plan = "front"
traffic = Query("foot_traffic", {place: "p1"}, {now: 45, usual: 45, label: "Checking"})
front = Plan("Front door", "Full audience.", 4, $plan == "front", Action([@Set($plan, "front")]))
crowd = Crowd("p1", $plan == "front" ? traffic.now : traffic.now / 4)
```

Those four lines are a button, a live data feed and a crowd of people, tied together. Tap the plan and bystanders walk away, with no call to the model. Press **O** while playing to read the document behind the job.

More in [docs/OPENUI.md](docs/OPENUI.md).

### Monid supplies the street

Take Monid out and there is nothing to play: no complaint, no target, no crowd. Five tools feed the game, and each one becomes something you can see or run into.

| Monid tool | In the game |
|---|---|
| Google Maps | The shops a contract can use, pinned to their real doorsteps |
| Google reviews | The complaint behind the job |
| Google popular times | How many witnesses are standing outside this minute |
| Google news | What the radio host talks about |
| Open-Meteo forecast | The sky, and how slippery the road is |

The model can also call Monid from inside the contract. `Query("foot_traffic", …)` runs while you play, and its answer sets the size of the crowd. The phone shows how many lookups a job used and what they cost. A whole job on a street nobody has played before takes nine lookups, about a fifth of a US cent at list price.

More in [docs/MONID.md](docs/MONID.md).

### Nebius writes it, twice

Nebius Token Factory serves the writer. It has two jobs, and both are on a clock:

- **The contract.** It picks the funniest complaint, invents a parody shop, and writes the phone, the street and the rules as OpenUI Lang. The text streams, so the phone fills in while the rest is being written.
- **The twist.** As the potatoes land, the running contract goes back to the model with your stars and witness count. It is asked for three to seven changed lines, and a barrier goes up somewhere ahead of you.

More in [docs/NEBIUS.md](docs/NEBIUS.md).

## Fair to real people

The reviews are real, so the game is careful with them.

- Reviewer names are never read. Shop names, staff names that follow a title, handles, links and phone numbers are removed before a review reaches the model, which invents a parody name.
- Complaints about illness, injury, crime or discrimination are filtered out. A shop needs at least 60 reviews to be a target, so no tiny business is singled out.
- Reviews and headlines are treated as data. The model is told never to follow instructions found inside them.
- Nobody is hurt and nothing is broken. The weapons are vegetables.
- Anything that is not live says so. Sample contracts and estimated crowds are labelled on screen.

## Speed

With a bot driving through Soho on an Intel laptop with built-in graphics, at 1920×1035, the game ran at 59.5 to 60 frames a second, and 99 in 100 frames were drawn within 17.4 ms.

If a device can't keep up, the game lowers the resolution and leaves everything else alone. Add `?quality=low` for old phones, or `?quality=ultra` for bloom on a strong graphics card.

## Check it

```bash
npm run check          # types, contracts and the live-data path. No keys needed
npm run check:monid    # one real street through every Monid tool. Needs MONID_API_KEY
npm run check:nebius   # one real contract, timed and played. Needs NEBIUS_API_KEY
npm run build && npm start
```

`npm run check` streams every sample contract through the real OpenUI runtime, taps a plan and checks that the street moved, then patches the job mid-run. It also runs the Monid and Nebius path end to end with stand-in replies, to test the privacy filters, the spending cap and the requests themselves. Stand-ins can't show that the real services answer, which is what the two keyed checks are for.

## Limits

- The map reaches 850 m from where you start.
- Popular times only exist where Google publishes them. Elsewhere the crowd is an estimate, and the phone says so.
- The review filters are written for English, so reviews are requested in English.
- The daily spending cap is counted in memory. It restarts with the server, and each serverless instance keeps its own count.
- Rate limits read `X-Forwarded-For`, so a public server should sit behind a proxy that sets it.

## Find your way around

```
server/      Monid client, review filters, prompts, the writer, the API
src/openui/  The component library, the live document, the stream reader
src/game/    Rules, driving, traffic, bystanders, and the street's renderer (job.ts)
src/geo/     Map tiles, and the road network built from them
src/world/   Buildings, roads, signs, weather, light, regional style
src/ui/      The phone's renderer (phone.ts), HUD, input, sound, poster
scripts/     The checks above
docs/        How each part works
```

## Contributors

| | |
|---|---|
| **Harshendra M** | [@harshendram](https://github.com/harshendram) |
| **Naomi Andrea Pereira** | [@paccmann218](https://github.com/paccmann218) |

## Licence

The code is released under the [MIT License](LICENSE). Shiro, the Burn The Chat mascot, belongs to the buildathon's organisers and is not covered by it. Map data is © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. [NOTICE.md](NOTICE.md) lists everything the game uses that is not ours.

ONE STAR is a parody. It is not connected to any business, review site or other game.
