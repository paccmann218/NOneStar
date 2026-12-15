# How ONE STAR works

Vite and TypeScript in the browser, one request handler on the server, and no UI framework or game engine. three.js does the drawing.

**Diagrams:** [The parts](#the-parts) · [A job from start to finish](#a-job-from-start-to-finish) · [The rules](#the-rules) · [Wanted stars](#wanted-stars) · [From a map to a city](#from-a-map-to-a-city) · [Choosing a mode](#choosing-a-mode) · [Putting it online](#putting-it-online)

## The parts

Each box is a file or a folder you can open.

```mermaid
flowchart TB
  subgraph browser["Browser"]
    main["main.ts<br/>start screen and frame loop"]
    subgraph openui["src/openui"]
      lib["library.ts<br/>16 components"]
      live["live.ts<br/>the running document"]
      wire["wire.ts<br/>reads the stream"]
    end
    subgraph game["src/game"]
      gamets["game.ts<br/>rules and scoring"]
      job["job.ts<br/>street renderer"]
      actors["ride.ts, traffic.ts, people.ts<br/>everything that moves"]
    end
    subgraph ui["src/ui"]
      phone["phone.ts<br/>phone renderer"]
      hud["hud.ts, poster.ts, sound.ts"]
    end
    subgraph world["src/geo and src/world"]
      geo["tiles.ts, graph.ts<br/>map and road network"]
      city["city.ts, stage.ts<br/>buildings, light, weather"]
    end
  end
  subgraph server["Server"]
    app["app.ts<br/>routes and writer"]
    street["street.ts<br/>shops, reviews, privacy filter"]
    monid["monid.ts<br/>cache, cap, receipts"]
    prompt["prompt.ts<br/>voice and rules"]
    mock["mock/<br/>stand-ins"]
  end
  main --> gamets
  main --> geo --> city
  gamets --> live
  gamets --> actors
  live --> phone
  live --> job
  lib --> live
  lib --> prompt
  wire --> live
  app -- "NDJSON" --> wire
  prompt --> app
  street --> app
  monid --> street
  mock -.-> monid
  mock -.-> app
  gamets --> hud
```

`library.ts` is used on both sides. It tells the browser what it can draw, and through `prompt.ts` it tells the model what it may write. The two can't drift apart.

## A job from start to finish

```mermaid
sequenceDiagram
  autonumber
  participant P as Player
  participant B as Browser
  participant S as Server
  participant M as Monid
  participant N as Nebius
  P->>B: picks a street
  B->>S: POST /api/contract
  par
    S->>M: shops, two searches
  and
    S->>M: local news
  end
  S->>M: worst reviews of three shops
  M-->>S: raw answers
  S->>S: drop serious complaints, remove names
  S->>N: places, reviews, headlines
  loop while the model writes
    N-->>S: OpenUI Lang
    S-->>B: one JSON line per piece
    B->>B: phone and street draw what they can
  end
  B->>S: POST /api/tool, once per Query
  S->>M: busyness, hours, weather
  M-->>S: values
  S-->>B: gauge fills, crowd gathers
  P->>B: taps a plan
  B->>B: $plan changes, crowd moves
  P->>B: delivers 120 cakes
  B->>S: POST /api/twist, with the running contract
  S->>N: what should change?
  N-->>S: a few changed lines
  S-->>B: merged into the document
  B->>P: the street ahead is closed
```

In mock mode the stand-ins take the places of Monid and Nebius, and every other step is the same.

Real places arrive as coordinates. `pinPlace` in [src/game/job.ts](../src/game/job.ts) moves each one to the edge of the footpath, facing the street, so a signboard hangs over a doorway and not in the middle of a block.

## The rules

A contract's `Step`s are played in order. This is the usual shape of a job.

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Reading: contract starts to stream
  Reading --> Collect: steps are locked
  Collect --> Travel: everything picked up
  Travel --> Prank: at the door, or enough honks
  Prank --> Escape: action held for 1.4 s
  Escape --> Escape: the twist rewrites the street
  Escape --> Justice: no stars left
  Escape --> Caught: a van holds you for 2.4 s
  Justice --> Poster
  Caught --> Poster: half the fame
  Poster --> Waiting: next contract
```

The model decides what the steps are. The game decides whether they can be finished. [OPENUI.md](OPENUI.md#where-the-game-says-no) lists what it corrects.

## Wanted stars

```mermaid
flowchart LR
  A["Mischief<br/>a honk or a prank"] --> B{"Can they see you?<br/>26 m, or 36 m for guards,<br/>with no wall between"}
  B -- no --> C["Nothing happens"]
  B -- yes --> D["They film it and post a review"]
  D --> E["Stars go up<br/>guards count for more"]
  E --> F["Vans drive to where<br/>you were last seen"]
  F --> G{"Out of sight<br/>and 30 m clear?"}
  G -- no --> F
  G -- "for 2.5 s" --> H["Stars fade"]
```

Live foot traffic decides how many bystanders there are, so a busy hour makes a harder job.

## From a map to a city

```mermaid
flowchart LR
  A["Address<br/>Photon, or a famous street"] --> B["Vector tiles<br/>OpenFreeMap, 850 m around"]
  B --> C["Roads"]
  B --> D["Buildings"]
  B --> E["Parks, water, shops"]
  C --> F["Cut where streets cross,<br/>then join into a network"]
  F --> G["Driving, traffic,<br/>vans, route line"]
  D --> H["Heights<br/>mapped, or estimated"]
  H --> I["Raised in squares<br/>320 m wide"]
  E --> I
  R["Region<br/>side of the road, taxi, colours,<br/>shop-sign puns"] --> G
  R --> I
```

- **Roads.** Map tiles hold drawn lines, not a network, and streets cross without sharing a point. [src/geo/graph.ts](../src/geo/graph.ts) cuts them where they meet and links the pieces, so cars, vans and the route line can follow them.
- **Buildings.** Where the map has no height, it is estimated from the size of the building and the street it faces. Where hardly any buildings are mapped, the streets are lined with plausible ones.
- **Region.** Bengaluru gives you an auto-rickshaw. London gives you a black cab on the left.

Windows, balconies, shutters and road markings are drawn by shaders. Vehicles, people and props are built in code from simple shapes, and all sound is synthesised. The only pictures in the game are the two of Shiro.

## Choosing a mode

The server decides this for every contract, and the phone shows the result.

```mermaid
flowchart TD
  A["A contract is asked for"] --> B{"MOCK=1, or no keys<br/>and MOCK is not 0?"}
  B -- yes --> M["Mock Monid and mock Nebius"]
  B -- no --> C{"Monid key and<br/>a model key?"}
  C -- no --> S["SAMPLE<br/>and the reason why"]
  C -- yes --> D{"Under the rate limit<br/>and the daily cap?"}
  D -- no --> S
  D -- yes --> E{"Three shops and<br/>a petty review nearby?"}
  E -- no --> S
  E -- yes --> F{"Did the model<br/>write something?"}
  F -- no --> S
  F -- yes --> L["LIVE"]
  M --> K["MOCK"]
```

A mock answer is never written to disk and has its own cache key, so it can't be served as real data after keys are added.

## The server

[server/app.ts](../server/app.ts) is one function that takes a `Request` and returns a `Response`.

| Route | What it does |
|---|---|
| `GET /api/status` | Whether the server is mocking, whether Monid is set up, and which writer is in use |
| `GET /api/geocode` | Turns an address into places, or a position into an address |
| `POST /api/contract` | Streams a contract |
| `POST /api/twist` | Streams a patch for the running contract |
| `POST /api/tool` | Answers one live query |

Contracts and patches arrive as newline-separated JSON:

```
{"t":"meta","source":"mock","spots":[…],"receipts":[…],"writer":"mock Nebius"}
{"t":"text","d":"root = Contract(\"Happy Bir"}
{"t":"done"}
```

`source` is `live`, `mock` or `sample`. When it is `sample`, `reason` says why, and the phone shows it to the player.

## Keeping 60 frames a second

The target is a laptop without a graphics card.

- **Instancing by map square.** Trees, lamps and other repeated things are grouped into squares 320 m wide, so whatever is behind the camera costs nothing.
- **A budget it can measure.** `Pace` in [src/world/stage.ts](../src/world/stage.ts) times the graphics card itself where the browser allows it. If frames run over for two seconds it lowers the resolution one step, and climbs back when there is room.
- **No first-time stutter.** One of everything a job can put on the street is drawn out of sight while the city loads, so shaders are compiled before the first cake falls.
- **Nothing pops in.** Cars and people only appear and disappear outside the camera's view.

With a bot driving for 25 seconds at a time through Soho on an Intel Core 7 240H with built-in graphics, at 1920×1035, the game ran at 59.5 to 60 frames a second. The slowest 1% of frames took 17.1 ms or longer, and the worst single frame took 35 ms.

## Putting it online

The same handler runs in three places.

```mermaid
flowchart LR
  H["server/app.ts<br/>one handler"]
  V["npm run dev<br/>Vite plugin"] --> H
  N["npm start<br/>Node server, serves dist/ too"] --> H
  F["api/<br/>Vercel function"] --> H
  K[".env.local or host settings<br/>keys"] -. server only .-> H
```

```bash
npm run build
npm start          # port 3000, or PORT
```

Any host that runs Node 22.18 or newer will do. Before making a server with keys public, read the notes on spending and rate limits in the README's [Limits](../README.md#limits).
