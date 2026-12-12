// maze.js — carving the labyrinth and reasoning about its corridors.
// A maze is a grid of cells; each cell knows which of its four walls stand.
// Generation is a recursive-backtracker walk, then a few walls are knocked
// through ("braiding") so loops exist and a wrong turn is a detour with a
// price, not always a dead end.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function key(x, y) { return x + ',' + y; }

export function carveMaze(cols, rows, rng, braidChance) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];

  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = rng.pick(options);
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.seen = true;
    stack.push(next);
  }

  // Braid: open extra loops, preferring dead ends, so routes can be chosen.
  for (const cell of cells) {
    const standing = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    const openCount = 4 - DIRS.filter((d) => cell.walls[d.wall]).length;
    const wantLoop = openCount <= 1 ? rng.chance(braidChance * 2.2) : rng.chance(braidChance * 0.35);
    if (wantLoop && standing.length) {
      const d = rng.pick(standing);
      cell.walls[d.wall] = false;
      at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
    }
  }
  for (const cell of cells) cell.seen = false;
  return { cols, rows, cells, at };
}

export function neighbours(maze, x, y, blocked) {
  const cell = maze.at(x, y);
  if (!cell) return [];
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (blocked && blocked.has(key(nx, ny))) continue;
    out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

// Breadth-first distances from one cell; the backbone of placement,
// pathfinding for mouse walks and sentinel hunting alike.
export function floodDistances(maze, sx, sy, blocked) {
  const dist = new Map([[key(sx, sy), 0]]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(key(cur.x, cur.y));
    for (const n of neighbours(maze, cur.x, cur.y, blocked)) {
      if (!dist.has(key(n.x, n.y))) {
        dist.set(key(n.x, n.y), d + 1);
        queue.push(n);
      }
    }
  }
  return dist;
}

export function findPath(maze, sx, sy, tx, ty, blocked) {
  if (sx === tx && sy === ty) return [];
  const cameFrom = new Map([[key(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of neighbours(maze, cur.x, cur.y, blocked)) {
      if (!cameFrom.has(key(n.x, n.y))) {
        cameFrom.set(key(n.x, n.y), cur);
        queue.push(n);
      }
    }
  }
  if (!cameFrom.has(key(tx, ty))) return null;
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === sx && cur.y === sy)) {
    path.push({ x: cur.x, y: cur.y });
    cur = cameFrom.get(key(cur.x, cur.y));
  }
  return path.reverse();
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
}

export function farthestCell(maze, dist, avoid) {
  let best = null, bestD = -1;
  for (const cell of maze.cells) {
    if (avoid && avoid.has(key(cell.x, cell.y))) continue;
    const d = dist.get(key(cell.x, cell.y));
    if (d !== undefined && d > bestD) { bestD = d; best = cell; }
  }
  return best;
}
