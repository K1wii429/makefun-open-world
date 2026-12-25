# Lantern Vale — The Sunken Bell Road

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![Leaderboard rank](https://make.fun/badge/best-open-world-game-20261224-0000/K1wii429/makefun-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard)
[![Bounty reward](https://make.fun/badge/best-open-world-game-20261224-0000/K1wii429/makefun-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard)

**An original hand-painted open-world adventure for [make.fun](https://make.fun/bounty/best-open-world-game-20261224-0000).**

You are a young lantern-keeper crossing a 5,200 × 3,800-unit valley on the eve of the Long Night festival. Five beacon shrines have gone dark. Speak with their wardens, choose a road across Emberfall Town, Sunken Bell Lake, Windmill Terraces, Mistpine Forest, the Lantern Marsh, Frostcap Mountain and the Sunken Aqueduct, then relight all five before nightfall.

Everything is procedural Canvas 2D and WebAudio: no image, font, audio or network assets, and no runtime libraries.

## Features

- **One continuous hand-designed, procedurally detailed vale** with seven named regions, a lake, river, bridges, boardwalks, wheat terraces, cliffs, snow, ruins and dense readable landmarks.
- **On-foot keeper** with weighty acceleration, four-direction procedural walk cycles, swinging cloak and lantern, sprint stamina, mud and cold effects, footstep dust and collision against water, buildings, trees, cliffs and fences.
- **Sail-cart travel** at three waystations. Roads roughly double off-road pace; steering has weight and drift, sails billow, wheels kick up surface-coloured dust and bumpers scrub speed.
- **Relight the Five Beacons** five-step main chain, each with a warden conversation, world-space pillar, beacon lighting ritual and reward. Three optional tasks cover honey delivery, three lost lambs and the harbor bells in order.
- **Three route profiles** — Fastest, Safest and Scenic — computed with Dijkstra over the real road and trail graph. Compare the dashed route on the field minimap and the full parchment map. Click anywhere to pin a custom destination.
- **Discovery and completion** across 12 star shards, 8 named viewpoints, all seven regions, a field guide and a completion ledger on the world map.
- **Living valley** with 15 villagers on routines, sheep, lake ducks, bird flocks, boats, smoke, pollen, petals, leaves, snow motes, cloud shadows and drifting rain over Mistpine.
- **Six-minute day/night cycle** from morning through golden hour to lantern night, with angled soft shadows, stars, glowing windows and lamps, lit beacon pillars, marsh fireflies and lantern-light gloom-wisp repulsion.
- **Synthesized soundtrack and soundscape**: pentatonic plucked strings over warm pads, water wash near the lake, footsteps, cart wheels, dialogue blips, bells, beacon chimes, discovery stings and festival fireworks.
- **Full game flow** including animated title vista, pause recap, field guide, map, typewriter dialogue with procedural portraits, festival ending panel and free roam afterwards.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Walk; drive and steer the sail-cart |
| `Shift` | Sprint on foot / catch wind in the sail-cart |
| `F` | Board or leave a nearby sail-cart |
| `E` | Talk, light a beacon, ring a bell, rescue a lamb, advance dialogue |
| `Space` | Advance dialogue / brake the sail-cart |
| `Enter` | Start from title / confirm overlays |
| `M` or `Tab` | Open or close the parchment world map |
| `R` | Cycle route profile: Fastest, Safest, Scenic |
| `Q` or `X` | Clear a custom route pin; right-click in the world also clears it |
| Left click | Pin a destination on the world or map; talk/interact when near a target |
| Mouse wheel | Zoom the camera from 0.70× to 1.60× |
| `H` | Field guide and controls recap |
| `P` or `Esc` | Pause / close the current overlay |
| `0` | Mute or unmute the synthesized audio |

## Run

Requires Node 22 or newer and a modern desktop browser. ES modules need HTTP rather than `file://`.

```bash
node serve.ts
# open http://localhost:8080/
```

The server uses only Node's standard library. Set `PORT=9000` to choose another port.

## Screenshot modes

Deterministic, input-free compositions are selected with URL parameters. The real game world, HUD, minimap, route and animation loop remain active; the title screen and input takeover are suppressed.

| URL | Scene |
| --- | --- |
| `/?shot=cover&seed=1` | Golden-hour hill road above Emberfall Town, with the keeper, market, lake, lighthouse, mill, mountain shrine, active quest, route and minimap |
| `/?shot=map&seed=1` | Full parchment map of the vale with regions, landmarks, fog, dashed route, legend and completion ledger |
| `/?shot=cart&seed=1` | Sail-cart at speed along the coast road beside Sunken Bell Lake, with lighthouse, harbor, boats, dust and speed HUD |
| `/?shot=night&seed=1` | Lantern night at the Lantern Marsh shrine, with beacon pillar, fireflies, boardwalk lanterns, stars and “Beacon lit 3/5” banner |

`seed` accepts any positive integer and defaults to `1`. Runtime diagnostics for these modes are available in `window.__gameState` (position, region, cart speed, quest step, objective distance, shard/viewpoint counts, completion, lighting and FPS).

## Project layout

```text
game/
  index.html              Full-viewport canvas shell
  style.css               Page shell and fallback styling
  src/
    main.js               Boot, simulation loop, input dispatch and render passes
    config.js             Palette, movement tuning, zoom limits, time presets
    rng.js                Seeded RNG, hash, noise and geometry helpers
    world-data.js         Authored regions, landmarks, roads, NPCs, quests, shards
    worldgen.js           Terrain queries, props, colliders and spatial queries
    terrain-render.js     Chunked offscreen painterly terrain renderer
    prop-sprites.js       Procedural buildings, trees, signs and set dressing
    sprites.js            Procedural keeper, villagers, cart, animals and boats
    entities.js           Y-sorted scene, NPC routines, wildlife, dust and smoke
    world-lights.js       Lamps, windows, beacon pillars, lantern light, fireflies
    map-paint.js          Shared cartographic surface sampled from world data
    minimap.js            Always-on field minimap with route and fog
    world-map.js          Full parchment map, ledger, legend and pin handling
    quests.js             Quest state, route planner, tasks and interactions
    dialogue.js           Typewriter dialogue and procedural portraits
    player.js             On-foot movement, stamina, status effects and collision
    vehicle.js            Sail-cart fleet, boarding and driving physics
    camera.js             Follow camera, lookahead, zoom and shake
    input.js              Keyboard, pointer, wheel and first-input handling
    daynight.js           Lighting phases, sky tint, celestial bodies and vignette
    weather.js            Cloud shadows, Mistpine rain and drifting motes
    audio.js              WebAudio music, ambience and synthesized effects
    hud.js                Tracker, compass, prompts, banners, title, pause, ending
    shots.js              Deterministic cover, map, cart and night compositions
serve.ts                  Zero-dependency local static server
main.ts                   Copies game and screenshots, builds dossier.json
tools/selftest.mjs        Node checks for data integrity, routes and quest logic
```

## Verification

```bash
for file in game/src/*.js; do node --check "$file"; done
node tools/selftest.mjs
```

The self-test imports the pure data, RNG, world generation and quest modules in Node and checks 46 invariants: world bounds, region and landmark counts, quest/warden/beacon pairing, navigation connectivity for every route profile, shard and viewpoint placement and clearance, deterministic generation, side-task completion, beacon order and completion scoring.

To build a submission after placing up to four PNG or JPEG captures in `screenshots/`:

```bash
MAKEFUN_OUTPUT_DIR=/tmp/lantern-vale-out node main.ts
```

## Known limitations

- Desktop keyboard and mouse are the intended controls; touch input is limited to the same on-canvas pointer interactions and has no dedicated virtual stick.
- Audio starts only after the first keyboard, pointer or wheel input, as required by browser autoplay rules. Shot modes run silently unless interacted with.
- Visual framing was tuned deterministically but not browser-captured inside the build sandbox; capture at 1280 × 800 as intended.
- Progress is held for the current page session; there is no cross-session save slot.

## License

MIT — see [LICENSE](./LICENSE).
