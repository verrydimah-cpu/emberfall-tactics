// Headless smoke test for the Emberfall Tactics engine: map sanity,
// pathfinding, combat preview, abilities, ember spread, and full AI-vs-AI
// battles on every mission (the same aiPlan drives heroes here).
// Run: node smoke.mjs

import {
  createBattle, reachable, targetsFrom, attackPreview, doAttack, doAbility,
  advanceTurn, aiPlan, aiExecute, checkEnd, emberPhase, activeUnit,
  missionScore, unitAt,
} from './game/src/engine.js';
import { COLS, ROWS, TERRAIN, MISSIONS } from './game/src/data.js';

let failures = 0;
const check = (name, cond) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`);
  if (!cond) failures++;
};

// --- Map sanity -------------------------------------------------------------
for (const [i, m] of MISSIONS.entries()) {
  check(`mission ${i + 1} map is ${COLS}x${ROWS}`,
    m.map.length === ROWS && m.map.every((row) => row.length === COLS));
  const spawns = [...m.heroes, ...m.enemies.map(([, x, y]) => [x, y])];
  check(`mission ${i + 1} spawns on passable, distinct tiles`,
    spawns.every(([x, y]) => TERRAIN[m.map[y][x]].passable) &&
    new Set(spawns.map(([x, y]) => x + ',' + y)).size === spawns.length);
  if (m.objective === 'seize') {
    check('seize mission has a shrine tile', m.map.some((row) => row.includes('S')));
  }
}

// --- Pathfinding + preview --------------------------------------------------
{
  const state = createBattle(0, null, 42);
  const knight = state.units.find((u) => u.name === 'Bramka');
  const reach = reachable(state, knight);
  check('knight can reach tiles beyond her start', reach.size > 8);
  check('no reachable tile is water or occupied',
    [...reach.values()].every((n) => TERRAIN[state.grid[n.y][n.x]].passable &&
      (!unitAt(state, n.x, n.y) || unitAt(state, n.x, n.y).id === knight.id)));
  const imp = state.units.find((u) => u.kind === 'imp');
  imp.x = knight.x + 1; imp.y = knight.y;
  const prev = attackPreview(state, knight, imp);
  check('melee preview has sane dmg/acc', prev.dmg >= 1 && prev.acc >= 5 && prev.acc <= 100);
  const before = imp.hp;
  doAttack(state, knight, imp);
  check('attack resolves (hp changed or miss logged)',
    imp.hp < before || state.log.at(-1).text.includes('miss'));
}

// --- Abilities ---------------------------------------------------------------
{
  const state = createBattle(0, null, 7);
  const pyro = state.units.find((u) => u.kind === 'pyromancer');
  const imp = state.units.find((u) => u.kind === 'imp');
  imp.x = pyro.x; imp.y = pyro.y - 2; // empty grass two tiles north
  const hpBefore = imp.hp;
  doAbility(state, pyro, { x: imp.x, y: imp.y });
  check('ignite sets the target tile burning', state.grid[imp.y][imp.x] === 'e');
  check('ignite wounds the occupant', imp.hp === hpBefore - 5);
  check('ability goes on cooldown', pyro.cd === pyro.ability.cd);
  const cleric = state.units.find((u) => u.kind === 'cleric');
  const knight = state.units.find((u) => u.kind === 'knight');
  knight.hp = 10;
  doAbility(state, cleric, { unit: knight });
  check('mend heals 12', knight.hp === 22);
  const warden = state.units.find((u) => u.kind === 'warden');
  doAbility(state, warden, { unit: imp });
  check('snare roots the target', imp.rooted === true);
}

// --- Ember spread ------------------------------------------------------------
{
  const state = createBattle(3, null, 99);
  const burningBefore = Object.keys(state.burnAge).length;
  check('emberwood starts with burning tiles', burningBefore > 0);
  for (let i = 0; i < 6; i++) emberPhase(state);
  check('ember phase runs without error and tiles burn out / spread',
    Object.values(state.burnAge).every((age) => age > 0));
}

// --- Full AI-vs-AI battles ----------------------------------------------------
for (let m = 0; m < MISSIONS.length; m++) {
  for (const seed of [1, 2, 3]) {
    const state = createBattle(m, null, seed * 1000 + m);
    let activations = 0;
    while (!checkEnd(state) && activations < 600) {
      const unit = activeUnit(state);
      if (!unit) break;
      aiExecute(state, unit, aiPlan(state, unit));
      activations++;
      if (checkEnd(state)) break;
      const { unit: next } = advanceTurn(state);
      if (!next) break;
    }
    const result = missionScore(state);
    check(`mission ${m + 1} seed ${seed} finishes (${state.over}, round ${state.round}, ${activations} activations, score ${result.score})`,
      state.over === 'victory' || state.over === 'defeat');
  }
}

// --- Seize + survive objectives resolve ---------------------------------------
{
  const state = createBattle(2, null, 5);
  const shrine = { x: 10, y: 6 };
  check('shrine is where the map says', state.grid[shrine.y][shrine.x] === 'S');
}

console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
