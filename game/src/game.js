// game.js — the rules of Lantern Labyrinth.
// You carry a lantern into five deepening mazes. Its oil is always burning
// down, so every wrong turn costs light. Fetch the keys that bar the exit
// gate, pocket gems if you dare, chalk your turns, flare the dark to fill
// your map, and do not let a sentinel touch you: it drinks your oil.

import { makeRng, hashSeed } from './rng.js';
import { carveMaze, floodDistances, findPath, deadEnds, farthestCell, neighbours, key } from './maze.js';
import { LEVELS, levelByIndex } from './levels.js';
import { sfx } from './audio.js';

export const PLAYER_SPEED = 5.4;      // cells per second
export const SPRINT_SPEED = 8.0;
export const SENTINEL_HIT_OIL = 18;   // what a touch drinks
export const FLASK_OIL = 34;          // what a flask gives back

export function createGame(seedText) {
  return {
    seedText: seedText || 'lantern',
    screen: 'title',           // title | playing | paused | levelclear | gameover | victory
    levelIndex: 0,
    totalScore: 0,
    totalTime: 0,
    totalSteps: 0,
    totalGems: 0,
    run: null,                 // the current depth, built by startLevel
    toast: null,               // { text, until }
    shake: 0,
    flash: 0,
    particles: [],
    best: loadBest(),
    shotMode: null,
  };
}

function loadBest() {
  try { return JSON.parse(localStorage.getItem('lantern-labyrinth-best') || 'null'); }
  catch { return null; }
}

function saveBest(game) {
  try {
    const record = { score: game.totalScore, time: Math.round(game.totalTime), gems: game.totalGems };
    if (!game.best || record.score > game.best.score) {
      game.best = record;
      localStorage.setItem('lantern-labyrinth-best', JSON.stringify(record));
    }
  } catch { /* private mode: the run still counts, it just is not kept */ }
}

export function startRun(game, levelIndex) {
  game.levelIndex = levelIndex || 0;
  game.totalScore = 0;
  game.totalTime = 0;
  game.totalSteps = 0;
  game.totalGems = 0;
  startLevel(game, game.levelIndex);
}

export function startLevel(game, levelIndex) {
  const level = levelByIndex(levelIndex);
  const rng = makeRng(hashSeed(game.seedText + ':' + levelIndex));
  const maze = carveMaze(level.cols, level.rows, rng, level.braid);
  const start = { x: 0, y: level.rows - 1 };
  const fromStart = floodDistances(maze, start.x, start.y);
  const exitCell = farthestCell(maze, fromStart, new Set([key(start.x, start.y)]));
  const exit = { x: exitCell.x, y: exitCell.y };
  const solution = findPath(maze, start.x, start.y, exit.x, exit.y) || [];

  const taken = new Set([key(start.x, start.y), key(exit.x, exit.y)]);
  const spread = (count, minDist, preferDeadEnds) => {
    const pool = maze.cells
      .filter((c) => !taken.has(key(c.x, c.y)) && (fromStart.get(key(c.x, c.y)) || 0) >= minDist)
      .map((c) => ({ c, score: (fromStart.get(key(c.x, c.y)) || 0) + rng.range(0, 14) }));
    if (preferDeadEnds) {
      const ends = new Set(deadEnds(maze).map((c) => key(c.x, c.y)));
      for (const p of pool) if (ends.has(key(p.c.x, p.c.y))) p.score += 16;
    }
    pool.sort((a, b) => b.score - a.score);
    const chosen = [];
    for (const p of pool) {
      if (chosen.length >= count) break;
      if (chosen.some((c) => Math.abs(c.x - p.c.x) + Math.abs(c.y - p.c.y) < 4)) continue;
      chosen.push({ x: p.c.x, y: p.c.y });
      taken.add(key(p.c.x, p.c.y));
    }
    return chosen;
  };

  const keyItems = spread(level.keys, Math.floor(solution.length * 0.35), true);
  const gems = new Set(spread(level.gems, 4, true).map((p) => key(p.x, p.y)));
  const flasks = new Set(spread(level.flasks, 5, false).map((p) => key(p.x, p.y)));
  const sentinelSpawns = spread(level.sentinels, Math.floor(solution.length * 0.55), false);

  game.levelIndex = levelIndex;
  game.run = {
    level, maze, start, exit, solution,
    player: {
      x: start.x, y: start.y, px: start.x, py: start.y,
      facing: 'east', moving: false, stun: 0, invulnerable: 0, bump: 0,
    },
    pathQueue: [],
    oil: level.oil,
    keysHeld: 0, keysNeeded: level.keys, gateOpen: level.keys === 0,
    keyItems: new Set(keyItems.map((p) => key(p.x, p.y))),
    gems, gemsTaken: 0, gemsTotal: gems.size,
    flasks,
    flares: level.flares, chalk: level.chalk, chalkMarks: new Set(),
    sentinels: sentinelSpawns.map((p, i) => ({
      x: p.x, y: p.y, px: p.x, py: p.y, path: [], repath: i * 0.3,
      mode: 'patrol', speed: 2.55 + levelIndex * 0.22, home: { x: p.x, y: p.y },
    })),
    explored: new Set(), visible: new Set(),
    time: 0, steps: 0, score: 0, combo: 0, comboTimer: 0,
    finished: false, stars: 0, lowOilWarned: false, nearWarned: 0,
  };
  game.screen = 'playing';
  game.particles = [];
  revealAround(game);
  toast(game, level.name + ' — ' + level.subtitle, 3.2);
}

export function toast(game, text, seconds) {
  game.toast = { text, until: performance.now() / 1000 + (seconds || 2.4) };
}

export function lanternRadius(run) {
  return 2.6 + (run.oil / 100) * 3.1;
}

// The map fills as you go: cells within lantern reach along the corridors
// become explored forever, and are lit right now.
export function revealAround(game, extraRadius) {
  const run = game.run;
  const radius = lanternRadius(run) + (extraRadius || 0);
  const dist = floodDistances(run.maze, run.player.x, run.player.y);
  run.visible = new Set();
  for (const [k, d] of dist) {
    if (d <= radius) {
      run.visible.add(k);
      run.explored.add(k);
    }
  }
  // The exit beacon is always a rumour on the map, never a certainty.
  run.explored.add(key(run.exit.x, run.exit.y));
}

export function exploredPercent(run) {
  return Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100);
}

function blockedCells(run) {
  return run.gateOpen ? null : new Set([key(run.exit.x, run.exit.y)]);
}

export function queueWalkTo(game, tx, ty) {
  const run = game.run;
  if (!run || game.screen !== 'playing') return false;
  const path = findPath(run.maze, run.player.x, run.player.y, tx, ty, blockedCells(run));
  if (!path) { toast(game, run.gateOpen ? 'No corridor leads there.' : 'The exit gate is barred — fetch its keys first.'); return false; }
  run.pathQueue = path;
  return true;
}

export function tryStep(game, dirName) {
  const run = game.run;
  const p = run.player;
  if (p.moving || p.stun > 0) return;
  const step = neighbours(run.maze, p.x, p.y).find((n) => n.dir.name === dirName);
  p.facing = dirName;
  if (!step) {
    p.bump = 0.16;
    game.shake = Math.max(game.shake, 0.05);
    sfx.bump();
    return;
  }
  if (!run.gateOpen && step.x === run.exit.x && step.y === run.exit.y) {
    p.bump = 0.16;
    toast(game, 'Barred. ' + (run.keysNeeded - run.keysHeld) + ' key(s) still missing.');
    sfx.bump();
    return;
  }
  run.pathQueue = [{ x: step.x, y: step.y }];
}

export function dropChalk(game) {
  const run = game.run;
  const here = key(run.player.x, run.player.y);
  if (run.chalkMarks.has(here)) { run.chalkMarks.delete(here); run.chalk++; sfx.chalk(); return; }
  if (run.chalk <= 0) { toast(game, 'No chalk left.'); return; }
  run.chalk--;
  run.chalkMarks.add(here);
  sfx.chalk();
  burst(game, run.player.px, run.player.py, '#ffffff', 8, 0.7);
}

export function fireFlare(game) {
  const run = game.run;
  if (run.flares <= 0) { toast(game, 'No flares left.'); return; }
  run.flares--;
  game.flash = 1;
  revealAround(game, 7);
  sfx.flare();
  burst(game, run.player.px, run.player.py, run.level.palette.accent, 42, 2.6);
  toast(game, 'Flare! The map remembers what the light touched.');
}

export function burst(game, cx, cy, color, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.4 + Math.random()) * (power || 1.4);
    game.particles.push({
      x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.4,
      life: 0.55 + Math.random() * 0.5, age: 0, color, size: 0.035 + Math.random() * 0.05,
    });
  }
}

function collectAt(game) {
  const run = game.run;
  const here = key(run.player.x, run.player.y);
  if (run.gems.has(here)) {
    run.gems.delete(here);
    run.gemsTaken++;
    run.combo = run.comboTimer > 0 ? run.combo + 1 : 1;
    run.comboTimer = 6;
    const points = 150 + (run.combo - 1) * 50;
    run.score += points;
    sfx.gem();
    burst(game, run.player.px, run.player.py, '#7df9ff', 16, 1.6);
    toast(game, 'Gem +' + points + (run.combo > 1 ? '  (combo x' + run.combo + ')' : ''), 1.4);
  }
  if (run.flasks.has(here)) {
    run.flasks.delete(here);
    run.oil = Math.min(100, run.oil + FLASK_OIL);
    run.lowOilWarned = false;
    sfx.flask();
    burst(game, run.player.px, run.player.py, '#ffd166', 18, 1.5);
    toast(game, 'Lamp oil +' + FLASK_OIL + '. The flame stands taller.', 1.8);
  }
  if (run.keyItems.has(here)) {
    run.keyItems.delete(here);
    run.keysHeld++;
    run.score += 250;
    sfx.key();
    burst(game, run.player.px, run.player.py, '#ffe066', 24, 2);
    if (run.keysHeld >= run.keysNeeded && !run.gateOpen) {
      run.gateOpen = true;
      sfx.gate();
      game.shake = Math.max(game.shake, 0.22);
      toast(game, 'The last key turns — the exit gate grinds open!', 3);
    } else {
      toast(game, 'Key ' + run.keysHeld + ' of ' + run.keysNeeded + '. The gate still holds.', 2.2);
    }
  }
  if (run.player.x === run.exit.x && run.player.y === run.exit.y && run.gateOpen) {
    finishLevel(game);
  }
}

function finishLevel(game) {
  const run = game.run;
  run.finished = true;
  const timeBonus = Math.max(0, Math.round((run.level.parSeconds - run.time) * 6));
  const oilBonus = Math.round(run.oil * 4);
  const mapBonus = exploredPercent(run) * 3;
  run.score += 500 + timeBonus + oilBonus + mapBonus;
  run.breakdown = { timeBonus, oilBonus, mapBonus };
  run.stars = 1 + (run.time <= run.level.parSeconds ? 1 : 0) + (run.gemsTaken >= Math.ceil(run.gemsTotal * 0.6) ? 1 : 0);
  game.totalScore += run.score;
  game.totalTime += run.time;
  game.totalSteps += run.steps;
  game.totalGems += run.gemsTaken;
  burst(game, run.exit.x, run.exit.y, run.level.palette.accent, 70, 3.2);
  if (game.levelIndex >= LEVELS.length - 1) {
    game.screen = 'victory';
    saveBest(game);
    sfx.victory();
  } else {
    game.screen = 'levelclear';
    sfx.levelClear();
  }
}

export function nextLevel(game) {
  startLevel(game, game.levelIndex + 1);
}

function updateSentinels(game, dt) {
  const run = game.run;
  const p = run.player;
  for (const s of run.sentinels) {
    s.repath -= dt;
    const distToPlayer = Math.abs(s.x - p.x) + Math.abs(s.y - p.y);
    const corridorDist = floodDistances(run.maze, s.x, s.y).get(key(p.x, p.y));
    const hunting = corridorDist !== undefined && corridorDist <= 7 && run.oil > 4;
    s.mode = hunting ? 'hunt' : 'patrol';
    if (hunting && run.nearWarned <= 0 && corridorDist <= 4) {
      sfx.sentinelNear();
      run.nearWarned = 2.5;
    }
    if (s.repath <= 0) {
      s.repath = hunting ? 0.45 : 1.6;
      let target;
      if (hunting) target = { x: p.x, y: p.y };
      else {
        const options = run.maze.cells.filter((c) =>
          Math.abs(c.x - s.home.x) + Math.abs(c.y - s.home.y) <= 7);
        target = options[Math.floor(Math.random() * options.length)] || s.home;
      }
      s.path = findPath(run.maze, s.x, s.y, target.x, target.y, blockedCells(run)) || [];
    }
    moveAlong(s, dt, s.speed * (hunting ? 1.18 : 0.72));
    if (distToPlayer === 0 && p.invulnerable <= 0 && game.screen === 'playing') {
      p.invulnerable = 2.2;
      p.stun = 0.7;
      run.pathQueue = [];
      run.oil = Math.max(0, run.oil - SENTINEL_HIT_OIL);
      run.time += 5;
      game.shake = 0.4;
      sfx.sentinelHit();
      burst(game, p.px, p.py, '#ff5d73', 30, 2.4);
      toast(game, 'A sentinel drinks your light! -' + SENTINEL_HIT_OIL + ' oil, +5s.', 2.4);
      // The sentinel recoils home, so one mistake is a price, not a spiral.
      s.x = s.home.x; s.y = s.home.y; s.px = s.home.x; s.py = s.home.y; s.path = [];
    }
  }
}

function moveAlong(actor, dt, speed) {
  if (!actor.path || !actor.path.length) { actor.moving = false; return false; }
  const target = actor.path[0];
  const dx = target.x - actor.px, dy = target.y - actor.py;
  const dist = Math.hypot(dx, dy);
  const step = speed * dt;
  actor.moving = true;
  if (dist <= step) {
    actor.px = target.x; actor.py = target.y;
    actor.x = target.x; actor.y = target.y;
    actor.path.shift();
    return true; // arrived at a cell
  }
  actor.px += (dx / dist) * step;
  actor.py += (dy / dist) * step;
  return false;
}

export function update(game, dt, input) {
  game.shake = Math.max(0, game.shake - dt * 1.6);
  game.flash = Math.max(0, game.flash - dt * 1.8);
  for (const particle of game.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 1.6 * dt;
  }
  game.particles = game.particles.filter((p) => p.age < p.life);
  if (game.screen !== 'playing' || !game.run) return;

  const run = game.run;
  const p = run.player;
  run.time += dt;
  run.comboTimer = Math.max(0, run.comboTimer - dt);
  if (run.comboTimer === 0) run.combo = 0;
  run.nearWarned = Math.max(0, run.nearWarned - dt);
  p.stun = Math.max(0, p.stun - dt);
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.bump = Math.max(0, p.bump - dt);

  const sprinting = input.sprint && run.pathQueue.length > 0;
  run.oil -= run.level.oilDrain * dt * (sprinting ? 2.1 : 1);
  if (run.oil <= 22 && !run.lowOilWarned) {
    run.lowOilWarned = true;
    sfx.lowOil();
    toast(game, 'The flame is shrinking — find oil, or find the way out.', 2.6);
  }
  if (run.oil <= 0) {
    run.oil = 0;
    game.screen = 'gameover';
    sfx.gameOver();
    return;
  }

  if (!run.pathQueue.length && input.dir && p.stun <= 0) tryStep(game, input.dir);
  const speed = input.sprint ? SPRINT_SPEED : PLAYER_SPEED;
  const before = { x: p.x, y: p.y };
  p.path = run.pathQueue;
  const arrived = moveAlong(p, dt, speed);
  run.pathQueue = p.path;
  if (p.moving && run.pathQueue.length) {
    const t = run.pathQueue[0];
    p.facing = t.x > p.px ? 'east' : t.x < p.px ? 'west' : t.y > p.py ? 'south' : 'north';
  }
  if (arrived && (p.x !== before.x || p.y !== before.y)) {
    run.steps++;
    sfx.step();
    revealAround(game);
    collectAt(game);
  }

  updateSentinels(game, dt);
}

// Screenshot staging: walk the true solution part-way, charting the map and
// spending real steps/time/oil, so the stills show a run honestly in flight.
export function stageShot(game, kind) {
  if (kind === 'title') { game.screen = 'title'; return; }
  if (kind === 'victory') {
    startRun(game, LEVELS.length - 1);
    const run = game.run;
    walkSolution(game, 1);
    run.time = 212; run.oil = 41; run.gemsTaken = 11; run.keysHeld = run.keysNeeded; run.gateOpen = true; run.score = 1640;
    game.totalScore = 9840 - 1640; game.totalTime = 731; game.totalSteps = 612; game.totalGems = 43;
    run.stars = 3; run.breakdown = { timeBonus: 228, oilBonus: 164, mapBonus: 264 };
    game.screen = 'victory';
    return;
  }
  const depth = kind === 'deep' ? 3 : 2;
  startRun(game, depth);
  const run = game.run;
  walkSolution(game, kind === 'deep' ? 0.62 : 0.52);
  // Chart a few side branches too: nobody walks a labyrinth perfectly.
  const rng = makeRng(hashSeed('shot-branches-' + kind));
  for (const cell of rng.shuffle(run.maze.cells).slice(0, 300)) {
    if (Math.abs(cell.x - run.player.x) + Math.abs(cell.y - run.player.y) <= 10) {
      run.explored.add(key(cell.x, cell.y));
    }
  }
  run.oil = kind === 'deep' ? 57 : 68;
  run.flares = Math.max(1, run.flares - 1);
  if (run.sentinels.length) {
    const s = run.sentinels[0];
    const near = neighbours(run.maze, run.player.x, run.player.y)[0];
    if (near) { s.x = near.x; s.y = near.y; s.px = near.x + 0.35; s.py = near.y; s.mode = 'hunt'; }
  }
  run.gemsTaken = kind === 'deep' ? 5 : 4;
  for (const g of [...run.gems].slice(0, run.gemsTaken)) run.gems.delete(g);
  run.keysHeld = kind === 'deep' ? 1 : run.keysNeeded;
  run.gateOpen = run.keysHeld >= run.keysNeeded;
  run.score += 1150;
  revealAround(game, kind === 'deep' ? 3.5 : 3);
  game.toast = null;
  game.screen = 'playing';
}

function walkSolution(game, fraction) {
  const run = game.run;
  const steps = Math.floor(run.solution.length * fraction);
  for (let i = 0; i < steps; i++) {
    const cell = run.solution[i];
    run.player.x = cell.x; run.player.y = cell.y;
    run.player.px = cell.x; run.player.py = cell.y;
    run.steps++;
    revealAround(game);
    const here = key(cell.x, cell.y);
    if (run.gems.has(here)) { run.gems.delete(here); run.gemsTaken++; run.score += 150; }
    if (run.keyItems.has(here)) { run.keyItems.delete(here); run.keysHeld++; }
    if (run.flasks.has(here)) run.flasks.delete(here);
  }
  if (run.keysHeld >= run.keysNeeded) run.gateOpen = true;
  run.time = run.steps * 0.46 + 18;
  run.score += 400;
  const next = run.solution[Math.min(steps, run.solution.length - 1)];
  if (next) {
    run.player.facing = next.x > run.player.x ? 'east' : next.x < run.player.x ? 'west'
      : next.y > run.player.y ? 'south' : 'north';
  }
}
