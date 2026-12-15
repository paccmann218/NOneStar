# How ONE STAR uses Nebius

[Nebius Token Factory](https://tokenfactory.nebius.com) serves the model that writes the game. Set `NEBIUS_API_KEY` and it becomes the default writer, through its OpenAI-compatible endpoint at `https://api.tokenfactory.nebius.com/v1`.

The default model is `deepseek-ai/DeepSeek-V4.1-Flash-1017`, the one used by the buildathon's own [Nebius example](https://github.com/thesysdev/burn-the-chat-cookbook/tree/main/nebius). `NEBIUS_MODEL` changes it. The code is `writer()` and `write()` in [server/app.ts](../server/app.ts).

## Two jobs, both on a clock

### 1. Write the contract

| | |
|---|---|
| **Gets** | The street, its shops, the filtered reviews and the local headlines |
| **Writes** | One complete OpenUI Lang `Contract`: the phone, the street and the rules |
| **Limit** | 2,600 tokens, 60 seconds |

The system prompt is built by OpenUI from the component library, so the model is always told about exactly the components the game can draw. On top of that come the game's voice, nine rules and two full example contracts. It is about 21,000 characters long and identical for every player.

One of those rules is about order. The model writes the skeleton first, then the phone, then the street, so the player has something to read while the rest is still on its way.

### 2. Change the street during the chase

| | |
|---|---|
| **Gets** | The contract that is running now, plus the player's stars, witnesses, vehicle and street name |
| **Writes** | Three to seven changed lines |
| **Limit** | 700 tokens, 20 seconds |

This is the call that makes speed matter. The player has just dropped 140 potatoes and is already driving. The prompt shows the model this example, which puts a barrier across the road, changes the radio and rewrites the goal:

```
street = [target, crowd, guard, weather, radio, mess, v1, v2, v3, v4, v5, shut]
shut = Blockade("p1", "REVIEW BOARD AHEAD")
radio = Radio("Breaking: the Review Board has closed the street. They brought clipboards. This is now serious.")
tip = Tip("They have blocked the street. Take the small lanes, not the main road.")
phone = [complaint, busy, tip]
s4 = Step("escape", "They closed the street. Use the lanes.")
```

Everything the model leaves out stays as it was. If the patch is late or the player has already escaped, it is dropped and the getaway carries on without it.

## Request settings

| Setting | Why |
|---|---|
| `stream: true` | Text goes to the browser as it arrives, and the phone and the street draw it straight away |
| `reasoning_effort: "none"` | The player is waiting in the street. `LLM_REASONING_EFFORT` overrides it |
| `temperature: 0.9` | Jokes should not repeat. The structure is held by the component schema and the game's own checks |

## When the model gets it wrong

A language model is a lively author and an unreliable engineer, so the game never depends on a perfect answer.

- A step with an unknown place is sent to the target, and counts are held to sensible ranges.
- A contract with no prank step is given one, and every job ends in an escape. It can always be finished.
- Steps are locked once play starts. A patch may reword them but can't add or remove any.
- If the model is unreachable or sends nothing, the phone says so and a sample contract takes over.

## Keys and cost

The key stays on the server and the browser never sees it. Each address gets 25 contracts and 25 twists every ten minutes. Picking a plan, moving the crowd and refreshing live data never call the model: OpenUI's shared state and queries handle those.

## Try it

```bash
npm run check:nebius
```

It asks the model for one contract about a made-up street and plays it through the real OpenUI runtime. Then it prints how soon the first words arrived, how long the whole reply took, and whether the game could use it. It needs `NEBIUS_API_KEY`, but no Monid key.

`npm run check` covers the request itself without a key. It confirms that the call goes to Token Factory with the server's key, the right model and these settings, and that a streamed patch arrives whole. The reply in that test is a stand-in.

## Other writers

| Set | Writer |
|---|---|
| `NEBIUS_API_KEY` | Nebius Token Factory |
| `THESYS_API_KEY`, with no Nebius key | OpenUI Gateway |
| `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` | Any OpenAI-compatible endpoint. This wins over the others |

For live contracts, the phone's footer names the writer that was used.
