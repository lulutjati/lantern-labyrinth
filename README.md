# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/lulutjati/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/lulutjati/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Five depths. One flame. A maze game you chart by lantern light: the map
fills only where your light has been, the exit glows through the dark
behind a barred gate, and every run is timed and counted — steps, gems,
oil and all.

## Play

```sh
node serve.ts        # then open http://localhost:8080/
```

Or serve `game/` with any static HTTP server. No build step, no network
requests, no assets: every wall, wraith and sound is drawn or synthesized
in the browser.

- **Move** — arrow keys / WASD, or click any corridor to walk there
- **Sprint** — hold Shift (faster, but the lantern burns twice as fast)
- **Chalk** — Space marks a turn so a dead end only fools you once
- **Flare** — F floods the dark and charts everything the light touches
- **Pause / restart / sound** — P, R, M

## The depths

Mossgate, Emberdeep, Frostvault, Violet Hollow and The Sunken Crown:
bigger mazes, more keys barring the exit gate, more sentinels hunting by
corridor. A sentinel's touch drinks 18 oil and costs 5 seconds; oil
flasks, gems, charted map, spare oil and beating par time all feed the
score. Every maze is carved from a seed, so a run is reproducible.

## Layout

- `game/` — the playable game (`index.html` + `src/`: maze carving,
  levels, rules, rendering, synthesized audio, input)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game in a browser

---

<sub>Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards</sub>
