// Static game data: terrain, the six lantern-knight classes, the ash-born
// enemy roster and the five campaign missions of the Ashen Isles.

export const COLS = 14;
export const ROWS = 10;

// Terrain: move cost to enter, cover = accuracy penalty for attackers
// shooting/meleeing a unit standing here, defBonus added to defender.
export const TERRAIN = {
  '.': { name: 'Ashen Grass', cost: 1, cover: 0, def: 0, passable: true },
  f: { name: 'Emberwood', cost: 2, cover: 25, def: 1, passable: true, flammable: true },
  '^': { name: 'High Ground', cost: 2, cover: 10, def: 1, passable: true, high: true },
  '~': { name: 'Cloudsea', cost: 99, cover: 0, def: 0, passable: false },
  R: { name: 'Ruins', cost: 2, cover: 35, def: 2, passable: true },
  e: { name: 'Burning Ember', cost: 1, cover: 0, def: 0, passable: true, burning: true },
  S: { name: 'Lantern Shrine', cost: 1, cover: 10, def: 1, passable: true, shrine: true },
  '=': { name: 'Rope Bridge', cost: 1, cover: 0, def: 0, passable: true, bridge: true },
};

export const CLASSES = {
  knight: {
    name: 'Knight', title: 'Lantern Knight', icon: 'shield',
    hp: 30, atk: 9, def: 5, move: 4, range: [1, 1], speed: 6, acc: 90,
    color: '#e8b64c', cloth: '#7a4a21', skin: '#f0c297', hair: '#4a3220',
    ability: { id: 'shieldwall', name: 'Shield Wall', cd: 3, target: 'self',
      desc: 'Raise the lantern-shield: +4 DEF to you and adjacent allies for 2 rounds.' },
    blurb: 'Front-line wall. Slow, near-unbreakable, guards whoever stands beside her.',
  },
  archer: {
    name: 'Archer', title: 'Dusk Archer', icon: 'bow',
    hp: 20, atk: 8, def: 2, move: 5, range: [2, 4], speed: 9, acc: 85,
    color: '#7fc46a', cloth: '#33512e', skin: '#e8b088', hair: '#2c2118',
    ability: { id: 'longshot', name: 'Longshot', cd: 3, target: 'enemy', rangeBonus: 3,
      desc: 'A drawn-to-the-ear shot at +3 range, +4 damage, ignores cover.' },
    blurb: 'Kills from the treeline. Deadly on high ground, fragile up close.',
  },
  pyromancer: {
    name: 'Pyromancer', title: 'Ember Pyromancer', icon: 'flame',
    hp: 19, atk: 10, def: 1, move: 4, range: [1, 3], speed: 7, acc: 85,
    color: '#ff7a3c', cloth: '#6e2418', skin: '#d99a6c', hair: '#b33a1e',
    ability: { id: 'ignite', name: 'Ignite', cd: 3, target: 'tile', range: 4,
      desc: 'Set a cross of tiles ablaze. Burning ground spreads and wounds anyone standing in it.' },
    blurb: 'Fights with the island itself: every fire she lights keeps fighting for her.',
  },
  cleric: {
    name: 'Cleric', title: 'Lantern Cleric', icon: 'cross',
    hp: 21, atk: 6, def: 3, move: 4, range: [1, 2], speed: 7, acc: 90,
    color: '#f3e5c0', cloth: '#8a6d3b', skin: '#f5cf9f', hair: '#d9c27a',
    ability: { id: 'mend', name: 'Mend', cd: 2, target: 'ally', range: 3,
      desc: 'Restore 12 HP to an ally within 3 tiles and douse their burns.' },
    blurb: 'Keeps the lanterns lit and the company standing. Her light also stings.',
  },
  rogue: {
    name: 'Rogue', title: 'Ash Rogue', icon: 'dagger',
    hp: 22, atk: 9, def: 2, move: 6, range: [1, 1], speed: 12, acc: 95,
    color: '#9a7fd4', cloth: '#3a2c5c', skin: '#e0aa80', hair: '#241a38',
    ability: { id: 'backstab', name: 'Backstab', cd: 2, target: 'enemy',
      desc: 'Strike a flanked foe (an ally beside them) for +7 damage that ignores DEF.' },
    blurb: 'First to move, last to be seen. Flank a target and she ends it.',
  },
  warden: {
    name: 'Warden', title: 'Root Warden', icon: 'leaf',
    hp: 25, atk: 7, def: 4, move: 4, range: [1, 2], speed: 8, acc: 90,
    color: '#4fae8f', cloth: '#274d3d', skin: '#c98d5f', hair: '#1e3328',
    ability: { id: 'snare', name: 'Root Snare', cd: 3, target: 'enemy', range: 3,
      desc: 'Roots burst from the ash: target cannot move next round and takes 4 damage.' },
    blurb: 'The isles answer him. He pins brutes in place while the archers work.',
  },
};

export const HEROES = [
  { cls: 'knight', name: 'Bramka' },
  { cls: 'archer', name: 'Sylvi' },
  { cls: 'pyromancer', name: 'Ignis' },
  { cls: 'cleric', name: 'Odile' },
  { cls: 'rogue', name: 'Vex' },
  { cls: 'warden', name: 'Thorne' },
];

export const ENEMIES = {
  imp: {
    name: 'Ash Imp', icon: 'imp', hp: 14, atk: 7, def: 1, move: 6, range: [1, 1], speed: 11, acc: 90,
    color: '#c94f4f', cloth: '#571f1f', skin: '#a83a32', hair: '#2b0f0f',
    ability: { id: 'lunge', name: 'Lunge', cd: 2 },
    blurb: 'Fast, spiteful, flammable.',
  },
  cinder: {
    name: 'Cinder Archer', icon: 'bow', hp: 16, atk: 8, def: 1, move: 5, range: [2, 4], speed: 9, acc: 82,
    color: '#d97b4f', cloth: '#4d2a1a', skin: '#b0603c', hair: '#33180c',
    ability: { id: 'volley', name: 'Cinder Volley', cd: 3 },
    blurb: 'Shoots burning arrows and keeps its distance.',
  },
  brute: {
    name: 'Cinder Brute', icon: 'fist', hp: 38, atk: 12, def: 4, move: 3, range: [1, 1], speed: 4, acc: 80,
    color: '#8a5a44', cloth: '#3d2a20', skin: '#7a4a34', hair: '#1c110a',
    ability: { id: 'slam', name: 'Ground Slam', cd: 3 },
    blurb: 'A walking furnace door. Snare it or burn it down.',
  },
  wraith: {
    name: 'Smoke Wraith', icon: 'ghost', hp: 18, atk: 10, def: 2, move: 5, range: [1, 1], speed: 13, acc: 92,
    color: '#8fb7c9', cloth: '#2c3e4a', skin: '#b8d4de', hair: '#16222a',
    ability: { id: 'blink', name: 'Smoke Blink', cd: 3 },
    blurb: 'Blinks through smoke to strike your back line.',
  },
  hexer: {
    name: 'Ash Hexer', icon: 'eye', hp: 17, atk: 8, def: 1, move: 4, range: [1, 3], speed: 8, acc: 88,
    color: '#b48fd4', cloth: '#3c2a52', skin: '#9a7ab0', hair: '#241636',
    ability: { id: 'curse', name: 'Ash Curse', cd: 3 },
    blurb: 'Curses lanterns dim: cursed units shoot wild.',
  },
  emberlord: {
    name: 'The Emberlord', icon: 'crown', hp: 64, atk: 13, def: 5, move: 4, range: [1, 2], speed: 8, acc: 88,
    color: '#ff5a2a', cloth: '#4a1408', skin: '#c9542e', hair: '#200a04', boss: true,
    ability: { id: 'emberrain', name: 'Ember Rain', cd: 3 },
    blurb: 'He lit the isles once. He would like to finish the job.',
  },
};

// Maps are 14x10. Hero spawns are shared formation offsets applied per mission;
// enemy spawns list [type, x, y].
export const MISSIONS = [
  {
    id: 'first-lantern', name: 'I · First Lantern', objective: 'rout', par: 6,
    brief: 'Ash imps have nested around the first lantern. Clear the isle.',
    map: [
      '....ff....^^..',
      '..f....ff.....',
      '.....RR....f..',
      '.f...RR...~~..',
      '......e...~~..',
      '..^^......~~..',
      '..^^..ff......',
      '....ff....f...',
      '.f.......^^...',
      '....S.........',
    ],
    heroes: [[1, 8], [2, 9], [0, 7], [3, 9], [2, 7], [1, 6]],
    enemies: [['imp', 9, 2], ['imp', 9, 4], ['cinder', 12, 1], ['imp', 8, 5], ['imp', 12, 7]],
  },
  {
    id: 'ashfall-crossing', name: 'II · Ashfall Crossing', objective: 'survive', surviveTurns: 6, par: 6,
    brief: 'Hold the rope bridge for 6 rounds while the lanterns are carried across.',
    map: [
      '~~~....ff....^',
      '~~~..f.....^^.',
      '~~~....RR....f',
      '=====RR...f...',
      '~~~......e....',
      '~~~..ff......f',
      '~~~......^^...',
      '~~~..f...^^...',
      '~~~....ff.....',
      '~~~..........f',
    ],
    heroes: [[5, 3], [4, 2], [6, 4], [4, 5], [6, 2], [5, 5]],
    enemies: [['imp', 11, 3], ['imp', 12, 5], ['cinder', 12, 1], ['brute', 11, 7], ['imp', 10, 8], ['cinder', 13, 6]],
  },
  {
    id: 'sunken-shrine', name: 'III · The Sunken Shrine', objective: 'seize', par: 7,
    brief: 'Reach the Lantern Shrine and hold it: a hero ending their turn on it seizes the isle.',
    map: [
      '..~~....ff..^^',
      '.~~~..f.......',
      '..~~....RR..f.',
      '....f...RR....',
      '.^^.....e..~~.',
      '.^^..ff....~~.',
      '.....ff...S...',
      '..R......RR...',
      '..R..f........',
      '......^^..f...',
    ],
    heroes: [[1, 9], [2, 8], [0, 8], [3, 9], [1, 7], [4, 8]],
    enemies: [['wraith', 8, 3], ['imp', 10, 5], ['hexer', 11, 2], ['cinder', 12, 8], ['imp', 7, 7], ['brute', 10, 6]],
  },
  {
    id: 'emberwood', name: 'IV · Emberwood', objective: 'rout', par: 8,
    brief: 'The whole wood is smouldering. Use the fire — or be used by it.',
    map: [
      'ff..f...e..ff.',
      'f....ff....f..',
      '..^^..e..RR...',
      '.f.^^....RR.f.',
      '....f..e......',
      '..e...ff..^^..',
      '.ff.......^^.f',
      '....RR..f.....',
      '.f..RR....e...',
      '......ff....f.',
    ],
    heroes: [[1, 8], [2, 9], [0, 6], [3, 8], [2, 7], [1, 5]],
    enemies: [['wraith', 10, 2], ['hexer', 12, 4], ['brute', 9, 6], ['cinder', 13, 1], ['imp', 8, 4], ['imp', 11, 8], ['wraith', 12, 7]],
  },
  {
    id: 'throne-of-cinders', name: 'V · Throne of Cinders', objective: 'boss', par: 9,
    brief: 'The Emberlord waits on his throne of cinders. End the burning.',
    map: [
      '^^..RR....RR^^',
      '....RR.e..RR..',
      '.f......e...f.',
      '....ff....ff..',
      '..e....S....e.',
      '....ff....ff..',
      '.f...e......f.',
      '....RR....RR..',
      '^^..RR.ff.RR^^',
      '......ff......',
    ],
    heroes: [[6, 9], [5, 8], [7, 8], [6, 7], [4, 9], [8, 9]],
    enemies: [['emberlord', 6, 1], ['hexer', 4, 2], ['hexer', 9, 2], ['brute', 5, 3], ['brute', 8, 3], ['wraith', 3, 5], ['wraith', 10, 5]],
  },
];

export const UPGRADES = [
  { id: 'atk', name: '+2 Attack', desc: 'Sharper lantern-steel.' },
  { id: 'hp', name: '+6 Max HP', desc: 'A deeper well of light.' },
  { id: 'move', name: '+1 Move', desc: 'Ash-light boots.' },
  { id: 'def', name: '+2 Defense', desc: 'Plates of cooled slag.' },
  { id: 'acc', name: '+8 Accuracy', desc: 'Eyes trained on embers.' },
];
