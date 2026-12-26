# Embervale — Ride the Ashwind

A complete open-world game in plain static files. No build step, no network,
no assets: every tree, house, wolf and dragon is drawn by the game's own code.

Cross one 3400x2500 continent — snowfield, pinewood, meadow, wheatgold and
ember desert, split by a river with two bridges and a lake — on foot or on
Biscuit the horse. Light the **9 shrines** (follow the golden beacons), gather
**30 ember shards**, talk to 5 villagers, fight slimes and wolves, level up,
and when every shrine burns, face the **Ashwind dragon** at its nest.

Features: day/night cycle with rain, minimap plus full map (M), quest tracker,
health/stamina/XP, potions, sword combat, horse galloping, synthesized sound,
8 named landmarks (village, lighthouse, windmill, keep, standing stones,
ruins, caravan camp, dragon nest) and a title screen.

## Play

Serve `game/` with any static server and open it in a desktop browser:

    python3 -m http.server --directory game

Controls: WASD/arrows move, SHIFT sprint/gallop, E ride/talk/light a shrine,
SPACE sword, Q potion, M map, ENTER to start.

## Hand in

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

copies `game/` and `screenshots/` to the output and writes `dossier.json`
with the vendored make.fun library. MIT licensed; see LICENSE.

Entered in the [make.fun bounty](https://make.fun/bounty/best-open-world-game-20261224-0000).

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/sore-gustian/makefun-open-world-game/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/sore-gustian/makefun-open-world-game/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
