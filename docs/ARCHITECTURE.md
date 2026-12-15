# How ONE STAR works

Vite and TypeScript in the browser, one request handler on the server, and no UI framework or game engine. three.js does the drawing.

## From an address to a street

1. **Find it.** The server asks [Photon](https://photon.komoot.io) for the address. The 31 famous streets in [src/spots.ts](../src/spots.ts) skip this step.
2. **Load the map.** [src/geo/tiles.ts](../src/geo/tiles.ts) reads OpenStreetMap vector tiles from OpenFreeMap and keeps every road, building, park, stretch of water and shop within 850 m.
3. **Join the roads.** Map tiles hold drawn lines, not a network, and streets cross without sharing a point. [src/geo/graph.ts](../src/geo/graph.ts) cuts them where they meet and links the pieces, so cars, vans and the route line can all follow them.
4. **Build the city.** [src/world/city.ts](../src/world/city.ts) raises the buildings. Where the map has no height, it is guessed from the size of the building and the street it faces. Where hardly any buildings are mapped, the streets are lined with plausible ones.
5. **Make it local.** [src/world/region.ts](../src/world/region.ts) sets the side of the road, the vehicle, the colour of the taxis, the paint on the walls and the puns on the shop signs. Bengaluru gives you an auto-rickshaw. London gives you a black cab on the left.

Windows, balconies, shutters and road markings are drawn by shaders. Vehicles, people and props are built in code from simple shapes, and all sound is synthesised. The only pictures in the game are the two of Shiro.

## From a complaint to a chase

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant M as Monid
  participant N as Nebius
  B->>S: POST /api/contract, with a place
  S->>M: shops, then their worst reviews, and news
  M-->>S: raw answers
  S->>S: drop serious complaints, remove names
  S->>N: places, reviews and headlines
  N-->>S: OpenUI Lang, streamed
  S-->>B: one JSON message per line
  B->>B: phone and street draw as it arrives
  B->>S: POST /api/tool, for each Query
  S->>M: busyness, hours, weather
  M-->>B: live values
  Note over B: the player drops 140 potatoes
  B->>S: POST /api/twist, with the running contract
  S->>N: what should change?
  N-->>B: a few changed lines
```

Real places arrive as coordinates. `pinPlace` in [src/game/job.ts](../src/game/job.ts) moves each one to the edge of the footpath, facing the street, so a signboard hangs over a doorway and not in the middle of a block.

### Wanted stars

Bystanders only count if they can see you, and walls block their view. Each one who does posts a review a moment later and raises your stars. Guards see further and count for more. The vans head for wherever somebody last saw you, so getting away means breaking the line of sight and staying out of it.

## The server

[server/app.ts](../server/app.ts) is one function that takes a `Request` and returns a `Response`. The same function runs under Vite during development, behind `npm start` in production, and as the Vercel function in [api/](../api).

| Route | What it does |
|---|---|
| `GET /api/status` | Whether Monid is set up, and which writer is in use |
| `GET /api/geocode` | Turns an address into places, or a position into an address |
| `POST /api/contract` | Streams a contract |
| `POST /api/twist` | Streams a patch for the running contract |
| `POST /api/tool` | Answers one live query |

Contracts and patches arrive as newline-separated JSON:

```
{"t":"meta","source":"live","spots":[…],"receipts":[…],"writer":"Nebius"}
{"t":"text","d":"root = Contract(\"The Missing"}
{"t":"done"}
```

`source` is either `live` or `sample`. When it is `sample`, `reason` says why, and the phone shows it to the player.

## Keeping 60 frames a second

The target is a laptop without a graphics card.

- **Instancing by map square.** Trees, lamps and other repeated things are grouped into squares 320 m wide, so whatever is behind the camera costs nothing.
- **A budget it can measure.** `Pace` in [src/world/stage.ts](../src/world/stage.ts) times the graphics card itself where the browser allows it. If frames run over for two seconds it lowers the resolution one step, and climbs back when there is room.
- **No first-time stutter.** One of everything a job can put on the street is drawn out of sight while the city loads, so shaders are compiled before the first potato falls.
- **Nothing pops in.** Cars and people only appear and disappear outside the camera's view.

With a bot driving for 25 seconds at a time through Soho on an Intel Core 7 240H with built-in graphics, at 1920×1035, the game ran at 59.5 to 60 frames a second. The slowest 1% of frames took 17.1 ms or longer, and the worst single frame took 35 ms.

## Putting it online

```bash
npm run build
npm start          # serves dist/ and the API on port 3000, or on PORT
```

Any host that runs Node 22.18 or newer will do. The entry point for Vercel is in `api/`. Before making a server public, read the notes on spending and rate limits in the README's [Limits](../README.md#limits).
