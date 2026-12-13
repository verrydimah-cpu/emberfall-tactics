// Emberfall Tactics — game shell: screens, input, animation queue and the
// glue between the pure engine (engine.js) and the canvas renderer.

import {
  createBattle, reachable, targetsFrom, attackPreview, doMove, doAttack,
  doAbility, advanceTurn, finishActivation, checkEnd, aiPlan, aiExecute,
  missionScore, unitAt, terrainAt, activeUnit, dist, key,
} from './engine.js';
import { COLS, ROWS, CLASSES, HEROES, MISSIONS, UPGRADES } from './data.js';
import * as R from './render.js';
import { ensureAudio, setMuted, isMuted, sfx, startAmbient } from './audio.js';
import { makeRng } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = R.W;
canvas.height = R.H;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shotName = params.get('shot');

const G = {
  screen: 'title',
  t: 0,
  frozen: false,
  helpOpen: false,
  progress: {
    stars: [0, 0, 0, 0, 0],
    heroes: HEROES.map(() => ({ level: 1, xp: 0, bonus: {} })),
    totalScore: 0,
  },
  campaignSel: 0,
  battle: null,
  phase: 'idle', // 'player' | 'anim' | 'over'
  moved: false,
  moveSnapshot: null,
  reach: null,
  mode: 'move', // 'move' | 'ability'
  hoverTile: null,
  cursorTile: null,
  panelUnitId: null,
  message: '',
  fx: { particles: [], floaters: [], projectiles: [] },
  anim: new Map(),
  tasks: [],
  endResult: null,
  levelUps: [],
  rng: makeRng(seed * 7919 + 13),
};

const active = () => (G.battle ? activeUnit(G.battle) : null);
const byId = (id) => G.battle?.units.find((u) => u.id === id) ?? null;
const liveScore = () => {
  if (!G.battle) return G.progress.totalScore;
  const alive = G.battle.units.filter((u) => u.side === 'hero' && u.alive).length;
  return G.progress.totalScore + G.battle.kills * 150 + alive * 40;
};

function say(msg) {
  G.message = msg;
  if (statusEl) statusEl.textContent = msg;
}

// ---------------------------------------------------------------------------
// Animation tasks: each is {dur, update(k), done()} run sequentially.
// Engine state is already final; tasks only move pixels, and HP changes are
// "refunded" until the hit lands so bars and deaths sync with the visuals.
// ---------------------------------------------------------------------------

function pushTask(dur, update, done) {
  G.tasks.push({ dur, t: 0, update, done });
}

function burst(x, y, colors, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    G.fx.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      t: 0, life: 0.45 + Math.random() * 0.4,
      color: colors[i % colors.length], size: 2 + Math.random() * 3,
    });
  }
}

function floater(x, y, text, color, big = false) {
  G.fx.floaters.push({ x, y, text, color, big, t: 0, life: 1.15 });
}

const FIRE = ['#ffb060', '#ff7a3c', '#ffd23c', '#e05252'];
const SPARK = ['#fff3c8', '#ffd23c', '#ffb060'];

/** Turn engine events into animation tasks, then call onDone. */
function presentEvents(events, onDone) {
  // Refund HP / deaths so they land with their visuals.
  for (const e of events) {
    if (e.type === 'damage') { const u = byId(e.unitId); if (u) u.hp += e.amount; }
    if (e.type === 'heal') { const u = byId(e.unitId); if (u) u.hp -= e.amount; }
    if (e.type === 'death') { const u = byId(e.unitId); if (u) u.alive = true; }
  }
  let pendingAttack = null;
  for (const e of events) {
    if (e.type === 'move') {
      const u = byId(e.unitId);
      const path = e.path;
      pushTask(Math.max(0.18, (path.length - 1) * 0.13), (k) => {
        const seg = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
        const local = k * (path.length - 1) - seg;
        const a = R.tileCenter(path[seg].x, path[seg].y);
        const b = R.tileCenter(path[seg + 1].x, path[seg + 1].y);
        G.anim.set(u.id, { x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local - Math.abs(Math.sin(local * Math.PI)) * 5 });
      }, () => G.anim.delete(u.id));
      // Footsteps along the way.
      for (let i = 1; i < path.length; i++) {
        pushTask(0.001, () => {}, () => sfx.step());
      }
    } else if (e.type === 'attack') {
      pendingAttack = e;
      const u = byId(e.unitId);
      const target = byId(e.targetId);
      const from = R.tileCenter(u.x, u.y);
      const to = R.tileCenter(target.x, target.y);
      if (e.ranged) {
        const kind = u.kind === 'archer' || u.kind === 'cinder' ? 'arrow'
          : u.kind === 'cleric' ? 'holy' : 'fire';
        const proj = { x: from.x, y: from.y - 34, tx: to.x, ty: to.y - 30, t: 0, kind };
        pushTask(0.42, (k) => { proj.t = k; if (k === 0) { G.fx.projectiles.push(proj); kind === 'arrow' ? sfx.bow() : sfx.fire(); } },
          () => { G.fx.projectiles = G.fx.projectiles.filter((p) => p !== proj); });
      } else {
        const dx = Math.sign(to.x - from.x) * 20;
        const dy = Math.sign(to.y - from.y) * 12;
        pushTask(0.34, (k) => {
          const lunge = Math.sin(k * Math.PI);
          G.anim.set(u.id, { x: from.x, y: from.y, lunge, lungeX: dx, lungeY: dy, weaponAngle: -0.35 - lunge * 1.5 });
          if (k === 0) sfx.swing();
        }, () => G.anim.delete(u.id));
      }
    } else if (e.type === 'damage') {
      const u = byId(e.unitId);
      const c = R.tileCenter(e.x, e.y);
      pushTask(0.3, (k) => {
        if (k === 0) {
          if (u) u.hp -= e.amount;
          const crit = e.amount >= 14;
          floater(c.x, c.y - 52, `-${e.amount}`, e.source === 'fire' ? '#ffb060' : '#ff6a5a', crit);
          burst(c.x, c.y - 26, e.source === 'fire' ? FIRE : SPARK, crit ? 22 : 13);
          G.anim.set(e.unitId, { x: c.x, y: c.y, flash: 1 });
          crit ? sfx.crit() : sfx.hit();
        }
        const a = G.anim.get(e.unitId);
        if (a) a.flash = 1 - k;
      }, () => G.anim.delete(e.unitId));
    } else if (e.type === 'miss') {
      const c = R.tileCenter(e.x, e.y);
      pushTask(0.3, (k) => { if (k === 0) { floater(c.x, c.y - 52, 'MISS', '#c9d4e8'); sfx.miss(); } });
    } else if (e.type === 'heal') {
      const u = byId(e.unitId);
      const c = R.tileCenter(e.x, e.y);
      pushTask(0.45, (k) => {
        if (k === 0) {
          if (u) u.hp += e.amount;
          floater(c.x, c.y - 52, `+${e.amount}`, '#9fe8a8', true);
          burst(c.x, c.y - 20, ['#9fe8a8', '#fff3c8', '#6fd67a'], 18, 80);
          sfx.heal();
        }
      });
    } else if (e.type === 'ignite') {
      const c = R.tileCenter(e.x, e.y);
      pushTask(0.12, (k) => {
        if (k === 0) { burst(c.x, c.y + 8, FIRE, 14, 95); sfx.fire(); }
      });
    } else if (e.type === 'ability') {
      const u = byId(e.unitId);
      const c = R.tileCenter(e.x, e.y);
      pushTask(0.35, (k) => {
        if (k === 0) {
          burst(c.x, c.y - 30, SPARK, 16, 100);
          if (e.ability === 'shieldwall') sfx.shield();
          else if (e.ability === 'snare') sfx.snare();
          else if (e.ability === 'ignite' || e.ability === 'emberrain') sfx.fire();
          else sfx.select();
          if (u) floater(c.x, c.y - 66, u.ability.name.toUpperCase(), '#e8b64c');
        }
      });
    } else if (e.type === 'death') {
      const u = byId(e.unitId);
      const c = R.tileCenter(e.x, e.y);
      pushTask(0.5, (k) => {
        if (k === 0) { burst(c.x, c.y - 24, u?.side === 'hero' ? SPARK : FIRE, 26, 150); sfx.death(); }
        G.anim.set(e.unitId, { x: c.x, y: c.y + k * 10, flash: 1 - k, hideHud: true });
      }, () => { if (u) u.alive = false; G.anim.delete(e.unitId); });
    }
  }
  void pendingAttack;
  pushTask(0.05, () => {}, onDone);
}

function runTasks(dt) {
  if (!G.tasks.length) return;
  const task = G.tasks[0];
  task.t += dt;
  const k = Math.min(1, task.t / task.dur);
  task.update(k);
  if (k >= 1) {
    G.tasks.shift();
    task.done?.();
  }
}

// ---------------------------------------------------------------------------
// Battle flow
// ---------------------------------------------------------------------------

function startBattle(missionIndex, battleSeed = seed) {
  G.battle = createBattle(missionIndex, G.progress.heroes, battleSeed * 31 + missionIndex * 101);
  G.screen = 'battle';
  G.endResult = null;
  G.battle.log.push({ text: MISSIONS[missionIndex].brief, tone: '', round: 1 });
  say(`${MISSIONS[missionIndex].name} — ${MISSIONS[missionIndex].brief}`);
  beginActivation();
}

function refreshReach() {
  const u = active();
  G.reach = u && u.side === 'hero' && !G.moved && !u.rooted
    ? reachable(G.battle, u)
    : new Map();
}

function beginActivation() {
  const state = G.battle;
  if (checkEnd(state)) return endBattle();
  const u = active();
  if (!u) return endBattle();
  G.moved = false;
  G.moveSnapshot = null;
  G.mode = 'move';
  G.panelUnitId = u.id;
  G.cursorTile = { x: u.x, y: u.y };
  if (u.side === 'hero') {
    G.phase = 'player';
    refreshReach();
    say(`${u.name} the ${CLASSES[u.kind].name} — move, then attack or use ${u.ability.name}.`);
    sfx.turn();
  } else {
    G.phase = 'anim';
    G.reach = new Map();
    say(`${u.name} acts…`);
    const plan = aiPlan(state, u);
    const events = aiExecute(state, u, plan);
    presentEvents(events, () => advance());
  }
}

function advance() {
  if (checkEnd(G.battle)) return endBattle();
  const { events, unit } = advanceTurn(G.battle);
  if (events.length) {
    G.phase = 'anim';
    presentEvents(events, () => (unit ? beginActivation() : endBattle()));
  } else if (unit) beginActivation();
  else endBattle();
}

function finishHeroActivation() {
  const u = active();
  const events = finishActivation(G.battle, u);
  G.phase = 'anim';
  if (events.length) presentEvents(events, () => advance());
  else advance();
}

function endBattle() {
  G.phase = 'over';
  G.endResult = missionScore(G.battle);
  if (G.battle.over === 'victory') sfx.victory(); else sfx.defeat();
  say(G.battle.over === 'victory' ? 'Victory! The lantern burns again.' : 'Defeat — the lanterns go dark.');
}

/** Award XP, queue level-ups, record stars; called from the end overlay. */
function settleBattle() {
  const state = G.battle;
  const idx = state.missionIndex;
  if (state.over === 'victory') {
    G.progress.stars[idx] = Math.max(G.progress.stars[idx], G.endResult.stars);
    G.progress.totalScore += G.endResult.score;
    state.units.filter((u) => u.side === 'hero').forEach((u, i) => {
      const p = G.progress.heroes[i];
      p.xp += (u.alive ? 34 : 12) + state.kills * 4;
      while (p.xp >= 100) {
        p.xp -= 100;
        const choices = [];
        const pool = [...UPGRADES];
        for (let c = 0; c < 3; c++) choices.push(pool.splice(G.rng.int(pool.length), 1)[0]);
        G.levelUps.push({ heroIndex: i, choices });
      }
    });
  }
  G.battle = null;
  G.screen = 'campaign';
  G.campaignSel = Math.min(4, idx + (state.over === 'victory' ? 1 : 0));
  if (G.levelUps.length) sfx.levelup();
}

// ---------------------------------------------------------------------------
// Targeting + player actions
// ---------------------------------------------------------------------------

function abilityTargets(u) {
  const state = G.battle;
  const ab = u.ability;
  if (ab.target === 'enemy') {
    return state.units.filter((t) => {
      if (!t.alive || t.side === u.side) return false;
      const d = dist(u.x, u.y, t.x, t.y);
      if (ab.id === 'longshot') return d >= u.range[0] && d <= u.range[1] + ab.rangeBonus;
      if (ab.id === 'backstab') return d === 1 && state.units.some((a) =>
        a.alive && a.side === 'hero' && a.id !== u.id && dist(a.x, a.y, t.x, t.y) === 1);
      if (ab.id === 'snare') return d <= ab.range;
      return d <= (ab.range ?? 1);
    });
  }
  if (ab.target === 'ally') {
    return state.units.filter((t) => t.alive && t.side === u.side &&
      dist(u.x, u.y, t.x, t.y) <= ab.range && t.hp < t.maxHp);
  }
  return [];
}

function currentTargetIds() {
  const u = active();
  if (!u || u.side !== 'hero' || G.phase !== 'player') return new Set();
  if (G.mode === 'ability') {
    return new Set(abilityTargets(u).filter((t) => t.side !== u.side).map((t) => t.id));
  }
  return new Set(targetsFrom(G.battle, u, u.x, u.y).map((t) => t.id));
}

function currentAllyIds() {
  const u = active();
  if (!u || G.mode !== 'ability' || u.ability.target !== 'ally') return new Set();
  return new Set(abilityTargets(u).map((t) => t.id));
}

function aoePreview() {
  const u = active();
  if (!u || G.mode !== 'ability' || u.ability.target !== 'tile' || !G.hoverTile) return null;
  const { x, y } = G.hoverTile;
  if (dist(u.x, u.y, x, y) > u.ability.range) return null;
  return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS);
}

function previewFor(hoverUnit) {
  const u = active();
  if (!u || !hoverUnit || hoverUnit.side === u.side || G.phase !== 'player') return null;
  const opts = {};
  let note = '';
  if (G.mode === 'ability') {
    if (!abilityTargets(u).includes(hoverUnit)) return null;
    if (u.ability.id === 'longshot') { opts.bonusDmg = 4; opts.ignoreCover = true; note = 'Longshot'; }
    if (u.ability.id === 'backstab') { opts.bonusDmg = 7; opts.ignoreDef = true; note = 'Backstab'; }
    if (u.ability.id === 'snare') {
      return { targetName: hoverUnit.name, dmg: 4, acc: 100, flank: false, lethal: hoverUnit.hp <= 4,
        note: 'roots target', targetHp: hoverUnit.hp, targetMaxHp: hoverUnit.maxHp };
    }
  } else if (!targetsFrom(G.battle, u, u.x, u.y).includes(hoverUnit)) return null;
  const p = attackPreview(G.battle, u, hoverUnit, opts);
  return { ...p, note, targetName: hoverUnit.name, targetHp: hoverUnit.hp, targetMaxHp: hoverUnit.maxHp };
}

function playerAction(events) {
  G.phase = 'anim';
  G.reach = new Map();
  presentEvents(events, () => finishHeroActivation());
}

function clickTile(x, y) {
  const state = G.battle;
  const u = active();
  if (!u || u.side !== 'hero' || G.phase !== 'player') return;
  const clicked = unitAt(state, x, y);
  if (clicked) G.panelUnitId = clicked.id;

  if (G.mode === 'ability') {
    const ab = u.ability;
    if (ab.target === 'tile' && dist(u.x, u.y, x, y) <= ab.range && terrainAt(state, x, y).passable) {
      return playerAction(doAbility(state, u, { x, y }));
    }
    if (clicked && abilityTargets(u).includes(clicked)) {
      return playerAction(doAbility(state, u, { unit: clicked }));
    }
    G.mode = 'move';
    say(`${u.name} — move, then attack or use ${u.ability.name}.`);
    return;
  }

  // Attack a bracketed foe.
  if (clicked && clicked.side !== u.side &&
      targetsFrom(state, u, u.x, u.y).includes(clicked)) {
    return playerAction(doAttack(state, u, clicked));
  }
  // Move to a blue tile.
  const node = G.reach.get(key(x, y));
  if (node && node.cost > 0 && !G.moved) {
    G.moveSnapshot = { x: u.x, y: u.y };
    G.moved = true;
    G.phase = 'anim';
    const events = doMove(state, u, node);
    presentEvents(events, () => {
      G.phase = 'player';
      G.reach = new Map();
      const targets = targetsFrom(state, u, u.x, u.y);
      say(targets.length
        ? `${u.name} moved — click a bracketed foe to attack, or Wait.`
        : `${u.name} moved — no foe in range. Use ${u.ability.name} or Wait.`);
    });
    return;
  }
  if (clicked && clicked.id !== u.id) {
    say(`${clicked.name} — ${clicked.title}, HP ${clicked.hp}/${clicked.maxHp}.`);
  }
}

function pressAbility() {
  const u = active();
  if (!u || u.side !== 'hero' || G.phase !== 'player' || u.cd > 0) return;
  if (u.ability.target === 'self') {
    return playerAction(doAbility(G.battle, u, {}));
  }
  G.mode = G.mode === 'ability' ? 'move' : 'ability';
  sfx.select();
  say(G.mode === 'ability'
    ? `${u.ability.name}: ${u.ability.desc}`
    : `${u.name} — move, then attack or use ${u.ability.name}.`);
}

function pressUndo() {
  const u = active();
  if (!u || !G.moved || !G.moveSnapshot || G.phase !== 'player') return;
  u.x = G.moveSnapshot.x;
  u.y = G.moveSnapshot.y;
  G.moved = false;
  G.moveSnapshot = null;
  G.mode = 'move';
  refreshReach();
  sfx.ui();
  say(`${u.name} steps back. Choose another path.`);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const inRect = (mx, my, r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (R.W / rect.width),
    y: (evt.clientY - rect.top) * (R.H / rect.height),
  };
}

function tileAtPos(mx, my) {
  const x = Math.floor((mx - R.BOARD_X) / R.TILE);
  const y = Math.floor((my - R.BOARD_Y) / R.TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('pointermove', (evt) => {
  const { x, y } = canvasPos(evt);
  G.hoverTile = G.screen === 'battle' ? tileAtPos(x, y) : null;
  if (G.hoverTile && G.battle) {
    const u = unitAt(G.battle, G.hoverTile.x, G.hoverTile.y);
    if (u && G.phase === 'player') G.panelUnitId = u.id;
  }
});

canvas.addEventListener('pointerdown', (evt) => {
  ensureAudio();
  startAmbient();
  const { x, y } = canvasPos(evt);
  if (G.helpOpen) { G.helpOpen = false; return; }
  if (inRect(x, y, R.BTN.mute) && G.screen === 'battle') {
    setMuted(!isMuted());
    return;
  }
  if (inRect(x, y, R.BTN.help) && G.screen === 'battle') { G.helpOpen = true; return; }

  if (G.screen === 'title') {
    G.screen = 'campaign';
    sfx.select();
    return;
  }
  if (G.screen === 'campaign') {
    if (G.levelUps.length) {
      const idx = R.UPGRADE_CARDS.findIndex((c) => inRect(x, y, c));
      if (idx >= 0) chooseUpgrade(idx);
      return;
    }
    R.CAMPAIGN_NODES.forEach((n, i) => {
      if (Math.hypot(x - n.x, y - n.y) < 80) { G.campaignSel = i; sfx.ui(); }
    });
    const unlocked = G.campaignSel === 0 || G.progress.stars[G.campaignSel - 1] > 0;
    if (inRect(x, y, R.BEGIN_BTN) && unlocked) startBattle(G.campaignSel);
    return;
  }
  if (G.screen === 'battle') {
    if (G.phase === 'over') {
      if (inRect(x, y, R.OVERLAY_BTN)) settleBattle();
      return;
    }
    if (G.phase !== 'player') return;
    if (inRect(x, y, R.BTN.ability)) return pressAbility();
    if (inRect(x, y, R.BTN.attack)) {
      G.mode = 'move';
      const u = active();
      const targets = targetsFrom(G.battle, u, u.x, u.y);
      say(targets.length ? 'Choose a bracketed foe to attack.' : 'No foe in weapon range — move closer first.');
      sfx.ui();
      return;
    }
    if (inRect(x, y, R.BTN.wait) || inRect(x, y, R.BTN.endTurn)) return finishHeroActivation();
    if (inRect(x, y, R.BTN.undo)) return pressUndo();
    const tile = tileAtPos(x, y);
    if (tile) { G.cursorTile = tile; clickTile(tile.x, tile.y); }
  }
});

function chooseUpgrade(idx) {
  const pending = G.levelUps[0];
  if (!pending) return;
  const choice = pending.choices[idx];
  const p = G.progress.heroes[pending.heroIndex];
  p.level++;
  p.bonus[choice.id] = (p.bonus[choice.id] ?? 0) + { atk: 2, hp: 6, move: 1, def: 2, acc: 8 }[choice.id];
  G.levelUps.shift();
  sfx.levelup();
}

window.addEventListener('keydown', (evt) => {
  ensureAudio();
  const k = evt.key.toLowerCase();
  if (k === 'm') { setMuted(!isMuted()); return; }
  if (k === 'h') { G.helpOpen = !G.helpOpen; return; }
  if (G.helpOpen && (k === 'escape' || k === 'enter')) { G.helpOpen = false; return; }
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { G.screen = 'campaign'; return; }
  if (G.screen === 'campaign') {
    if (G.levelUps.length && ['1', '2', '3'].includes(k)) chooseUpgrade(Number(k) - 1);
    else if (k === 'enter') {
      const unlocked = G.campaignSel === 0 || G.progress.stars[G.campaignSel - 1] > 0;
      if (unlocked) startBattle(G.campaignSel);
    } else if (k === 'arrowleft' || k === 'a') G.campaignSel = Math.max(0, G.campaignSel - 1);
    else if (k === 'arrowright' || k === 'd') G.campaignSel = Math.min(4, G.campaignSel + 1);
    return;
  }
  if (G.screen !== 'battle') return;
  if (G.phase === 'over' && k === 'enter') { settleBattle(); return; }
  if (G.phase !== 'player') return;
  const u = active();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    evt.preventDefault();
    const [dx, dy] = moves[k];
    G.cursorTile = {
      x: Math.max(0, Math.min(COLS - 1, (G.cursorTile?.x ?? u.x) + dx)),
      y: Math.max(0, Math.min(ROWS - 1, (G.cursorTile?.y ?? u.y) + dy)),
    };
    G.hoverTile = G.cursorTile;
    const hovered = unitAt(G.battle, G.cursorTile.x, G.cursorTile.y);
    if (hovered) G.panelUnitId = hovered.id;
  } else if (k === 'enter') {
    if (G.cursorTile) clickTile(G.cursorTile.x, G.cursorTile.y);
  } else if (k === 'tab') {
    evt.preventDefault();
    const heroesAlive = G.battle.units.filter((x) => x.side === 'hero' && x.alive);
    const cur = heroesAlive.findIndex((x) => x.id === G.panelUnitId);
    const next = heroesAlive[(cur + 1) % heroesAlive.length];
    G.panelUnitId = next.id;
    G.cursorTile = { x: next.x, y: next.y };
    G.hoverTile = G.cursorTile;
    sfx.ui();
  } else if (k === ' ') {
    evt.preventDefault();
    finishHeroActivation();
  } else if (k === 'escape') {
    if (G.mode === 'ability') { G.mode = 'move'; say(`${u.name} — move, then attack.`); }
    else pressUndo();
  } else if (k === 'q') pressAbility();
});

// ---------------------------------------------------------------------------
// View + render loop
// ---------------------------------------------------------------------------

function heroPreviewUnits() {
  // Lightweight stand-ins for title/campaign portraits.
  return HEROES.map((h, i) => {
    const c = CLASSES[h.cls];
    return {
      id: 900 + i, side: 'hero', kind: h.cls, name: h.name, icon: c.icon,
      color: c.color, cloth: c.cloth, skin: c.skin, hair: c.hair,
      level: G.progress.heroes[i].level, boss: false,
    };
  });
}

function buildView() {
  const state = G.battle;
  const u = active();
  const panelUnit = byId(G.panelUnitId) ?? u;
  const hoverUnit = G.hoverTile && state ? unitAt(state, G.hoverTile.x, G.hoverTile.y) : null;
  const preview = hoverUnit ? previewFor(hoverUnit) : null;
  const playerTurn = G.phase === 'player' && u?.side === 'hero';
  const pathNode = G.hoverTile && G.reach?.get(key(G.hoverTile.x, G.hoverTile.y));
  return {
    state, t: G.t, score: liveScore(), muted: isMuted(),
    activeUnit: u, panelUnit, preview,
    reachable: playerTurn && G.mode === 'move' ? G.reach : null,
    targetIds: currentTargetIds(),
    allyIds: currentAllyIds(),
    aoeTiles: aoePreview(),
    pathPreview: pathNode && pathNode.cost > 0 ? pathNode.path : null,
    hoverTile: G.hoverTile, cursorTile: G.cursorTile,
    fx: G.fx, anim: G.anim, message: G.message,
    abilityInfo: G.mode === 'ability' && !preview,
    hint: playerTurn
      ? (G.mode === 'ability' ? u.ability.desc
        : `${CLASSES[u.kind].blurb} Ability: ${u.ability.name} — ${u.ability.desc}`)
      : panelUnit && panelUnit.side === 'enemy'
        ? `${panelUnit.name}: ${panelUnit.title}. Watch its range and the fire.`
        : '',
    buttons: {
      attack: { enabled: playerTurn && targetsFrom(state, u, u.x, u.y).length > 0 },
      ability: { enabled: playerTurn && u.cd === 0, active: G.mode === 'ability' },
      wait: { enabled: playerTurn },
      undo: { enabled: playerTurn && G.moved },
      endTurn: { enabled: playerTurn },
    },
    endTurnLabel: playerTurn ? `End ${u.name}’s Turn  (Space)` : 'Enemy is acting…',
    heroes: heroPreviewUnits(),
    progress: G.progress,
    selected: G.campaignSel,
    result: G.endResult,
  };
}

let emberTimer = 0;
function spawnAmbientEmbers(dt) {
  if (!G.battle || G.screen !== 'battle') return;
  emberTimer -= dt;
  if (emberTimer > 0) return;
  emberTimer = 0.09;
  for (const k of Object.keys(G.battle.burnAge)) {
    const [x, y] = k.split(',').map(Number);
    const c = R.tileCenter(x, y);
    G.fx.particles.push({
      x: c.x + (Math.random() - 0.5) * 34, y: c.y + 14,
      vx: (Math.random() - 0.5) * 16, vy: -34 - Math.random() * 30,
      t: 0, life: 0.9 + Math.random() * 0.7,
      color: FIRE[Math.floor(Math.random() * FIRE.length)], size: 1.6 + Math.random() * 2,
    });
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = G.frozen ? 0 : Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  G.t += dt;
  runTasks(dt);
  spawnAmbientEmbers(dt);
  for (const p of G.fx.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt;
  }
  G.fx.particles = G.fx.particles.filter((p) => p.t < p.life);
  for (const f of G.fx.floaters) f.t += dt;
  G.fx.floaters = G.fx.floaters.filter((f) => f.t < f.life);

  R.drawSky(ctx, G.t);
  if (G.screen === 'title') {
    R.drawTitle(ctx, { t: G.t, heroes: heroPreviewUnits() });
  } else if (G.screen === 'campaign') {
    const view = { t: G.t, progress: G.progress, selected: G.campaignSel, heroes: heroPreviewUnits() };
    R.drawCampaign(ctx, view);
    if (G.levelUps.length) {
      const pending = G.levelUps[0];
      R.drawLevelUp(ctx, {
        t: G.t,
        hero: { ...heroPreviewUnits()[pending.heroIndex], level: G.progress.heroes[pending.heroIndex].level },
        choices: pending.choices,
      });
    }
  } else if (G.screen === 'battle' && G.battle) {
    const view = buildView();
    R.drawTopBar(ctx, view);
    R.drawTurnOrder(ctx, view);
    R.drawBoard(ctx, view);
    R.drawSidePanel(ctx, view);
    R.drawHintBar(ctx, view);
    if (G.phase === 'over') R.drawEndOverlay(ctx, view);
  }
  if (G.helpOpen) R.drawHelp(ctx, { t: G.t });
}

if (shotName) {
  // Staging hook for screenshots: create the battle without starting turns,
  // so shots.js can pose a deterministic mid-battle frame.
  const newBattle = (missionIndex, battleSeed = seed) => {
    G.battle = createBattle(missionIndex, G.progress.heroes, battleSeed * 31 + missionIndex * 101);
    G.screen = 'battle';
    return G.battle;
  };
  stageShot(shotName, G, { startBattle, newBattle, refreshReach, say, active, byId });
} else {
  say('Emberfall Tactics — click to begin.');
}
requestAnimationFrame(frame);
