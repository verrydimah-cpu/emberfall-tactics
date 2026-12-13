// Emberfall Tactics — pure battle engine. No DOM, no canvas: the same code
// drives the browser game and the node smoke test. Every mutating call
// returns a list of events ({type, ...}) that the presentation layer turns
// into animation, sound and battle-log lines.

import { COLS, ROWS, TERRAIN, CLASSES, ENEMIES, HEROES, MISSIONS } from './data.js';
import { makeRng } from './random.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

let nextId = 1;

function makeUnit(side, kind, name, x, y, progress) {
  const base = side === 'hero' ? CLASSES[kind] : ENEMIES[kind];
  const bonus = progress?.bonus ?? {};
  const maxHp = base.hp + (bonus.hp ?? 0);
  return {
    id: nextId++, side, kind, name, x, y,
    hp: maxHp, maxHp,
    atk: base.atk + (bonus.atk ?? 0),
    def: base.def + (bonus.def ?? 0),
    move: base.move + (bonus.move ?? 0),
    acc: base.acc + (bonus.acc ?? 0),
    range: [...base.range], speed: base.speed,
    level: progress?.level ?? 1,
    cd: 0, guard: 0, rooted: false, cursed: 0,
    alive: true, boss: !!base.boss,
    ability: base.ability, icon: base.icon,
    color: base.color, cloth: base.cloth, skin: base.skin, hair: base.hair,
    title: base.title ?? base.name,
  };
}

/** Fresh battle state for a mission. heroProgress: per-hero {level, xp, bonus}. */
export function createBattle(missionIndex, heroProgress, seed) {
  const mission = MISSIONS[missionIndex];
  const grid = mission.map.map((row) => row.split(''));
  const burnAge = {};
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (grid[y][x] === 'e') burnAge[key(x, y)] = 2;
  }
  const units = [];
  mission.heroes.forEach(([x, y], i) => {
    units.push(makeUnit('hero', HEROES[i].cls, HEROES[i].name, x, y, heroProgress?.[i]));
  });
  mission.enemies.forEach(([kind, x, y]) => {
    units.push(makeUnit('enemy', kind, ENEMIES[kind].name, x, y, null));
  });
  const state = {
    missionIndex, mission, grid, burnAge, units,
    rng: makeRng(seed ?? 1),
    round: 1, queue: [], turnPos: 0,
    kills: 0, heroesLost: 0, over: null, // 'victory' | 'defeat'
    log: [],
  };
  startRound(state, true);
  return state;
}

export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
export const terrainAt = (state, x, y) => TERRAIN[state.grid[y][x]];
export const heroes = (state) => state.units.filter((u) => u.side === 'hero');
export const enemies = (state) => state.units.filter((u) => u.side === 'enemy');
export const activeUnit = (state) => state.units.find((u) => u.id === state.queue[state.turnPos]) ?? null;

function initiative(state) {
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}

function startRound(state, first = false) {
  state.queue = initiative(state);
  state.turnPos = 0;
  if (!first) {
    state.round++;
    for (const u of state.units) {
      if (u.cd > 0) u.cd--;
      if (u.guard > 0) u.guard--;
      if (u.cursed > 0) u.cursed--;
    }
  }
}

/**
 * Dijkstra over terrain costs. Returns Map key -> {x, y, cost, path:[{x,y}...]}
 * for every tile the unit can end on (including staying put, cost 0).
 * Enemy-occupied tiles block passage; ally tiles can be passed, not stopped on.
 */
export function reachable(state, unit, movePoints = unit.move) {
  const seen = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  seen.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(state, nx, ny);
      if (!terr.passable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.cost;
      if (cost > movePoints) continue;
      const k = key(nx, ny);
      if (seen.has(k) && seen.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      seen.set(k, node);
      frontier.push(node);
    }
  }
  // Cannot stop on an occupied tile (other than your own start).
  for (const [k, node] of [...seen]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) seen.delete(k);
  }
  return seen;
}

/** Tiles a unit could attack from (fx, fy): enemy positions within weapon range. */
export function targetsFrom(state, unit, fx, fy, rangeBonus = 0) {
  const [lo, hi] = [unit.range[0], unit.range[1] + rangeBonus];
  return state.units.filter((u) => {
    if (!u.alive || u.side === unit.side) return false;
    const d = dist(fx, fy, u.x, u.y);
    return d >= lo && d <= hi;
  });
}

export function isFlanked(state, target, attackerSide) {
  return state.units.some((u) => u.alive && u.side === attackerSide &&
    dist(u.x, u.y, target.x, target.y) === 1);
}

/** Expected damage / hit chance for an attack, shown in the preview panel. */
export function attackPreview(state, attacker, target, opts = {}) {
  const d = dist(attacker.x, attacker.y, target.x, target.y);
  const ranged = d > 1;
  const terr = terrainAt(state, target.x, target.y);
  const atkTerr = terrainAt(state, attacker.x, attacker.y);
  let acc = attacker.acc;
  if (ranged && atkTerr.high) acc += 10;
  if (ranged && !opts.ignoreCover) acc -= terr.cover;
  if (!ranged && !opts.ignoreCover) acc -= Math.floor(terr.cover / 2);
  if (attacker.cursed > 0) acc -= 25;
  acc = Math.max(5, Math.min(100, acc));
  const flank = isFlanked(state, target, attacker.side);
  let dmg = attacker.atk + (opts.bonusDmg ?? 0) + (flank ? 2 : 0);
  if (!opts.ignoreDef) dmg -= target.def + terr.def + (target.guard > 0 ? 4 : 0);
  dmg = Math.max(1, dmg);
  return { dmg, acc, flank, ranged, lethal: dmg >= target.hp };
}

function logEvent(state, events, text, tone = '') {
  state.log.push({ text, tone, round: state.round });
  if (state.log.length > 60) state.log.shift();
  events.push({ type: 'log', text, tone });
}

function hurt(state, events, unit, amount, source) {
  unit.hp -= amount;
  events.push({ type: 'damage', unitId: unit.id, x: unit.x, y: unit.y, amount, source });
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0;
    unit.alive = false;
    events.push({ type: 'death', unitId: unit.id, x: unit.x, y: unit.y });
    logEvent(state, events, `${unit.name} falls${unit.side === 'hero' ? ' — the lantern dims.' : ' to ash.'}`,
      unit.side === 'hero' ? 'bad' : 'good');
    if (unit.side === 'enemy') state.kills++; else state.heroesLost++;
  }
}

/** Move along a reachable path. Returns events; caller animates the path. */
export function doMove(state, unit, node) {
  const events = [{ type: 'move', unitId: unit.id, path: node.path }];
  unit.x = node.x; unit.y = node.y;
  return events;
}

/** Basic weapon attack. opts: {bonusDmg, ignoreCover, ignoreDef, label}. */
export function doAttack(state, attacker, target, opts = {}) {
  const events = [];
  const prev = attackPreview(state, attacker, target, opts);
  const label = opts.label ?? 'attacks';
  events.push({ type: 'attack', unitId: attacker.id, targetId: target.id, ranged: prev.ranged, kind: attacker.kind });
  if (!state.rng.chance(prev.acc / 100)) {
    events.push({ type: 'miss', unitId: target.id, x: target.x, y: target.y });
    logEvent(state, events, `${attacker.name} ${label} ${target.name} — miss! (${prev.acc}%)`);
    return events;
  }
  const crit = state.rng.chance(0.1);
  const dmg = Math.max(1, Math.round(prev.dmg * (crit ? 1.5 : 1)) + state.rng.int(3) - 1);
  logEvent(state, events,
    `${attacker.name} ${label} ${target.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}${prev.flank ? ' (flanked)' : ''}`,
    attacker.side === 'hero' ? 'good' : 'bad');
  hurt(state, events, target, dmg, 'attack');
  return events;
}

function igniteTile(state, events, x, y) {
  if (!inBounds(x, y)) return;
  const ch = state.grid[y][x];
  if (ch === '~' || ch === '=' || ch === 'S' || ch === 'e') return;
  state.grid[y][x] = 'e';
  state.burnAge[key(x, y)] = 2;
  events.push({ type: 'ignite', x, y });
}

/**
 * Use the unit's signature ability. target is {unit} or {x, y} depending on
 * the ability. Sets cooldown. Returns events.
 */
export function doAbility(state, unit, target) {
  const events = [];
  const ab = unit.ability;
  unit.cd = ab.cd;
  events.push({ type: 'ability', unitId: unit.id, ability: ab.id, x: unit.x, y: unit.y });
  switch (ab.id) {
    case 'shieldwall': {
      unit.guard = 2;
      for (const u of state.units) {
        if (u.alive && u.side === unit.side && dist(u.x, u.y, unit.x, unit.y) <= 1) u.guard = 2;
      }
      logEvent(state, events, `${unit.name} raises the Shield Wall (+4 DEF nearby).`, 'good');
      break;
    }
    case 'longshot':
      events.push(...doAttack(state, unit, target.unit, { bonusDmg: 4, ignoreCover: true, label: 'longshots' }));
      break;
    case 'ignite': {
      logEvent(state, events, `${unit.name} ignites the ground!`, 'good');
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        igniteTile(state, events, target.x + dx, target.y + dy);
      }
      const victim = unitAt(state, target.x, target.y);
      if (victim && victim.side !== unit.side) hurt(state, events, victim, 5, 'fire');
      break;
    }
    case 'mend': {
      const ally = target.unit;
      const healed = Math.min(12, ally.maxHp - ally.hp);
      ally.hp += healed;
      events.push({ type: 'heal', unitId: ally.id, x: ally.x, y: ally.y, amount: healed });
      logEvent(state, events, `${unit.name} mends ${ally.name} (+${healed} HP).`, 'good');
      break;
    }
    case 'backstab':
      events.push(...doAttack(state, unit, target.unit, { bonusDmg: 7, ignoreDef: true, label: 'backstabs' }));
      break;
    case 'snare': {
      const t = target.unit;
      t.rooted = true;
      logEvent(state, events, `${unit.name} roots ${t.name} in place!`, 'good');
      hurt(state, events, t, 4, 'roots');
      break;
    }
    case 'slam': {
      logEvent(state, events, `${unit.name} slams the ground!`, 'bad');
      for (const u of [...state.units]) {
        if (u.alive && u.side !== unit.side && dist(u.x, u.y, unit.x, unit.y) <= 1) {
          hurt(state, events, u, Math.max(1, unit.atk - 3 - u.def), 'slam');
        }
      }
      break;
    }
    case 'volley': {
      const t = target.unit;
      logEvent(state, events, `${unit.name} looses a cinder volley at ${t.name}!`, 'bad');
      events.push(...doAttack(state, unit, t, { bonusDmg: 2, label: 'volleys' }));
      igniteTile(state, events, t.x, t.y);
      break;
    }
    case 'curse': {
      const t = target.unit;
      t.cursed = 2;
      logEvent(state, events, `${unit.name} curses ${t.name} — their aim falters.`, 'bad');
      hurt(state, events, t, 3, 'curse');
      break;
    }
    case 'emberrain': {
      logEvent(state, events, `The Emberlord calls down Ember Rain!`, 'bad');
      const foes = heroes(state).filter((u) => u.alive);
      for (let i = 0; i < 4 && foes.length; i++) {
        const t = state.rng.pick(foes);
        igniteTile(state, events, t.x, t.y);
        igniteTile(state, events, t.x + state.rng.int(3) - 1, t.y + state.rng.int(3) - 1);
      }
      break;
    }
    default:
      // lunge / blink are movement abilities handled inside aiPlan.
      break;
  }
  return events;
}

/** Round-end ember phase: burn occupants, spread, burn out. */
export function emberPhase(state) {
  const events = [];
  const burning = Object.keys(state.burnAge);
  if (!burning.length) return events;
  for (const k of burning) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(state, x, y);
    if (occupant) {
      logEvent(state, events, `${occupant.name} burns on the embers (-3 HP).`, occupant.side === 'hero' ? 'bad' : 'good');
      hurt(state, events, occupant, 3, 'fire');
    }
  }
  const fresh = [];
  for (const k of burning) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const ch = state.grid[ny][nx];
      const terr = TERRAIN[ch];
      const p = ch === 'f' ? 0.55 : terr.flammable || ch === '.' ? 0.22 : 0;
      if (p > 0 && state.rng.chance(p)) fresh.push([nx, ny]);
    }
    state.burnAge[k]--;
    if (state.burnAge[k] <= 0) {
      delete state.burnAge[k];
      state.grid[y][x] = '.';
      events.push({ type: 'burnout', x, y });
    }
  }
  for (const [x, y] of fresh) igniteTile(state, events, x, y);
  if (fresh.length) logEvent(state, events, 'The ember-fire spreads across the isle…');
  return events;
}

/** Victory / defeat check. Returns 'victory' | 'defeat' | null. */
export function checkEnd(state) {
  if (state.over) return state.over;
  const hs = heroes(state).filter((u) => u.alive);
  const es = enemies(state).filter((u) => u.alive);
  if (!hs.length) state.over = 'defeat';
  else if (state.mission.objective === 'boss' && !es.some((u) => u.boss)) state.over = 'victory';
  else if (state.mission.objective === 'survive' && state.round > state.mission.surviveTurns) state.over = 'victory';
  else if (!es.length && state.mission.objective !== 'survive') state.over = 'victory';
  else if (state.mission.objective === 'seize') {
    const seized = hs.some((u) => state.grid[u.y][u.x] === 'S');
    if (seized && state.seizeHeld) state.over = 'victory';
  }
  return state.over;
}

/**
 * Advance to the next living unit. Handles round rollover (ember phase,
 * cooldowns). Returns {events, unit} — unit is null when the battle ended.
 */
export function advanceTurn(state) {
  const events = [];
  for (;;) {
    state.turnPos++;
    while (state.turnPos < state.queue.length) {
      const u = state.units.find((x) => x.id === state.queue[state.turnPos]);
      if (u && u.alive) return { events, unit: u };
      state.turnPos++;
    }
    // Round complete.
    events.push(...emberPhase(state));
    if (checkEnd(state)) return { events, unit: null };
    startRound(state);
    if (checkEnd(state)) return { events, unit: null };
    logEvent(state, events, `— Round ${state.round} —`);
    state.turnPos = -1;
  }
}

/** Called when a unit finishes its activation (seize bookkeeping). */
export function finishActivation(state, unit) {
  if (state.mission.objective === 'seize' && unit.side === 'hero' &&
      state.grid[unit.y][unit.x] === 'S') {
    state.seizeHeld = true;
    const events = [];
    logEvent(state, events, `${unit.name} holds the Lantern Shrine!`, 'good');
    checkEnd(state);
    return events;
  }
  return [];
}

// ---------------------------------------------------------------------------
// Enemy AI. Plans one activation: score every reachable tile × every target
// by expected damage, kill value, terrain safety and fire avoidance; use the
// signature ability when it clearly pays; skittish types retreat at low HP.
// ---------------------------------------------------------------------------

function tileSafety(state, unit, x, y) {
  const terr = terrainAt(state, x, y);
  let score = terr.cover * 0.06 + terr.def * 1.2 + (terr.high && unit.range[1] > 1 ? 2.5 : 0);
  if (terr.burning) score -= 9;
  // Standing next to a fire that may spread is mildly bad.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (inBounds(x + dx, y + dy) && state.grid[y + dy][x + dx] === 'e') score -= 1.2;
  }
  return score;
}

function dangerAt(state, unit, x, y) {
  let danger = 0;
  for (const foe of state.units) {
    if (!foe.alive || foe.side === unit.side) continue;
    const reach = foe.move + foe.range[1];
    if (dist(x, y, foe.x, foe.y) <= reach) danger += foe.atk * 0.35;
  }
  return danger;
}

export function aiPlan(state, unit) {
  const foes = state.units.filter((u) => u.alive && u.side !== unit.side);
  if (!foes.length) return { node: null, action: { type: 'wait' } };
  const skittish = unit.kind === 'cinder' || unit.kind === 'hexer';
  const hurtBad = unit.hp <= unit.maxHp * 0.35;
  const movePts = unit.rooted ? 0 : unit.move + (unit.kind === 'imp' && unit.cd === 0 ? 2 : 0);
  const tiles = [...reachable(state, unit, movePts).values()];

  let best = null;
  for (const node of tiles) {
    const safety = tileSafety(state, unit, node.x, node.y);
    const danger = dangerAt(state, unit, node.x, node.y);
    const nearest = Math.min(...foes.map((f) => dist(node.x, node.y, f.x, f.y)));
    // Baseline: advance toward the fight (or flee it, if skittish and hurt).
    let score = safety - danger * (skittish ? 0.55 : 0.22);
    score += (skittish && hurtBad) ? nearest * 1.6 : -nearest * 0.85;
    if (unit.range[1] > 1 && nearest === 1) score -= 4; // ranged units hate melee range
    let action = { type: 'wait' };

    const ghost = { ...unit, x: node.x, y: node.y };
    for (const target of targetsFrom(state, unit, node.x, node.y)) {
      const prev = attackPreview(state, ghost, target);
      let value = prev.dmg * (prev.acc / 100) * 2.2;
      if (prev.lethal) value += 26;
      value += (1 - target.hp / target.maxHp) * 7; // finish the wounded
      if (target.kind === 'cleric') value += 5;
      if (score + value > (best?.score ?? -Infinity)) {
        best = { score: score + value, node, action: { type: 'attack', targetId: target.id } };
      }
    }
    if (!best || score > best.score) best = { score, node, action };
  }

  // Ability overrides when they clearly pay off.
  if (unit.cd === 0) {
    if (unit.kind === 'brute') {
      const adjacent = foes.filter((f) => dist(f.x, f.y, best.node.x, best.node.y) <= 1);
      if (adjacent.length >= 2) best.action = { type: 'ability', target: {} };
    } else if (unit.kind === 'hexer') {
      const inRange = foes.filter((f) => dist(f.x, f.y, best.node.x, best.node.y) <= 3 && f.cursed === 0);
      const juicy = inRange.sort((a, b) => b.acc - a.acc)[0];
      if (juicy && juicy.acc >= 85) best.action = { type: 'ability', target: { unit: juicy } };
    } else if (unit.kind === 'cinder' && best.action.type === 'attack') {
      const t = state.units.find((u) => u.id === best.action.targetId);
      if (t && terrainAt(state, t.x, t.y).cover >= 25) {
        best.action = { type: 'ability', target: { unit: t } };
      }
    } else if (unit.kind === 'emberlord') {
      const clustered = foes.filter((f) =>
        foes.some((g) => g.id !== f.id && dist(f.x, f.y, g.x, g.y) <= 2)).length;
      if (clustered >= 3 || state.round % 3 === 0) {
        best.action = { type: 'ability', target: {} };
      }
    } else if (unit.kind === 'wraith' && best.action.type === 'wait') {
      // Blink behind the weakest reachable hero and strike.
      const prey = [...foes].sort((a, b) => a.hp - b.hp)[0];
      const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: prey.x + dx, y: prey.y + dy }))
        .filter((p) => inBounds(p.x, p.y) && terrainAt(state, p.x, p.y).passable && !unitAt(state, p.x, p.y));
      if (spots.length && dist(unit.x, unit.y, prey.x, prey.y) <= 7) {
        const spot = spots[0];
        best = {
          score: best.score, node: { x: spot.x, y: spot.y, cost: 0, path: [{ x: unit.x, y: unit.y }, spot] },
          action: { type: 'blink-attack', targetId: prey.id },
        };
        unit.cd = unit.ability.cd;
      }
    }
  }
  if (unit.kind === 'imp' && movePts > unit.move && best.node.cost > unit.move) {
    unit.cd = unit.ability.cd; // lunge spent
  }
  return best;
}

/** Execute an AI plan, returning events. */
export function aiExecute(state, unit, plan) {
  const events = [];
  if (plan.node && (plan.node.x !== unit.x || plan.node.y !== unit.y)) {
    events.push(...doMove(state, unit, plan.node));
  }
  const a = plan.action;
  if (a.type === 'attack' || a.type === 'blink-attack') {
    const target = state.units.find((u) => u.id === a.targetId);
    if (target && target.alive) {
      events.push(...doAttack(state, unit, target,
        a.type === 'blink-attack' ? { bonusDmg: 3, label: 'blinks in and strikes' } : {}));
    }
  } else if (a.type === 'ability') {
    events.push(...doAbility(state, unit, a.target));
  }
  unit.rooted = false;
  events.push(...finishActivation(state, unit));
  checkEnd(state);
  return events;
}

/** Score + stars for a finished mission. */
export function missionScore(state) {
  const heroesAlive = heroes(state).filter((u) => u.alive).length;
  const score = state.kills * 150 + heroesAlive * 200 +
    Math.max(0, (state.mission.par + 4 - state.round)) * 60 +
    (state.over === 'victory' ? 500 : 0);
  let stars = 0;
  if (state.over === 'victory') {
    stars = 1 + (state.heroesLost === 0 ? 1 : 0) + (state.round <= state.mission.par ? 1 : 0);
  }
  return { score, stars, heroesAlive };
}
