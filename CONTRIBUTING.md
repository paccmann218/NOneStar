# Contributing to ONE STAR

Thank you for wanting to make somebody's street worse. Small changes are welcome, and the smallest useful one is a joke.

## Get it running

You need Node 22.18 or newer. You don't need any keys: without them the game runs in mock mode.

```bash
git clone https://github.com/paccmann218/NOneStar.git
cd NOneStar
npm install
npm run dev
npm run check      # run this before you open a pull request
```

While testing, `?at=51.5136,-0.1365&area=Soho&cc=GB&light=night` opens a given street, where `light` is `dawn`, `day`, `dusk` or `night`. Press **O** in the game to read the contract you are playing.

## Add a complaint

Each entry in [server/mock/grievances.ts](server/mock/grievances.ts) is a whole mission. Copy one and change:

| Field | What to write |
|---|---|
| `hunt` | The kind of shop. Use one of the searches in `HUNTS` in `server/street.ts` |
| `review` | The complaint as a customer would post it. `{shop}` and `{staff}` are filled in, then removed by the privacy filter |
| `key` | A few words from `review` that appear in no other complaint |
| `retold` | The same complaint in the game's voice, under 30 words |
| `title`, `tagline`, `shop` | A film title, one dry sentence, and an invented shop of at most 22 characters |
| `item`, `mess` | What to collect and what falls, from `ITEMS` in `src/openui/library.ts` |
| `loud`, `quiet` | Two plans, each with a title, a detail, a risk from 1 to 5 and who is on guard |
| `honk` | Optional. Replaces the drive with a horn recital |
| `verdicts` | Three reviews of the player |

`npm run check:mock` plays your mission with every mid-chase patch and says what is wrong with it.

A good complaint is petty, specific and about service. The revenge should answer it: one missing sock gets 160 of them.

## Add something the model can use

**A component.** Define it in [src/openui/library.ts](src/openui/library.ts), where its description teaches the model when to use it. Then draw it in `src/ui/phone.ts` or build it in `src/game/job.ts`. Use it in a sample contract in `server/samples.ts`, so that `npm run check:contract` covers it.

**A Monid tool.** Add it to `TOOLS` in [server/monid.ts](server/monid.ts) with its provider, list price and how long an answer stays fresh. Read it in `server/street.ts`. Give it an invented answer in [server/mock/providers.ts](server/mock/providers.ts) in the service's documented format.

**A region.** [src/world/region.ts](src/world/region.ts) holds the side of the road, vehicles, wall colours and shop-sign puns. Local knowledge is worth more here than code.

## House rules

These keep the game funny without hurting anyone. A change that breaks one won't be merged.

1. **No real people or businesses.** Invent every name. Don't paste real reviews into the repository, even shortened.
2. **Nothing serious.** No illness, injury, crime, religion, politics, or jokes about who somebody is.
3. **Say what is real.** Mock, sample and estimated data must stay labelled on screen. Mock answers must never be cached as live ones.
4. **Keys stay on the server.** Never commit `.env.local`, and never send a key to the browser.
5. **Only use what we may use.** New art, fonts, sound or data needs a licence that allows it and a line in [NOTICE.md](NOTICE.md).

## Style

- TypeScript in strict mode, with no UI framework and as few dependencies as possible.
- Comments explain why, not what.
- The game's text is short, plain and deadpan.
- It should stay at 60 frames a second on a laptop without a graphics card. If you add something that repeats, use instancing.

## Open a pull request

1. Make a branch and keep it to one idea.
2. Run `npm run check` and `npm run build`.
3. Say what changed and why. Add a screenshot if it can be seen.
4. If you used keys to test, say so. Never include the raw replies, because they can contain real names.

Found a bug? Open an issue with the street, the browser and what you expected. If it involves a leaked key or somebody's personal data, leave the details out and ask a maintainer to contact you.

By contributing, you agree that your work is released under the [MIT License](LICENSE), and that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md).
