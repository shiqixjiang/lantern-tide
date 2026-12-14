# Lantern Tide

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/shiqixjiang/lantern-tide/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/shiqixjiang/lantern-tide/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A quiet dock, a warm lantern, and twenty-four fish keeping their own hours.
Cast through dawn, rain, fog and starlight; learn which bait, depth and
weather each species keeps; sell the creel, upgrade your tackle, finish
quests, and fill the almanac — if the Lantern Leviathan ever agrees to meet
you. A complete fishing game in plain static files: no build step, no
libraries, no network requests — every fish, wave and chime is drawn and
synthesised in code.

![Reeling in a Jade Arowana at dusk in the rain](screenshots/1-gameplay.jpg)
![The Lantern Almanac](screenshots/2-collection.jpg)

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too, and `game/index.html`
plays straight from disk in a desktop browser.

## How to play

- **Bait** — keys `1`–`6` or click the tray. Earthworms are honest, shrimp
  tempt bottom-feeders, golden corn draws carp, glow grubs call night
  things. The silver minnow and brass spoon are reusable lures, but they
  only work while you keep changing depth.
- **Cast** — hold `Space` or the mouse; the power bar sweeps back and forth.
  Release inside the gold sweet spot for a true, far flight. Distance chooses
  the water: Shallows, Reed Beds, Deep Water, the Abyss Edge.
- **Depth** — `W`/`S`, arrow keys or the mouse wheel sink and lift the bait
  through 30 metres of cross-section lake. Every species keeps its own band;
  a Moonfish never visits 25 m and a Leviathan never visits 2 m.
- **Strike** — small dips are nibbles, and striking at them scares the fish.
  On the big `!`, press instantly. Rarer fish give you less time.
- **Reel** — hold to gain line, release when the fish runs. Keep the tension
  meter in the green to tire it out; red tension snaps the line, slack line
  lets it escape.
- **The day** — time and weather move on while you fish. Rain wakes the lake,
  fog hides wonders, storms stir monsters, and the night belongs to the
  lantern (upgrade it to draw rare fish in). Casting costs energy; snacks
  and sleep restore it.
- **Keys** — `B` shop, `C` almanac, `N` sleep, `H` help, `M` mute,
  `Esc` close / reel in early.

Your progress (coins, tackle, creel, almanac, quests) is saved in the
browser automatically.

## What's inside

- 24 species from Glass Minnow to Lantern Leviathan, each with its own depth
  band, cast distance, hours, weather, favourite bait, weight range, fight
  and portrait — plus the occasional boot, message bottle or coin purse.
- 6 baits and lures, 6 upgrade tracks × 4 tiers (rod, reel, line, lantern,
  creel, charm), energy snacks, a sellable creel, and 3 rotating quests.
- A living scene: sun and moon arcs, stars, clouds, rain, fog, fireflies,
  lantern reflections, ambient fish, and a cross-section lake so depth is
  something you can see. Sound is fully synthesised WebAudio — waves, rain,
  splashes, reel clicks and catch jingles.
- `game/src/data.js` — all content as declarative tables.
- `game/src/engine.js` — pure game logic with a seeded RNG; the same code
  the browser plays is exercised headlessly by the tests.
- `game/src/main.js`, `audio.js`, `style.css` — canvas scene, UI, sound.
- `test.mjs` — `node test.mjs` simulates thousands of casts with a bot
  angler and asserts species reachability, reel-fight termination, quest and
  economy invariants, and balance sanity.
- `main.ts` — the make.fun entrypoint: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
