# emberfall-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/verrydimah-cpu/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/verrydimah-cpu/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

## Emberfall Tactics — Lanterns of the Ashen Isles

Lead six lantern-knights across floating isles at dusk, where the ember-fire
spreads tile to tile every round — **the terrain itself is fighting**. Use
cover, high ground, flanking and the flames against the ash-born, then face
the Emberlord on his throne of cinders.

![Cover](screenshots/1-cover.jpg)

## Features

- **Initiative tactics**: every unit acts in speed order on a 14×10 grid;
  blue movement range (Dijkstra over terrain costs), red target brackets,
  damage/accuracy preview before you commit, undo-move before acting.
- **6 hero classes**, each with a signature ability on cooldown:
  Knight (Shield Wall), Archer (Longshot), Pyromancer (Ignite),
  Cleric (Mend), Rogue (Backstab), Warden (Root Snare).
- **6 enemy types** including a boss: Ash Imps that lunge, Cinder Archers
  that volley and retreat, a ground-slamming Brute, Smoke Wraiths that blink
  to your back line, Ash Hexers that curse your aim, and the Emberlord,
  who rains fire on clustered knights.
- **Living terrain**: emberwood and ruins grant cover, high ground extends
  range and accuracy, the cloudsea cannot be crossed, and burning ember
  tiles wound whoever stands in them and spread to grass and forest.
- **5-mission campaign** over a floating-isle map — rout, bridge defence
  (survive), shrine seizure, a burning forest, and the boss — with XP,
  level-up blessing choices, stars and score.
- **Real enemy AI**: pathfinding around terrain, target selection (wounded,
  healers, lethal blows), ability use, and skittish types fleeing at low HP.
- **Full presentation**: procedurally drawn dusk isles and units, animated
  movement/attacks/projectiles, damage numbers, battle log, turn-order bar,
  synthesized WebAudio sound (no audio files) with mute, mouse + keyboard.

## How to play

- Click a blue tile to move the active knight, then click a red-bracketed
  foe to attack — or press their ability button. Hovering a foe shows the
  damage and hit chance first.
- Keyboard: Arrows/WASD move the cursor, Enter confirms, Tab inspects the
  next knight, Space ends the turn, Esc cancels/undoes, H help, M mute.
- Flank foes (an ally beside them) for +2 damage; keep shooters on high
  ground and everyone out of the fire — unless the fire is yours.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
node smoke.mjs         # headless engine tests (AI-vs-AI full battles)
MAKEFUN_OUTPUT_DIR=out node main.ts   # build the make.fun dossier locally
```

Plain static files under `game/` — vanilla canvas + DOM, no libraries, no
network requests, works offline. Screenshot scenes are deterministic via
`?shot=cover|battle|ability|campaign&seed=1` (see `shots.json`).

---

Built for the [make.fun](https://make.fun) bounty
**best-turn-based-tactics-game-20261213-1600** — "Make the best turn-based
tactics game".
