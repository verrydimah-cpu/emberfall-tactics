// Deterministic screenshot scenes behind ?shot=cover|battle|ability|campaign.
// Each poses a real battle state (positions, HP, initiative queue, log,
// selection, hover preview, frozen effects) so the frame is exactly what a
// player would see mid-game, identical for a given seed.

import { reachable } from './engine.js';
import { tileCenter } from './render.js';

function place(state, name, x, y, hp) {
  const u = state.units.find((unit) => unit.name === name && !unit._placed);
  u._placed = true;
  u.x = x; u.y = y;
  if (hp != null) u.hp = hp;
  return u;
}

function setQueue(state, names) {
  const used = new Set();
  state.queue = names.map((name) => {
    const u = state.units.find((unit) => unit.name === name && !used.has(unit.id));
    used.add(u.id);
    return u.id;
  });
  // Append anyone not named, in speed order.
  for (const u of [...state.units].sort((a, b) => b.speed - a.speed)) {
    if (!used.has(u.id)) state.queue.push(u.id);
  }
  state.turnPos = 0;
}

function setLog(state, lines) {
  state.log = lines.map(([text, tone]) => ({ text, tone: tone ?? '', round: state.round }));
}

function emberParticles(G, state) {
  for (const k of Object.keys(state.burnAge)) {
    const [x, y] = k.split(',').map(Number);
    const c = tileCenter(x, y);
    for (let i = 0; i < 5; i++) {
      G.fx.particles.push({
        x: c.x + (i - 2) * 8, y: c.y + 10 - i * 7,
        vx: 0, vy: -30, t: 0.15 + i * 0.08, life: 1.1,
        color: ['#ffb060', '#ff7a3c', '#ffd23c'][i % 3], size: 2 + (i % 3),
      });
    }
  }
}

function pose(G, helpers, state, { activeName, hover, message, mode = 'move' }) {
  const u = state.units.find((unit) => unit.name === activeName);
  G.phase = 'player';
  G.mode = mode;
  G.moved = false;
  G.panelUnitId = u.id;
  G.cursorTile = { x: u.x, y: u.y };
  G.hoverTile = hover;
  G.reach = reachable(state, u);
  helpers.say(message);
}

export function stageShot(name, G, helpers) {
  G.frozen = true;
  G.t = 2.35;
  G.tasks = [];
  G.fx = { particles: [], floaters: [], projectiles: [] };
  G.anim = new Map();

  if (name === 'campaign') {
    G.screen = 'campaign';
    G.progress.stars = [3, 2, 0, 0, 0];
    G.progress.totalScore = 2850;
    const levels = [[2, 40], [2, 65], [1, 80], [2, 20], [3, 10], [1, 55]];
    G.progress.heroes.forEach((p, i) => { p.level = levels[i][0]; p.xp = levels[i][1]; });
    G.campaignSel = 2;
    return;
  }

  if (name === 'ability') {
    const state = helpers.newBattle(2);
    state.round = 3;
    place(state, 'Bramka', 5, 6, 26).guard = 2;
    place(state, 'Sylvi', 4, 4, 20);
    place(state, 'Ignis', 6, 5, 17);
    place(state, 'Odile', 5, 8, 21);
    place(state, 'Vex', 7, 8, 19);
    place(state, 'Thorne', 6, 7, 25);
    place(state, 'Smoke Wraith', 8, 3, 14);
    place(state, 'Ash Imp', 9, 5, 14);
    place(state, 'Ash Hexer', 11, 2, 17);
    place(state, 'Cinder Archer', 12, 8, 16);
    place(state, 'Ash Imp', 7, 7, 11);
    place(state, 'Cinder Brute', 10, 6, 34);
    setQueue(state, ['Ignis', 'Smoke Wraith', 'Vex', 'Ash Imp', 'Sylvi', 'Ash Hexer',
      'Thorne', 'Cinder Archer', 'Odile', 'Bramka', 'Cinder Brute']);
    setLog(state, [
      ['— Round 3 —'],
      ['Smoke Wraith blinks in and strikes Odile for 6', 'bad'],
      ['Bramka raises the Shield Wall (+4 DEF nearby).', 'good'],
      ['Thorne roots Cinder Brute in place!', 'good'],
      ['Sylvi longshots Ash Imp for 11', 'good'],
      ['The ember-fire spreads across the isle…'],
    ]);
    emberParticles(G, state);
    pose(G, helpers, state, {
      activeName: 'Ignis', hover: { x: 9, y: 5 }, mode: 'ability',
      message: 'Ignite: set a cross of tiles ablaze — the brute holds the shrine!',
    });
    return;
  }

  if (name === 'battle') {
    const state = helpers.newBattle(4);
    state.round = 5;
    state.kills = 2;
    place(state, 'Bramka', 5, 4, 21).guard = 2;
    place(state, 'Sylvi', 4, 6, 16);
    place(state, 'Ignis', 8, 6, 13);
    place(state, 'Odile', 6, 7, 18);
    place(state, 'Vex', 6, 3, 15);
    place(state, 'Thorne', 7, 5, 22);
    place(state, 'The Emberlord', 6, 2, 41);
    place(state, 'Ash Hexer', 4, 2, 12);
    place(state, 'Ash Hexer', 9, 2, 17);
    place(state, 'Cinder Brute', 5, 3, 27);
    place(state, 'Cinder Brute', 8, 3, 38);
    place(state, 'Smoke Wraith', 3, 5, 9);
    place(state, 'Smoke Wraith', 10, 5, 18);
    setQueue(state, ['Sylvi', 'Smoke Wraith', 'Vex', 'The Emberlord', 'Thorne',
      'Ash Hexer', 'Ignis', 'Odile', 'Bramka', 'Cinder Brute']);
    setLog(state, [
      ['— Round 5 —'],
      ['The Emberlord calls down Ember Rain!', 'bad'],
      ['Vex backstabs The Emberlord for 13 — CRITICAL!', 'good'],
      ['Cinder Brute slams the ground!', 'bad'],
      ['Odile mends Bramka (+12 HP).', 'good'],
      ['Ignis ignites the ground!', 'good'],
    ]);
    emberParticles(G, state);
    const from = tileCenter(4, 6);
    const to = tileCenter(3, 5);
    G.fx.projectiles.push({ x: from.x, y: from.y - 34, tx: to.x, ty: to.y - 30, t: 0.55, kind: 'arrow' });
    const wraith = tileCenter(3, 5);
    G.fx.floaters.push({ x: wraith.x, y: wraith.y - 52, text: '-9', color: '#ff6a5a', big: true, t: 0.25, life: 1.15 });
    const boss = tileCenter(6, 2);
    G.fx.floaters.push({ x: boss.x, y: boss.y - 78, text: 'FLANKED', color: '#e8b64c', big: false, t: 0.3, life: 1.15 });
    pose(G, helpers, state, {
      activeName: 'Sylvi', hover: { x: 5, y: 3 },
      message: 'Sylvi looses an arrow — the Emberlord is flanked!',
    });
    return;
  }

  // cover: Emberwood mid-battle, archer choosing a target.
  const state = helpers.newBattle(3);
  state.round = 4;
  state.kills = 1;
  place(state, 'Bramka', 5, 6, 24).guard = 2;
  place(state, 'Sylvi', 5, 5, 17);
  place(state, 'Ignis', 3, 7, 15);
  place(state, 'Odile', 4, 8, 21);
  place(state, 'Vex', 7, 6, 20);
  place(state, 'Thorne', 6, 7, 23);
  place(state, 'Smoke Wraith', 10, 3, 12);
  place(state, 'Ash Hexer', 11, 5, 17);
  place(state, 'Cinder Brute', 9, 7, 30).rooted = true;
  place(state, 'Cinder Archer', 12, 2, 16);
  place(state, 'Ash Imp', 8, 4, 9);
  place(state, 'Ash Imp', 9, 6, 14);
  place(state, 'Smoke Wraith', 11, 8, 18);
  setQueue(state, ['Sylvi', 'Smoke Wraith', 'Vex', 'Ash Imp', 'Ignis', 'Ash Hexer',
    'Thorne', 'Cinder Archer', 'Odile', 'Bramka', 'Cinder Brute']);
  setLog(state, [
    ['— Round 4 —'],
    ['Ignis ignites the ground!', 'good'],
    ['Ash Imp burns on the embers (-3 HP).', 'good'],
    ['Bramka raises the Shield Wall (+4 DEF nearby).', 'good'],
    ['Thorne roots Cinder Brute in place!', 'good'],
    ['Cinder Archer volleys Vex for 5', 'bad'],
    ['The ember-fire spreads across the isle…'],
  ]);
  emberParticles(G, state);
  const imp = tileCenter(8, 4);
  G.fx.floaters.push({ x: imp.x, y: imp.y - 52, text: '-3', color: '#ffb060', big: false, t: 0.3, life: 1.15 });
  pose(G, helpers, state, {
    activeName: 'Sylvi', hover: { x: 8, y: 4 },
    message: 'Sylvi the Dusk Archer — move, then attack or use Longshot.',
  });
}
