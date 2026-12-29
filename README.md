# Button & Broom — a curling duel

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/sarcassx/makefun-curling-20261228/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/sarcassx/makefun-curling-20261228/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Six ends, eight stones a side, hammer throws last. You skip **Ember**
(crimson) against the **Solar** CPU (gold) on a pebbled sheet seen from
above: draw to the button, guard it, take out what threatens it — and
sweep, because the brushes visibly bend the line straight and add run.

## Play

Serve `game/` with any static server and open `index.html`
(for example `python3 -m http.server -d game 8080`). No build step,
no network: every script, sound and pixel is generated in the browser.

| Control | Action |
| --- | --- |
| Mouse | aim the delivery line (dotted ghost shows the curl) |
| Wheel / W / S | set the weight (guard → draw → take-out) |
| Q / E | out-turn / in-turn curl direction |
| 1 / 2 / 3 | shot presets: guard, draw, take-out |
| Enter / RELEASE | deliver the stone |
| Hold Space / mouse | sweep — straighter line, longer run |
| A / D | fine aim; lean the brushes while sweeping |
| C | aiming camera: hack ⇄ house |
| R / P / M / H | restart · pause · mute · help |

Only the team lying closest to the button scores, one point per stone
closer than the opponent's best. The hammer passes to the team that did
not score; a blank end keeps it. Tied after six ends, you play an extra.

The Solar skip searches real deliveries with the game's own physics —
aim × weight × turn, collisions included — and scores each resting
position the way a skip reads an end, so its draws, guards, freezes and
take-outs are chosen, not scripted. It sweeps its own stones, too.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/config.js` — sheet geometry, stone physics constants, teams
- `game/src/physics.js` — sliding, curl, sweeping, collisions, scoring
- `game/src/ai.js` — the Solar skip's shot search and sweep calls
- `game/src/render.js` — ice, house, stones, brush trails, scoreboard
- `game/src/input.js` — keyboard/mouse intents
- `game/src/audio.js` — synthesised rumble, brushes, granite clacks
- `game/src/shots.js` — deterministic `?shot=cover|play|end` scenes
- `game/src/main.js` — match state machine (ends, hammer, win screen)
- `main.ts` — hands `game/` + `screenshots/` in and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

Built for the make.fun bounty
[best-curling-game-20261228-2125](https://make.fun/bounty/best-curling-game-20261228-2125).
Original game, art, names and sound. MIT licensed.
