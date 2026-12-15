# How ONE STAR uses OpenUI

Most generative interfaces end at the edge of a chat bubble. In ONE STAR the model writes one OpenUI Lang document, and two very different renderers read it at the same moment: a phone made of HTML and a city street made of 3D objects.

The component library is [src/openui/library.ts](../src/openui/library.ts). The running document is [src/openui/live.ts](../src/openui/live.ts), about a hundred lines on top of `@openuidev/lang-core`, with no UI framework.

```mermaid
flowchart TB
  T["Streamed text"] --> D
  Q["Query results"] --> D
  X["$plan, from a tap"] --> D
  Y["A patch, mid-chase"] --> D
  D["LiveContract<br/>OpenUI runtime"] --> C["One onChange"]
  C --> P["phone.ts<br/>cards, gauges, buttons"]
  C --> J["job.ts<br/>people, signs, barriers, weather"]
  C --> G["game.ts<br/>the steps to play"]
```

OpenUI is real in every mode. Mock mode replaces where the text comes from, never how it is parsed, run, rendered or patched.

## One document, three readers

`Contract(title, tagline, phone, street, steps)` is the root. Each list has its own reader.

| List | Components | Reader |
|---|---|---|
| `phone` | `Complaint` `Fact` `Gauge` `Plan` `Tip` | [src/ui/phone.ts](../src/ui/phone.ts) draws cards and buttons |
| `street` | `Target` `Crowd` `Lookout` `Blockade` `Stash` `Sky` `Radio` `Verdict` `Mess` | [src/game/job.ts](../src/game/job.ts) puts people, signs, barriers and weather in the world |
| `steps` | `Step` | [src/game/game.ts](../src/game/game.ts) plays them as the rules |

Every change ends in the same callback, whether it came from streaming text, an answered query, a tapped plan or a patch. The phone and the street are both redrawn from the result, so they can't disagree.

`JobWorld.sync()` does for a street what a UI framework does for a page. It compares the parts it is given with the objects already standing there, keeps what is unchanged, rebuilds what is different and removes what is gone.

## What the language does here

### Streaming

A contract is playable before it is finished. The prompt asks for the skeleton first, so in the sample contracts the phone starts to fill about a fifth of the way through the text. The signboard goes up over the door while the jokes are still being written.

### Shared state

```
$plan = "front"
front = Plan("Front door", "Full audience.", 4, $plan == "front", Action([@Set($plan, "front")]))
back  = Plan("Round the back", "Fewer witnesses.", 2, $plan == "back", Action([@Set($plan, "back")]))
crowd = Crowd("p1", $plan == "front" ? traffic.now : traffic.now / 4)
guard = Lookout("p1", $plan == "front" ? "Queue Manager" : "Cook On Break", $plan == "front" ? 1 : 2)
```

Tapping a plan on the phone sets `$plan`. The crowd thins out and a different guard takes the door. The model isn't called.

### Live queries

`Query()` fetches data from inside the document. Three tools are offered: `foot_traffic`, `opening_hours` and `weather`. Each has a placeholder, so the game starts at once and corrects itself when the answer arrives. [MONID.md](MONID.md) covers where the answers come from.

### Patches

After the prank the model is given the running document and asked for changed lines only. This is the patch that the sample contracts use, and the example the model is shown:

```
street = [target, crowd, guard, weather, radio, mess, v1, v2, v3, v4, v5, shut]
shut = Blockade("p1", "REVIEW BOARD AHEAD")
radio = Radio("Breaking: the Review Board has closed the street. They brought clipboards. This is now serious.")
tip = Tip("They have blocked the street. Take the small lanes, not the main road.")
phone = [complaint, busy, tip]
s4 = Step("escape", "They closed the street. Use the lanes.")
```

`mergeStatements` folds it into the document, and the barrier rises while the player is driving. The road network marks that street as closed, and the route on the map goes round it.

### Prompt from the library

`library.prompt()` writes the system prompt from the component definitions. A component's description tells the model when to use it, and its schema sets the arguments. When the game learns to draw something new, the model hears about it from the same file.

## Where the game says no

A document from a model shouldn't be able to break the game.

- A step that points at an unknown place is sent to the target. Anything on the street that points at one is left out.
- Counts are held to sensible ranges: 1 to 6 things to collect, 1 to 12 honks, 30 to 200 potatoes.
- A job with no prank is given one, and every job ends in an escape.
- Once play starts, a patch may reword a step but can't add or remove any.
- A patch can't replace the root or reset a `$variable`, so the player's choice survives it.

## See it for yourself

- Press **O** in the game, or the `</>` button on the phone, to read the document behind the current job.
- `npm run check:mock` plays all twelve mock contracts with every mock patch.
- `npm run check:contract` streams every sample contract through the runtime in small pieces, taps the other plan, applies the patch and checks what changed.
