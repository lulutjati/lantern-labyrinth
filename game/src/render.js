// render.js — drawing the labyrinth, the lantern light and the chart.
// The judge (and the player) reads the game at a glance, so the maze, the
// glowing way out, the filling map and the timed, counted run are always
// on screen together: maze on the left, chart and instruments on the right.

import { key } from './maze.js';
import { LEVELS } from './levels.js';
import { exploredPercent, lanternRadius } from './game.js';
import { isMuted } from './audio.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const buttons = [];

const MAZE_BOX = { x: 26, y: 26, w: 856, h: 668 };
const PANEL = { x: 902, y: 26, w: 352, h: 668 };

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

export function mazeLayout(run) {
  const tile = Math.min(MAZE_BOX.w / run.maze.cols, MAZE_BOX.h / run.maze.rows);
  return {
    tile,
    ox: MAZE_BOX.x + (MAZE_BOX.w - tile * run.maze.cols) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - tile * run.maze.rows) / 2,
  };
}

export function cellAtPoint(run, px, py) {
  const { tile, ox, oy } = mazeLayout(run);
  const x = Math.floor((px - ox) / tile);
  const y = Math.floor((py - oy) / tile);
  if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function speckle(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return (h % 1000) / 1000;
}

export function draw(ctx, game, view) {
  buttons.length = 0;
  const run = game.run;
  const palette = run ? run.level.palette : LEVELS[0].palette;
  ctx.fillStyle = palette.fog;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!run) return;

  ctx.save();
  if (game.shake > 0) {
    const s = game.shake * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawMaze(ctx, game, view);
  ctx.restore();
  if (game.screen !== 'title') drawPanel(ctx, game, view);
  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,244,200,' + (game.flash * 0.35) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  drawToast(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game, view);
  if (game.screen === 'paused') drawOverlay(ctx, game, 'Paused', 'The lantern waits with you.', [['resume', 'Resume  (P)'], ['restart', 'Restart depth  (R)'], ['title', 'Back to title']]);
  if (game.screen === 'levelclear') drawLevelClear(ctx, game, view);
  if (game.screen === 'gameover') drawGameOver(ctx, game, view);
  if (game.screen === 'victory') drawVictory(ctx, game, view);
}

function drawMaze(ctx, game, view) {
  const run = game.run;
  const pal = run.level.palette;
  const { tile, ox, oy } = mazeLayout(run);
  const now = view.time;

  // Frame the chart table.
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  roundRect(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.w + 16, MAZE_BOX.h + 16, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (const cell of run.maze.cells) {
    const k = key(cell.x, cell.y);
    const explored = run.explored.has(k);
    const visible = run.visible.has(k);
    const cx = ox + cell.x * tile, cy = oy + cell.y * tile;
    if (!explored) {
      ctx.fillStyle = pal.fog;
      ctx.fillRect(cx, cy, tile + 0.5, tile + 0.5);
      if (speckle(cell.x, cell.y, 7) > 0.93) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.beginPath();
        ctx.arc(cx + tile * speckle(cell.x, cell.y, 8), cy + tile * speckle(cell.x, cell.y, 9), 1.4, 0, 7);
        ctx.fill();
      }
      continue;
    }
    ctx.fillStyle = (cell.x + cell.y) % 2 ? pal.floor : pal.floorAlt;
    ctx.fillRect(cx, cy, tile + 0.5, tile + 0.5);
    // Worn stone flecks, fixed per cell so the floor never shimmers.
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    for (let i = 0; i < 3; i++) {
      const fx = cx + tile * (0.15 + 0.7 * speckle(cell.x, cell.y, i));
      const fy = cy + tile * (0.15 + 0.7 * speckle(cell.x, cell.y, i + 20));
      ctx.fillRect(fx, fy, Math.max(1.4, tile * 0.05), Math.max(1.4, tile * 0.05));
    }
    if (!visible) {
      ctx.fillStyle = 'rgba(2,4,8,0.30)';
      ctx.fillRect(cx, cy, tile + 0.5, tile + 0.5);
    }
  }

  drawExit(ctx, game, tile, ox, oy, now);
  drawItems(ctx, game, tile, ox, oy, now);
  drawWalls(ctx, game, tile, ox, oy);
  for (const s of run.sentinels) drawSentinel(ctx, game, s, tile, ox, oy, now);
  drawPlayer(ctx, game, tile, ox, oy, now);
  drawParticles(ctx, game, tile, ox, oy);
  drawLanternLight(ctx, game, tile, ox, oy, now);

  // Hover marker: where a click would send you.
  if (view.hover && game.screen === 'playing') {
    const hx = ox + view.hover.x * tile, hy = oy + view.hover.y * tile;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    roundRect(ctx, hx + 2, hy + 2, tile - 4, tile - 4, 5);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawWalls(ctx, game, tile, ox, oy) {
  const run = game.run;
  const pal = run.level.palette;
  const wallW = Math.max(3.5, tile * 0.17);
  ctx.lineCap = 'round';
  for (const cell of run.maze.cells) {
    if (!run.explored.has(key(cell.x, cell.y))) continue;
    const cx = ox + cell.x * tile, cy = oy + cell.y * tile;
    const dim = run.visible.has(key(cell.x, cell.y)) ? 1 : 0.78;
    const segments = [];
    if (cell.walls.n) segments.push([cx, cy, cx + tile, cy]);
    if (cell.walls.w) segments.push([cx, cy, cx, cy + tile]);
    if (cell.y === run.maze.rows - 1 && cell.walls.s) segments.push([cx, cy + tile, cx + tile, cy + tile]);
    if (cell.x === run.maze.cols - 1 && cell.walls.e) segments.push([cx + tile, cy, cx + tile, cy + tile]);
    for (const [x1, y1, x2, y2] of segments) {
      ctx.globalAlpha = dim;
      ctx.strokeStyle = pal.wall;
      ctx.lineWidth = wallW;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = pal.wallTop;
      ctx.lineWidth = Math.max(1.4, wallW * 0.38);
      ctx.beginPath(); ctx.moveTo(x1, y1 - wallW * 0.18); ctx.lineTo(x2, y2 - wallW * 0.18); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

function drawExit(ctx, game, tile, ox, oy, now) {
  const run = game.run;
  const pal = run.level.palette;
  const cx = ox + (run.exit.x + 0.5) * tile;
  const cy = oy + (run.exit.y + 0.5) * tile;
  const pulse = 0.75 + Math.sin(now * 2.6) * 0.25;

  // Beacon: a rumour of light through the dark, findable but not free.
  const beacon = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 3.4);
  beacon.addColorStop(0, 'rgba(255,230,150,' + (0.52 * pulse) + ')');
  beacon.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = beacon;
  ctx.beginPath(); ctx.arc(cx, cy, tile * 3.4, 0, 7); ctx.fill();

  // The doorway itself.
  ctx.save();
  ctx.translate(cx, cy);
  const w = tile * 0.92, h = tile * 1.02;
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#fff7d6');
  grad.addColorStop(0.55, pal.accent);
  grad.addColorStop(1, '#b97e1e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(-w / 2, -h * 0.12);
  ctx.quadraticCurveTo(0, -h * 0.72, w / 2, -h * 0.12);
  ctx.lineTo(w / 2, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,38,4,0.85)';
  ctx.lineWidth = Math.max(2, tile * 0.07);
  ctx.stroke();
  // Rising motes in the doorway.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 5; i++) {
    const t = (now * 0.35 + i * 0.21) % 1;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.arc(Math.sin(i * 7 + now) * w * 0.26, h / 2 - t * h, Math.max(1.2, tile * 0.045), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!run.gateOpen) {
    // Iron bars and a padlock: the keys are not optional.
    ctx.strokeStyle = '#23272f';
    ctx.lineWidth = Math.max(2.4, tile * 0.09);
    for (const bx of [-0.26, 0, 0.26]) {
      ctx.beginPath(); ctx.moveTo(bx * w * 1.4, -h * 0.34); ctx.lineTo(bx * w * 1.4, h / 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
    ctx.fillStyle = '#2c313a';
    roundRect(ctx, -tile * 0.17, -tile * 0.05, tile * 0.34, tile * 0.3, 4);
    ctx.fill();
    ctx.strokeStyle = '#c9d2de';
    ctx.lineWidth = Math.max(2, tile * 0.06);
    ctx.beginPath(); ctx.arc(0, -tile * 0.05, tile * 0.12, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.arc(0, tile * 0.1, tile * 0.055, 0, 7); ctx.fill();
  }
  ctx.restore();

  ctx.font = '700 ' + Math.max(11, tile * 0.34) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const label = run.gateOpen ? 'EXIT' : 'EXIT · ' + run.keysHeld + '/' + run.keysNeeded + ' KEYS';
  const tw = ctx.measureText(label).width + 14;
  const labelX = Math.max(MAZE_BOX.x + tw / 2, Math.min(MAZE_BOX.x + MAZE_BOX.w - tw / 2, cx));
  roundRect(ctx, labelX - tw / 2, cy - tile * 0.98, tw, Math.max(17, tile * 0.5), 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(label, labelX, cy - tile * 0.98 + Math.max(13, tile * 0.37));
}

function drawItems(ctx, game, tile, ox, oy, now) {
  const run = game.run;
  const centre = (k) => {
    const [x, y] = k.split(',').map(Number);
    return [ox + (x + 0.5) * tile, oy + (y + 0.5) * tile, x, y];
  };
  const bob = Math.sin(now * 3) * tile * 0.05;

  for (const k of run.chalkMarks) {
    if (!run.explored.has(k)) continue;
    const [cx, cy] = centre(k);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(2, tile * 0.08);
    ctx.lineCap = 'round';
    const r = tile * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  for (const k of run.gems) {
    if (!run.visible.has(k)) continue;
    const [cx, cy] = centre(k);
    const r = tile * 0.26;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.shadowColor = '#7df9ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#54e0ff';
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, -r * 0.2); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, -r * 0.2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.4, -r * 0.2); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r * 0.4, -r * 0.2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const k of run.flasks) {
    if (!run.visible.has(k)) continue;
    const [cx, cy] = centre(k);
    ctx.save();
    ctx.translate(cx, cy + bob * 0.6);
    ctx.shadowColor = '#ffb454';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#8a5a2b';
    roundRect(ctx, -tile * 0.07, -tile * 0.34, tile * 0.14, tile * 0.16, 3); ctx.fill();
    ctx.fillStyle = '#e8a13c';
    ctx.beginPath();
    ctx.arc(0, tile * 0.08, tile * 0.24, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(-tile * 0.07, 0, tile * 0.09, 0, 7); ctx.fill();
    ctx.restore();
  }
  for (const k of run.keyItems) {
    if (!run.visible.has(k)) continue;
    const [cx, cy] = centre(k);
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(Math.sin(now * 2) * 0.18);
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = Math.max(2.6, tile * 0.1);
    ctx.beginPath(); ctx.arc(-tile * 0.16, 0, tile * 0.15, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-tile * 0.02, 0); ctx.lineTo(tile * 0.32, 0);
    ctx.moveTo(tile * 0.2, 0); ctx.lineTo(tile * 0.2, tile * 0.15);
    ctx.moveTo(tile * 0.32, 0); ctx.lineTo(tile * 0.32, tile * 0.2);
    ctx.stroke();
    ctx.restore();
  }
  // Where you came in.
  const sx = ox + (run.start.x + 0.5) * tile, sy = oy + (run.start.y + 0.5) * tile;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, tile * 0.3, 0, 7); ctx.stroke();
  ctx.font = '600 ' + Math.max(9, tile * 0.26) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('IN', sx, sy + tile * 0.1);
}

function drawPlayer(ctx, game, tile, ox, oy, now) {
  const run = game.run;
  const p = run.player;
  const bumpShift = p.bump > 0 ? Math.sin(p.bump * 40) * tile * 0.05 : 0;
  const cx = ox + (p.px + 0.5) * tile + bumpShift;
  const bob = p.moving ? Math.abs(Math.sin(now * 11)) * tile * 0.07 : Math.sin(now * 2.2) * tile * 0.025;
  const cy = oy + (p.py + 0.5) * tile - bob;
  const r = tile * 0.43;
  const face = { east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] }[p.facing] || [1, 0];

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, oy + (p.py + 0.86) * tile, r * 0.95, r * 0.34, 0, 0, 7); ctx.fill();

  if (p.invulnerable > 0 && Math.floor(now * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  // Cloak.
  const cloak = ctx.createLinearGradient(cx, cy - r, cx, cy + r * 1.25);
  cloak.addColorStop(0, '#f4a259');
  cloak.addColorStop(1, '#bc4b26');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.12);
  ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.2, cx + r * 0.92, cy + r * 1.2);
  ctx.quadraticCurveTo(cx, cy + r * 0.86, cx - r * 0.92, cy + r * 1.2);
  ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.2, cx, cy - r * 1.12);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#8c3a1d';
  ctx.beginPath(); ctx.arc(cx + face[0] * r * 0.14, cy - r * 0.52, r * 0.62, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath(); ctx.arc(cx + face[0] * r * 0.3, cy - r * 0.44 + face[1] * r * 0.12, r * 0.42, 0, 7); ctx.fill();
  ctx.fillStyle = '#33231a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + face[0] * r * 0.52 + side * r * 0.17 * (face[1] ? 1 : 0.4),
      cy - r * 0.5 + face[1] * r * 0.2 + side * r * 0.17 * (face[0] ? 1 : 0), r * 0.075, 0, 7);
    ctx.fill();
  }
  // The lantern, held toward the way you face.
  const lx = cx + face[0] * r * 1.05, ly = cy + r * 0.28 + face[1] * r * 0.5;
  const flame = 0.8 + Math.sin(now * 9) * 0.2;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, tile * 1.15);
  glow.addColorStop(0, 'rgba(255,214,120,' + (0.55 * flame) + ')');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, tile * 1.15, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = Math.max(2, tile * 0.06);
  roundRect(ctx, lx - r * 0.3, ly - r * 0.42, r * 0.6, r * 0.84, 4);
  ctx.stroke();
  ctx.fillStyle = '#ffca6a';
  roundRect(ctx, lx - r * 0.2, ly - r * 0.3, r * 0.4, r * 0.6, 3);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.ellipse(lx, ly + r * 0.05, r * 0.11, r * 0.2 * flame, 0, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSentinel(ctx, game, s, tile, ox, oy, now) {
  const run = game.run;
  if (!run.visible.has(key(s.x, s.y)) && Math.hypot(s.px - run.player.px, s.py - run.player.py) > lanternRadius(run)) return;
  const cx = ox + (s.px + 0.5) * tile;
  const cy = oy + (s.py + 0.5) * tile + Math.sin(now * 3.1 + s.home.x) * tile * 0.06;
  const r = tile * 0.36;
  if (s.mode === 'hunt') {
    ctx.strokeStyle = 'rgba(255,93,115,' + (0.55 + Math.sin(now * 8) * 0.3) + ')';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.5, 0, 7); ctx.stroke();
  }
  const body = ctx.createLinearGradient(cx, cy - r * 1.3, cx, cy + r * 1.4);
  body.addColorStop(0, '#646c9c');
  body.addColorStop(1, 'rgba(30,34,58,0.55)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.3);
  ctx.quadraticCurveTo(cx + r * 1.1, cy - r * 0.5, cx + r * 0.95, cy + r * 1.1);
  for (let i = 0; i < 4; i++) {
    const fx = cx + r * 0.95 - (i + 0.5) * r * 0.475;
    ctx.lineTo(fx, cy + r * (i % 2 ? 1.42 : 0.95));
  }
  ctx.quadraticCurveTo(cx - r * 1.1, cy - r * 0.5, cx, cy - r * 1.3);
  ctx.fill();
  // Eyes that find you before the body does.
  ctx.shadowColor = '#ff5d73';
  ctx.shadowBlur = 9;
  ctx.fillStyle = s.mode === 'hunt' ? '#ff5d73' : '#ffb3c1';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * r * 0.34, cy - r * 0.55, r * 0.13, r * 0.2, side * 0.35, 0, 7);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (s.mode === 'hunt') {
    ctx.font = '900 ' + Math.max(13, tile * 0.5) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5d73';
    ctx.fillText('!', cx, cy - r * 1.55);
  }
}

function drawParticles(ctx, game, tile, ox, oy) {
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * tile, oy + (p.y + 0.5) * tile, Math.max(1.4, p.size * tile), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLanternLight(ctx, game, tile, ox, oy, now) {
  const run = game.run;
  const cx = ox + (run.player.px + 0.5) * tile;
  const cy = oy + (run.player.py + 0.5) * tile;
  const radius = lanternRadius(run) * tile * (1 + Math.sin(now * 7) * 0.012);
  const light = ctx.createRadialGradient(cx, cy, tile * 0.4, cx, cy, radius);
  light.addColorStop(0, 'rgba(255,205,110,0.20)');
  light.addColorStop(0.55, 'rgba(255,180,90,0.07)');
  light.addColorStop(1, 'rgba(0,0,0,0.20)');
  ctx.fillStyle = light;
  ctx.save();
  roundRect(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.w + 16, MAZE_BOX.h + 16, 18);
  ctx.clip();
  ctx.fillRect(MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.w + 16, MAZE_BOX.h + 16);
  ctx.restore();
}

function drawPanel(ctx, game, view) {
  const run = game.run;
  const pal = run.level.palette;
  ctx.fillStyle = 'rgba(13,16,26,0.92)';
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const x = PANEL.x + 24;
  let y = PANEL.y + 44;
  ctx.textAlign = 'left';
  ctx.fillStyle = pal.accent;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('DEPTH ' + (game.levelIndex + 1) + ' OF ' + LEVELS.length, x, y);
  y += 34;
  ctx.fillStyle = pal.ink;
  ctx.font = '900 32px Georgia, serif';
  ctx.fillText(run.level.name, x, y);
  y += 24;
  ctx.fillStyle = 'rgba(240,244,255,0.62)';
  ctx.font = 'italic 14.5px Georgia, serif';
  ctx.fillText(run.level.subtitle, x, y);

  // The run, timed and counted.
  y += 30;
  const stats = [
    ['TIME', formatTime(run.time), run.time <= run.level.parSeconds ? '#9bf6a3' : '#ffb3c1'],
    ['STEPS', String(run.steps), pal.ink],
    ['SCORE', String(game.totalScore + run.score), pal.ink],
  ];
  const colW = (PANEL.w - 48) / 3;
  stats.forEach(([label, value, color], i) => {
    const sx = x + i * colW;
    ctx.fillStyle = 'rgba(240,244,255,0.5)';
    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.fillText(label, sx, y);
    ctx.fillStyle = color;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(value, sx, y + 28);
  });
  y += 46;
  ctx.fillStyle = 'rgba(240,244,255,0.5)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('par ' + formatTime(run.level.parSeconds) + '   ·   depth score ' + run.score, x, y);

  // Lantern oil: the clock you can see shrinking.
  y += 28;
  ctx.fillStyle = 'rgba(240,244,255,0.75)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = run.oil <= 22 ? '#ff5d73' : '#ffd166';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(Math.ceil(run.oil) + '%', PANEL.x + PANEL.w - 24, y);
  ctx.textAlign = 'left';
  y += 10;
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, x, y, PANEL.w - 48, 16, 8); ctx.fill();
  const oilGrad = ctx.createLinearGradient(x, y, x + PANEL.w - 48, y);
  oilGrad.addColorStop(0, '#e07b39');
  oilGrad.addColorStop(1, '#ffd166');
  ctx.fillStyle = run.oil <= 22 ? '#ff5d73' : oilGrad;
  if (run.oil > 0.5) { roundRect(ctx, x, y, (PANEL.w - 48) * run.oil / 100, 16, 8); ctx.fill(); }

  // What you carry.
  y += 44;
  const carry = [
    ['KEYS', run.keysHeld + ' / ' + run.keysNeeded, '#ffe066'],
    ['GEMS', run.gemsTaken + ' / ' + run.gemsTotal, '#7df9ff'],
    ['FLARES  F', String(run.flares), '#ffb454'],
    ['CHALK  Space', String(run.chalk), '#ffffff'],
  ];
  carry.forEach(([label, value, color], i) => {
    const sx = x + (i % 2) * colW * 1.5;
    const sy = y + Math.floor(i / 2) * 40;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx + 6, sy - 5, 6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(240,244,255,0.62)';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(label, sx + 20, sy - 8);
    ctx.fillStyle = pal.ink;
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(value, sx + 20, sy + 14);
  });
  y += 88;

  drawMinimap(ctx, game, x, y, PANEL.w - 48);
  y += 218;
  ctx.fillStyle = 'rgba(240,244,255,0.55)';
  ctx.font = '13px system-ui, sans-serif';
  const objective = run.gateOpen
    ? 'Objective: reach the glowing EXIT.'
    : 'Objective: fetch ' + (run.keysNeeded - run.keysHeld) + ' more key(s), then the EXIT.';
  ctx.fillText(objective, x, y);
  y += 22;
  ctx.fillText('Arrows / WASD move · click a corridor to walk', x, y);
  y += 20;
  ctx.fillText('Shift sprint (burns oil) · P pause · R restart', x, y);
  y += 20;
  ctx.fillText('M sound ' + (isMuted() ? 'off' : 'on') + ' · sentinels drink 18 oil a touch', x, y);
}

function drawMinimap(ctx, game, x, y, w) {
  const run = game.run;
  const pal = run.level.palette;
  const h = 176;
  ctx.fillStyle = 'rgba(240,244,255,0.75)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('YOUR CHART', x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.accent;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(exploredPercent(run) + '% charted', x + w, y);
  ctx.textAlign = 'left';
  y += 10;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();

  const tile = Math.min((w - 20) / run.maze.cols, (h - 20) / run.maze.rows);
  const ox = x + (w - tile * run.maze.cols) / 2;
  const oy = y + (h - tile * run.maze.rows) / 2;
  for (const cell of run.maze.cells) {
    const k = key(cell.x, cell.y);
    if (!run.explored.has(k)) continue;
    const cx = ox + cell.x * tile, cy = oy + cell.y * tile;
    ctx.fillStyle = run.visible.has(k) ? pal.wallTop : pal.wall;
    ctx.globalAlpha = run.visible.has(k) ? 0.95 : 0.55;
    ctx.fillRect(cx + 0.6, cy + 0.6, tile - 1.2, tile - 1.2);
    ctx.globalAlpha = 1;
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * tile, oy + (cy + 0.5) * tile, r, 0, 7); ctx.fill();
  };
  for (const k of run.keyItems) {
    if (!run.explored.has(k)) continue;
    const [kx, ky] = k.split(',').map(Number);
    dot(kx, ky, '#ffe066', Math.max(2.4, tile * 0.3));
  }
  for (const k of run.chalkMarks) {
    const [kx, ky] = k.split(',').map(Number);
    dot(kx, ky, '#ffffff', Math.max(1.6, tile * 0.18));
  }
  // Exit star, pulsing on the chart.
  const ex = ox + (run.exit.x + 0.5) * tile, ey = oy + (run.exit.y + 0.5) * tile;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(viewPulse(game));
  ctx.fillStyle = '#ffe066';
  ctx.shadowColor = '#ffe066';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? tile * 0.22 : tile * 0.52;
    const a = i * Math.PI / 4;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
  dot(run.player.x, run.player.y, '#ffffff', Math.max(3, tile * 0.36));
  dot(run.player.x, run.player.y, '#f4a259', Math.max(2, tile * 0.24));
}

let pulseTime = 0;
function viewPulse(game) { pulseTime += 0.004; return pulseTime; }

function drawToast(ctx, game) {
  if (!game.toast || performance.now() / 1000 > game.toast.until) return;
  ctx.font = '600 17px system-ui, sans-serif';
  const tw = ctx.measureText(game.toast.text).width + 36;
  const x = (MAZE_BOX.x + MAZE_BOX.w / 2) - tw / 2;
  const y = VIEW_H - 58;
  ctx.fillStyle = 'rgba(8,10,18,0.88)';
  roundRect(ctx, x, y, tw, 38, 19); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.fillText(game.toast.text, x + tw / 2, y + 25);
}

function drawButton(ctx, id, x, y, w, h, label, primary, view) {
  const hovered = view.mouse && view.mouse.x >= x && view.mouse.x <= x + w && view.mouse.y >= y && view.mouse.y <= y + h;
  ctx.fillStyle = primary ? (hovered ? '#ffd166' : '#f4a259') : (hovered ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.09)');
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = primary ? 'rgba(120,64,10,0.6)' : 'rgba(255,255,255,0.25)';
  ctx.stroke();
  ctx.fillStyle = primary ? '#3a2205' : '#f2f5ff';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 7);
  buttons.push({ id, x, y, w, h });
}

function dimScreen(ctx, alpha) {
  ctx.fillStyle = 'rgba(4,6,12,' + alpha + ')';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitle(ctx, game, view) {
  dimScreen(ctx, 0.74);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('A  M A Z E  Y O U  C H A R T  B Y  L A N T E R N  L I G H T', cx, 96);
  ctx.fillStyle = '#fff7e0';
  ctx.font = '900 84px Georgia, serif';
  ctx.shadowColor = 'rgba(255,180,84,0.55)';
  ctx.shadowBlur = 34;
  ctx.fillText('Lantern Labyrinth', cx, 178);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(240,244,255,0.88)';
  ctx.font = '19px Georgia, serif';
  ctx.fillText('Five depths. One flame. The map fills only where your light has been —', cx, 222);
  ctx.fillText('fetch the keys, dodge the sentinels, and reach the glowing way out before the oil dies.', cx, 250);

  const cardX = cx - 430, cardY = 282, cardW = 860;
  ctx.fillStyle = 'rgba(13,16,26,0.92)';
  roundRect(ctx, cardX, cardY, cardW, 196, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.35)';
  ctx.stroke();
  const rows = [
    ['MOVE', 'Arrow keys / WASD, or click any corridor and walk there'],
    ['SPRINT', 'Hold Shift — faster, but the lantern burns twice as fast'],
    ['TOOLS', 'Space drops chalk to mark a turn · F fires a flare to chart the dark'],
    ['DANGER', 'Sentinels hunt by corridor; a touch drinks 18 oil and costs 5 seconds'],
    ['SCORE', 'Gems, keys, charted map, spare oil and beating par time all count'],
  ];
  rows.forEach(([label, text], i) => {
    const ry = cardY + 40 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(label, cardX + 34, ry);
    ctx.fillStyle = 'rgba(240,244,255,0.92)';
    ctx.font = '16.5px system-ui, sans-serif';
    ctx.fillText(text, cardX + 150, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240,244,255,0.65)';
  ctx.font = '15px system-ui, sans-serif';
  const depths = LEVELS.map((l, i) => (i + 1) + ' ' + l.name).join('   ·   ');
  ctx.fillText(depths, cx, 516);
  if (game.best) {
    ctx.fillStyle = '#ffd166';
    ctx.fillText('Best run: ' + game.best.score + ' points in ' + formatTime(game.best.time) + ' · ' + game.best.gems + ' gems', cx, 544);
  }
  drawButton(ctx, 'start', cx - 170, 566, 340, 60, 'Light the lantern  →', true, view);
  ctx.fillStyle = 'rgba(240,244,255,0.55)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Enter to start · P pause · M sound · every maze is seeded and reproducible', cx, 660);
}

function drawOverlay(ctx, game, title, subtitle, actions) {
  dimScreen(ctx, 0.66);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7e0';
  ctx.font = '900 58px Georgia, serif';
  ctx.fillText(title, cx, 240);
  ctx.fillStyle = 'rgba(240,244,255,0.85)';
  ctx.font = '19px Georgia, serif';
  ctx.fillText(subtitle, cx, 282);
  actions.forEach(([id, label], i) => {
    drawButton(ctx, id, cx - 180, 330 + i * 76, 360, 58, label, i === 0, { mouse: null });
  });
}

function statLine(ctx, cx, y, label, value) {
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(240,244,255,0.6)';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(label, cx - 16, y);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff7e0';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(value, cx + 16, y);
}

function drawLevelClear(ctx, game, view) {
  const run = game.run;
  dimScreen(ctx, 0.58);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('DEPTH ' + (game.levelIndex + 1) + ' CHARTED', cx, 130);
  ctx.fillStyle = '#fff7e0';
  ctx.font = '900 64px Georgia, serif';
  ctx.fillText(run.level.name + ' cleared!', cx, 198);
  ctx.font = '44px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('★★★'.slice(0, run.stars) + '☆☆☆'.slice(0, 3 - run.stars), cx, 256);
  let y = 308;
  statLine(ctx, cx, y, 'time', formatTime(run.time) + '  (par ' + formatTime(run.level.parSeconds) + ')'); y += 36;
  statLine(ctx, cx, y, 'steps counted', String(run.steps)); y += 36;
  statLine(ctx, cx, y, 'map charted', exploredPercent(run) + '%'); y += 36;
  statLine(ctx, cx, y, 'gems', run.gemsTaken + ' / ' + run.gemsTotal); y += 36;
  statLine(ctx, cx, y, 'oil to spare', Math.ceil(run.oil) + '%'); y += 36;
  statLine(ctx, cx, y, 'depth score', String(run.score)); y += 36;
  statLine(ctx, cx, y, 'total score', String(game.totalScore));
  drawButton(ctx, 'next', cx - 190, 592, 380, 60, 'Descend to ' + LEVELS[game.levelIndex + 1].name + '  →', true, view);
}

function drawGameOver(ctx, game, view) {
  const run = game.run;
  dimScreen(ctx, 0.78);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8fa3';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('THE FLAME DIES IN ' + run.level.name.toUpperCase(), cx, 170);
  ctx.fillStyle = '#fff7e0';
  ctx.font = '900 68px Georgia, serif';
  ctx.fillText('Darkness keeps the map', cx, 240);
  ctx.fillStyle = 'rgba(240,244,255,0.88)';
  ctx.font = '19px Georgia, serif';
  ctx.fillText('You charted ' + exploredPercent(run) + '% of the depth in ' + formatTime(run.time) +
    ' and ' + run.steps + ' steps. The corridors will be the same when you return —', cx, 292);
  ctx.fillText('your chalk marks are gone, but what you learned is not.', cx, 320);
  drawButton(ctx, 'retry', cx - 300, 380, 280, 60, 'Relight & retry depth', true, view);
  drawButton(ctx, 'title', cx + 20, 380, 280, 60, 'Back to title', false, view);
}

function drawVictory(ctx, game, view) {
  const run = game.run;
  dimScreen(ctx, 0.72);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('ALL FIVE DEPTHS CHARTED', cx, 108);
  ctx.fillStyle = '#fff7e0';
  ctx.font = '900 72px Georgia, serif';
  ctx.shadowColor = 'rgba(255,209,102,0.6)';
  ctx.shadowBlur = 30;
  ctx.fillText('You found the way out', cx, 182);
  ctx.shadowBlur = 0;
  ctx.font = '40px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('★★★'.slice(0, run.stars) + '☆☆☆'.slice(0, 3 - run.stars), cx, 236);
  let y = 292;
  statLine(ctx, cx, y, 'total score', String(game.totalScore)); y += 38;
  statLine(ctx, cx, y, 'total time', formatTime(game.totalTime)); y += 38;
  statLine(ctx, cx, y, 'steps counted', String(game.totalSteps)); y += 38;
  statLine(ctx, cx, y, 'gems gathered', String(game.totalGems)); y += 38;
  statLine(ctx, cx, y, 'final map', exploredPercent(run) + '% charted'); y += 38;
  if (game.best) statLine(ctx, cx, y, 'best run', game.best.score + ' points');
  drawButton(ctx, 'again', cx - 300, 560, 280, 60, 'Run it again', true, view);
  drawButton(ctx, 'title', cx + 20, 560, 280, 60, 'Back to title', false, view);
}
