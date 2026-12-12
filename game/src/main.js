// main.js — wiring: canvas, keyboard, mouse, and the frame loop.
// Keyboard moves cell to cell; the mouse names a corridor and you walk
// there by the shortest charted route. Both are first-class ways to play.

import { createGame, startRun, startLevel, nextLevel, update, queueWalkTo, dropChalk, fireFlare, stageShot, toast } from './game.js';
import { draw, buttons, cellAtPoint, VIEW_W, VIEW_H } from './render.js';
import { ensureAudio, toggleMute, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'lantern-' + new Date().toISOString().slice(0, 10);
const game = createGame(seed);

const held = new Set();
const mouse = { x: -1, y: -1 };
let hover = null;
let scale = 1, offsetX = 0, offsetY = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  offsetX = (canvas.width - VIEW_W * scale) / 2;
  offsetY = (canvas.height - VIEW_H * scale) / 2;
}
addEventListener('resize', resize);
resize();

function toLogical(event) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return {
    x: (event.clientX * dpr - offsetX) / scale,
    y: (event.clientY * dpr - offsetY) / scale,
  };
}

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

function currentDir() {
  // The most recently pressed direction wins, so corners feel responsive.
  let dir = null;
  for (const code of held) if (KEY_DIRS[code]) dir = KEY_DIRS[code];
  return dir;
}

function announce(text) { status.textContent = text; }

function handleAction(id) {
  ensureAudio();
  sfx.click();
  if (id === 'start' || id === 'again') { startRun(game, 0); announce('Depth 1. Find the glowing exit.'); }
  else if (id === 'next') { nextLevel(game); announce('Depth ' + (game.levelIndex + 1) + '.'); }
  else if (id === 'retry' || id === 'restart') { startLevel(game, game.levelIndex); }
  else if (id === 'resume') { game.screen = 'playing'; }
  else if (id === 'title') { startRun(game, 0); game.screen = 'title'; }
}

addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code] || event.code === 'Space') event.preventDefault();
  ensureAudio();
  if (event.repeat) { held.add(event.code); return; }
  held.add(event.code);
  if (event.code === 'KeyM') toast(game, toggleMute() ? 'Sound off.' : 'Sound on.', 1.2);
  if (game.screen === 'title' && (event.code === 'Enter' || event.code === 'Space')) handleAction('start');
  else if (game.screen === 'levelclear' && event.code === 'Enter') handleAction('next');
  else if (game.screen === 'gameover' && event.code === 'Enter') handleAction('retry');
  else if (game.screen === 'victory' && event.code === 'Enter') handleAction('again');
  else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (game.screen === 'playing') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'playing';
  } else if (game.screen === 'playing') {
    if (event.code === 'Space') dropChalk(game);
    if (event.code === 'KeyF') fireFlare(game);
    if (event.code === 'KeyR') startLevel(game, game.levelIndex);
  } else if (game.screen === 'paused' && event.code === 'KeyR') {
    startLevel(game, game.levelIndex);
  }
});
addEventListener('keyup', (event) => held.delete(event.code));
addEventListener('blur', () => held.clear());

canvas.addEventListener('pointermove', (event) => {
  const point = toLogical(event);
  mouse.x = point.x; mouse.y = point.y;
  hover = game.run && game.screen === 'playing' ? cellAtPoint(game.run, point.x, point.y) : null;
});

canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  const point = toLogical(event);
  const button = buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (button) { handleAction(button.id); return; }
  if (game.screen !== 'playing' || !game.run) return;
  const cell = cellAtPoint(game.run, point.x, point.y);
  if (cell) queueWalkTo(game, cell.x, cell.y);
});

// Boot: a live depth behind the title, so the first thing seen is the game.
startRun(game, 1);
game.screen = 'title';
const shot = params.get('shot');
if (shot) stageShot(game, shot);

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!shot) {
    update(game, dt, { dir: currentDir(), sprint: held.has('ShiftLeft') || held.has('ShiftRight') });
  } else {
    update(game, 0, { dir: null, sprint: false });
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#07090f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  draw(ctx, game, { time: shot ? 12.5 : nowMs / 1000, mouse, hover });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
