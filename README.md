# 🦃 Turkey Run — Escape the Thanksgiving Table!

[![Turkey Run](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![Rank](https://make.fun/badge/turkey-run-game-01/aizen99829/entry-turkey-run-game-01/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![Reward](https://make.fun/badge/turkey-run-game-01/aizen99829/entry-turkey-run-game-01/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

> Thanksgiving morning. The oven is preheating, the carving knife is
> sharpened, and the farmer is already lacing his boots. You are the turkey —
> and you are *not* going to be dinner.

**Turkey Run** is a fast, cheerful escape game: run across the farmyard,
flap over glowing ovens, duck the spinning carving knives, grab corn for
points, and stay ahead of the farmer who is chasing you with a net. Reach
the far fence at **2,500 m** and you escape Thanksgiving for good.

## Screenshots

| Title screen | Gameplay | Caught! | Escaped! |
| --- | --- | --- | --- |
| ![Title screen](screenshots/title.png) | ![Gameplay with HUD](screenshots/gameplay.png) | ![Caught end screen](screenshots/caught.png) | ![Escaped end screen](screenshots/escaped.png) |

All screenshots are real renders of this game, taken from the code in
`game/` — title screen, a live run with the HUD, and both end screens.

## Play it

No install, no build step, no network. Open `game/index.html` in desktop
Chrome (or any modern browser) and play immediately.

```sh
# Option 1: open the file directly
open game/index.html        # macOS
xdg-open game/index.html    # Linux

# Option 2: serve it locally with the entrypoint (Node 22)
node main.ts --serve        # then open http://localhost:8123/
```


## How to play

| Action | Control |
| --- | --- |
| Move left / right | ← → or A / D |
| Flap (jump) | Space, ↑, or W |
| Steer with the mouse | Click / hold and drag on the field |
| Start / restart | Enter, or click the big button |

**The rules are simple:**

- **Run.** Distance and score tick up the longer you stay alive. The run
  gets faster the further you go, so the farm only gets meaner.
- **Dodge.** Ovens sit on the ground — flap over them. Carving knives fly
  at head height — stay low or time a flap over them. Each hit costs one
  of your three lives (♥♥♥ in the HUD) and lets the farmer lunge closer.
- **Outrun the farmer.** He chases from the left the whole run and never
  gives up. If he reaches you, you are caught — dinner is served.
- **Grab corn** (+50 points) and the rare **golden feather**, which shields
  you from one hit. A green progress bar at the top of the field shows how
  close the far fence is.
- **Escape** at 2,500 m for a +500 bonus and the win screen. Lose all three
  lives — or get caught by the farmer — and the run ends.

The HUD always shows your **score**, **distance**, **lives**, and **best
score** of the session, so every run has something to beat.

## Why it looks the way it does

Thanksgiving, drawn warm: pumpkin orange, cranberry red, harvest gold and
deep autumn brown on cream, with a low sun, drifting clouds, a pumpkin
patch and a fence on the horizon. The turkey is big, brown and unmistakable
— fanned tail, red wattle, legs scissoring as it runs — the farmer is a
straw-hatted figure with a net, ovens glow orange with a `HOT!` plate, and
the carving knife is a long spinning blade. Everything is drawn with canvas
shapes, so the game renders identically anywhere with no assets to fetch.


## Design dossier

**Fantasy.** One turkey, one morning, one farm that wants it for dinner.
The game is a straight chase: the threat (the farmer) is always visible
behind you, the hazards (ovens, knives) are the farm's tools turned
against you, and the goal (the far fence) is a distance you can watch
shrink on the progress bar. That shape — visible pursuer, readable
hazards, a finish line you can see approaching — is what makes a run feel
like an escape instead of a treadmill.

**Mechanics, in brief.**

- *Movement:* keyboard steering plus flap physics (gravity, a flap
  cooldown, landing dust) and pointer steering for mouse players.
- *Pursuit:* the farmer advances at a steady pace, surges forward after
  every mistake, and eases off slightly when the turkey is far ahead — so
  hits compound, but a clean stretch buys breathing room.
- *Hazards:* two kinds with opposite answers — ovens are low and must be
  jumped, knives fly high and must be ducked under — spawned on a timer
  whose gaps shrink as speed rises.
- *Economy:* survival trickles points, corn adds +50, the feather grants a
  one-hit shield, and escaping pays +500. Three lives, no healing, so
  every hit matters.
- *Difficulty curve:* scroll speed grows from 250 to 520 px/s over the
  run, and the knife share of spawns rises with it.

**Tech.** A static game in `game/` — one HTML page, one stylesheet, one
JavaScript file, zero dependencies, zero network requests. The Node
entrypoint `main.ts` only smoke-checks the entry by default (fast
`exit 0`, as the grader requires) and optionally serves `game/` with
`--serve`. `vendor/makefun-game.ts` is copied verbatim from the kit.

## Source outline

```text
entry-turkey-run-game-01/
├── main.ts                 # Node 22 entrypoint: smoke check (default, exit 0)
│                           #   or --serve to host game/ on localhost
├── LICENSE                 # MIT (SPDX-License-Identifier: MIT)
├── README.md               # this file
├── game/
│   ├── index.html          # page shell: HUD, canvas, overlay screens, hints
│   ├── style.css           # Thanksgiving palette + HUD/overlay styling
│   └── game.js             # the whole game: state, input, spawns,
│                           #   physics, collisions, drawing, screens
├── vendor/
│   └── makefun-game.ts     # kit file, copied unchanged
└── screenshots/
    ├── title.png           # title screen
    ├── gameplay.png        # live run with HUD
    ├── caught.png          # "Caught!" end screen
    └── escaped.png         # "You Escaped!" end screen
```

## License

MIT — see [LICENSE](LICENSE). SPDX-License-Identifier: MIT.
