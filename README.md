# ONE STAR

**Your street has complaints. You are how they get settled.**

<!-- Demo video link goes here. -->

![A hundred and twenty cakes land outside Dough Not Disturb in Shibuya while bystanders film](docs/images/justice.webp)

ONE STAR is an open-world driving game set on your real street, where every mission is a bad review.

Somebody asked a bakery for *Happy Birthday*, in blue. The cake said HAPPY BIRTHDAY IN BLUE. In red. You collect four cakes, drive to the door, and return a hundred and twenty of them, all at once, from a height. Bystanders film it and post reviews of *you*. Every review raises your wanted level, and soon the Review Board's vans turn up.

One star is a job. Five stars is a manhunt.

Built for [Burn The Chat](https://www.burnthechat.com), the OpenUI buildathon: **Wildcard** track and **Best Use of Monid**.

**Contents:** [Why](#why-this-is-not-a-chat) · [How a job goes](#how-a-job-goes) · [Run it](#run-it) · [Architecture](#architecture) · [OpenUI](#openui-runs-the-mission) · [Monid](#monid-supplies-the-street) · [Nebius](#nebius-writes-it-twice) · [Mock mode](#mock-live-and-sample) · [Safety](#fair-to-real-people) · [Speed](#speed) · [Tests](#check-it) · [Limits](#limits) · [Contributing](#contributing)

| Partner | What it does here | Read more |
|---|---|---|
| **OpenUI** | One OpenUI Lang document runs the whole mission. A phone and a 3D street render it at the same time. | [docs/OPENUI.md](docs/OPENUI.md) |
| **Monid** | One key for the shops, complaints, crowds, opening hours, weather and headlines that missions are made of. | [docs/MONID.md](docs/MONID.md) |
| **Nebius** | Token Factory serves the model that writes each contract and rewrites the street mid-chase. | [docs/NEBIUS.md](docs/NEBIUS.md) |

## Why this is not a chat

Ask an assistant about the restaurants near you and it answers with paragraphs. ONE STAR takes the same question and answers with a place.

The model's reply becomes a phone in your hand, a signboard over a real doorway, a crowd outside it and a set of rules to play by. You never read the answer. You drive through it.

That makes it a test of what generative interfaces can be. If a model can describe a card, it can describe a barricade. The language is the same. Only the renderer is different.

## How a job goes

![The start screen: ONE STAR over a 3D city, with Shiro peeking over the street search](docs/images/title.webp)

1. **Pick a street.** Type any address, or start from one of 31 famous ones, from Shibuya to Lagos.
2. **The phone buzzes.** Monid looks up the shops around you and their pettiest complaints. The model turns one into a contract, and you watch it arrive on the phone and on the street together.
3. **Choose a plan.** The front window or the delivery bay. Tapping one moves the crowd and the guards outside, instantly.
4. **Deliver justice.** Cakes, onions, traffic cones or single socks land on the doorstep, up to 160 at a time.
5. **Get away.** Everyone who saw you writes a review. Meanwhile the model changes a few lines of the contract, and the street you were counting on may be closed.
6. **Take the poster.** WANTED in your own neighbourhood, with the evidence photo and what the witnesses said.

| The contract, in London | The delivery, in Bengaluru |
|---|---|
| ![A contract about supermarket trolleys beside a Soho street](docs/images/contract.webp) | ![Sixty chairs fall outside a furniture shop](docs/images/chairs.webp) |
| **The getaway, in Tokyo** | **The poster** |
| ![Five stars and a line of Review Board vans at night](docs/images/chase.webp) | ![The WANTED poster with the evidence photo](docs/images/poster.webp) |

<sub>These were taken in mock mode, as the label on the phone says. The streets are real. The shops and complaints are invented.</sub>

## Run it

You need Node 22.18 or newer. You don't need any keys.

```bash
git clone https://github.com/paccmann218/NOneStar.git
cd NOneStar
npm install
npm run dev        # http://localhost:5173
```

Without keys the game runs in [mock mode](#mock-live-and-sample): the whole pipeline, on invented data.

For missions made from a street's real reviews, add two keys:

```bash
cp .env.example .env.local
```

| Variable | What it is for | Default |
|---|---|---|
| `MONID_API_KEY` | Reviews, busyness, opening hours, weather and news, from [Monid](https://monid.ai) | |
| `NEBIUS_API_KEY` | The model that writes contracts, on [Nebius Token Factory](https://tokenfactory.nebius.com) | |
| `NEBIUS_MODEL` | Which model to use | `deepseek-ai/DeepSeek-V4.1-Flash-1017` |
| `MONID_DAILY_CAP_USD` | Stops buying data for the day at this amount | `0.50` |
| `MOCK` | `1` forces mock mode on, `0` turns it off | On when no key is set |

Keys stay on the server, and the browser never sees them. The OpenUI Gateway and any other OpenAI-compatible endpoint also work as the writer; [.env.example](.env.example) shows how.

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

## Architecture

```mermaid
flowchart TB
  MON(["<b>Monid</b><br/>shops, reviews, crowds, hours, weather, news"])
  NEB(["<b>Nebius Token Factory</b><br/>the model"])
  OSM(["<b>OpenStreetMap</b><br/>streets and buildings"])
  subgraph Server
    CLIENT["Monid client<br/>cache, daily cap, receipts"] --> FILTER["Privacy filter<br/>petty complaints only, names removed"]
    FILTER --> WRITER["Writer<br/>streams OpenUI Lang"]
  end
  subgraph Browser
    DOC["<b>One live OpenUI document</b>"]
    DOC <-- "tap a plan" --> PHONE["Phone<br/>HTML renderer"]
    DOC --> STREET["Street<br/>3D renderer"]
    DOC --> RULES["Rules<br/>steps, stars, chase"]
  end
  MON --> CLIENT
  NEB <--> WRITER
  WRITER -- "contract, then a patch" --> DOC
  DOC -. "Query()" .-> CLIENT
  RULES -. "after the prank" .-> WRITER
  OSM --> STREET
```

There are three loops, and each one is faster than the last:

| Loop | What happens | Uses the model? |
|---|---|---|
| **Write** | Complaints become a contract, and later a patch | Yes |
| **Ask** | The contract looks up busyness, hours and weather through Monid | No |
| **Tap** | A choice on the phone rearranges the street | No |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the full set of diagrams: a job from start to finish, the rules as a state machine, how a map becomes a city, and how to deploy it.

## OpenUI runs the mission

Most generative interfaces end at the edge of a chat bubble. Here OpenUI Lang drives a game world.

The model answers with one `Contract`. Two renderers that have nothing in common read it at the same moment. The phone draws its `Complaint`, `Gauge`, `Fact`, `Plan` and `Tip` as HTML. The street builds its `Target`, `Crowd`, `Lookout`, `Blockade`, `Stash`, `Sky` and `Mess` as people, barriers and weather. Its `Step`s become the rules.

```
$plan = "loud"
traffic = Query("foot_traffic", {place: "p1"}, {now: 45, usual: 45, label: "Checking"})
loud = Plan("Shop window", "The morning queue gets cake. Quickly.", 4, $plan == "loud", Action([@Set($plan, "loud")]))
crowd = Crowd("p1", $plan == "loud" ? traffic.now : traffic.now / 4)
```

Those four lines are a choice, a live data feed, a button and a crowd of people, tied together. Tap the other plan and bystanders walk away, with no call to the model.

| OpenUI feature | What it does in the game |
|---|---|
| Streaming | The phone fills in and the signboard goes up while the model is still writing |
| Component library | 16 components, whose schemas also write the system prompt |
| `$variables` and actions | One tap on the phone changes the 3D world |
| `Query()` | Foot traffic sets the size of the crowd, and so the difficulty |
| `mergeStatements` | A few changed lines rewrite the street during the chase |

Press **O** while playing to read the document behind the job. OpenUI is never mocked: the same runtime runs in every mode. More in [docs/OPENUI.md](docs/OPENUI.md).

## Monid supplies the street

Take Monid out of the design and there is nothing to play: no complaint, no target, no crowd. Data from five tools becomes things you can see, hear or crash into.

| Monid tool | In the game |
|---|---|
| Google Maps | The shops a contract can use, pinned to their real doorsteps, and whether they are open |
| Google reviews | The complaint behind the job |
| Google popular times | How many witnesses are standing outside this minute |
| Google news | What the radio host talks about |
| Open-Meteo forecast | The sky, and how slippery the road is |

Why it suits this game:

- **One key, one endpoint.** Places, reviews, live busyness, news and weather come from two providers. The whole client is under 80 lines, because Monid makes them look alike.
- **Pay per call.** A street is only looked up when somebody plays it. A job on a street nobody has played before takes nine lookups, about a fifth of a US cent at list price.
- **Prices are known in advance.** That makes the receipt on the phone, the daily cap and a price limit on each request possible.
- **The model can ask too.** `Query("foot_traffic", …)` is written by the model and answered through Monid while you play.

More in [docs/MONID.md](docs/MONID.md), with costs, caching and the privacy filter.

## Nebius writes it, twice

A game can't wait for an author, and this one needs its author in the middle of a car chase. Nebius Token Factory is the default writer because it serves open models behind an OpenAI-compatible endpoint, so the code stays ordinary and the model stays a choice.

- **The contract.** It picks the funniest complaint, invents a parody shop, and writes the phone, the street and the rules as OpenUI Lang. The text streams, so there is something to read while the rest is being written.
- **The twist.** As the cakes land, the running contract goes back to the model with your stars, your vehicle and your witness count. It is asked for three to seven changed lines, and a barrier or a new guard appears somewhere ahead of you.

Both calls stream, and both ask the model to skip its reasoning, because the player is standing in the street. Changing the model is one line in `.env.local`. More in [docs/NEBIUS.md](docs/NEBIUS.md).

## Mock, live and sample

The phone always says which of these you are playing.

| Label | When | Reviews and crowds | Who writes | OpenUI |
|---|---|---|---|---|
| **MOCK** | No keys are set, or `MOCK=1` | Invented, in Monid's reply format | A stand-in for Nebius that fills in templates | Real |
| **LIVE** | A Monid key and a model key are set | Real, through Monid | The model, on Nebius by default | Real |
| **SAMPLE** | Live data is missing or a service fails, or `MOCK=0` without keys | None, or labelled estimates | Nobody: the contract was written by hand | Real |

Mock mode swaps out only the two network calls. Everything around them is the code that runs live: the Monid client, the receipts, the privacy filter, the request to the writer, the streaming, the OpenUI runtime and the patch during the chase. It brings twelve complaints, two kinds of plan for each, and three ways for the getaway to go wrong. The data is in [server/mock/](server/mock), and no real shop or review is in it.

**The screenshots, speed measurements and test results in this repository were made without keys, in mock or sample mode.** To see live results, add keys and run `npm run check:monid` and `npm run check:nebius`.

## Fair to real people

Live reviews are written by and about real people, so the game is careful with them.

- Reviewer names are never read. Shop names, staff names that follow a title, handles, links and phone numbers are removed before a review reaches the model, which invents a parody name.
- Complaints about illness, injury, crime or discrimination are filtered out. A shop needs at least 60 reviews to be a target, so no tiny business is singled out.
- Reviews and headlines are treated as data. The model is told never to follow instructions found inside them.
- Nobody is hurt and nothing is broken. The weapons are groceries.
- Anything that is not live says so on screen.

## Speed

With a bot driving through Soho on an Intel laptop with built-in graphics, at 1920×1035, the game ran at 59.5 to 60 frames a second, and 99 in 100 frames were drawn within 17.4 ms.

If a device can't keep up, the game lowers the resolution and leaves everything else alone. Add `?quality=low` for old phones, or `?quality=ultra` for bloom on a strong graphics card.

## Check it

```bash
npm run check          # everything below that needs no keys
npm run check:monid    # one real street through every Monid tool. Needs MONID_API_KEY
npm run check:nebius   # one real contract, timed and played. Needs NEBIUS_API_KEY
npm run build && npm start
```

| Part of `npm run check` | What it proves |
|---|---|
| Types | The browser, server and scripts agree with each other |
| `check:contract` | Sample contracts stream through the real OpenUI runtime, a tapped plan moves the street, and a patch lands mid-job |
| `check:street` | Names and phone numbers never reach the writer, serious complaints are dropped, the spending cap holds, and the Nebius request is correct |
| `check:mock` | All twelve mock contracts can be played with every mock patch, with the network switched off |

These use stand-in replies, so they can't show that the real services answer. The two keyed checks are for that.

## Limits

- The map reaches 850 m from where you start.
- Popular times only exist where Google publishes them. Elsewhere the crowd is an estimate, and the phone says so.
- The review filters are word lists written for English. They drop too much before they drop too little, and they can't catch everything.
- The daily spending cap is counted in memory. It restarts with the server, and each serverless instance keeps its own count.
- Rate limits read `X-Forwarded-For`, so a public server should sit behind a proxy that sets it.

## Find your way around

```
server/       The API, Monid client, review filter, prompts and writer
server/mock/  Invented data and the stand-ins for Monid and Nebius
src/openui/   The component library, the live document, the stream reader
src/game/     Rules, driving, traffic, bystanders, and the street's renderer (job.ts)
src/geo/      Map tiles, and the road network built from them
src/world/    Buildings, roads, signs, weather, light, regional style
src/ui/       The phone's renderer (phone.ts), HUD, input, sound, poster
scripts/      The checks above
docs/         How each part works
```

## Contributing

New complaints are the easiest way in: one entry in a list becomes a playable mission. [CONTRIBUTING.md](CONTRIBUTING.md) shows how, and how to add a component, a Monid tool or a region. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

### Contributors

| | |
|---|---|
| **Harshendra M** | [@harshendram](https://github.com/harshendram) |
| **Naomi Andrea Pereira** | [@paccmann218](https://github.com/paccmann218) |

### Thanks

To OpenUI and Thesys for the language and the buildathon, to Monid and Nebius for backing it, to OpenStreetMap's contributors for every street in the game, and to Shiro, for holding the match.

## Licence

The code is released under the [MIT License](LICENSE). Shiro, the Burn The Chat mascot, belongs to the buildathon's organisers and is not covered by it. Map data is © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. [NOTICE.md](NOTICE.md) lists everything the game uses that is not ours.

ONE STAR is a parody. It is not connected to any business, review site or other game.
