// Maze forge: seeded perfect-maze carving, a little braiding for escape loops, and honest placement.
// Shards hide in dead ends (wrong turns pay), portals sit far apart (route changes), the gate is the
// farthest cell from the start by walking distance — never by straight-line luck.

import { makeSeededRandom, cellKey } from "./seeded-random.js";

export const DIRECTIONS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function forgeMaze(seedText, cols, rows) {
  const random = makeSeededRandom(seedText);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const cellAt = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Iterative recursive-backtracker: one winding tree of corridors, no unreachable cell.
  const stack = [cellAt(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRECTIONS
      .map((dir) => ({ dir, next: cellAt(current.x + dir.dx, current.y + dir.dy) }))
      .filter((option) => option.next && !option.next.visited);
    if (!options.length) { stack.pop(); continue; }
    const chosen = options[random.nextInt(options.length)];
    current.walls[chosen.dir.wall] = false;
    chosen.next.walls[chosen.dir.opposite] = false;
    chosen.next.visited = true;
    stack.push(chosen.next);
  }

  // Braid: knock through a few extra walls so a chased player can loop a warden instead of dying in a pocket.
  const braidCount = Math.floor(cols * rows * 0.07);
  for (let i = 0; i < braidCount; i++) {
    const cell = cells[random.nextInt(cells.length)];
    const dir = DIRECTIONS[random.nextInt(DIRECTIONS.length)];
    const next = cellAt(cell.x + dir.dx, cell.y + dir.dy);
    if (next) { cell.walls[dir.wall] = false; next.walls[dir.opposite] = false; }
  }
  for (const cell of cells) delete cell.visited;
  return { cols, rows, cells, cellAt };
}

export function openNeighbours(maze, cell) {
  const result = [];
  for (const dir of DIRECTIONS) {
    if (cell.walls[dir.wall]) continue;
    const next = maze.cellAt(cell.x + dir.dx, cell.y + dir.dy);
    if (next) result.push({ dir, cell: next });
  }
  return result;
}

export function walkingDistances(maze, fromCell) {
  const distance = new Map([[cellKey(fromCell.x, fromCell.y), 0]]);
  const queue = [fromCell];
  while (queue.length) {
    const current = queue.shift();
    const here = distance.get(cellKey(current.x, current.y));
    for (const { cell } of openNeighbours(maze, current)) {
      const key = cellKey(cell.x, cell.y);
      if (!distance.has(key)) { distance.set(key, here + 1); queue.push(cell); }
    }
  }
  return distance;
}

export function shortestPathCells(maze, fromCell, toCell) {
  const cameFrom = new Map([[cellKey(fromCell.x, fromCell.y), null]]);
  const queue = [fromCell];
  while (queue.length) {
    const current = queue.shift();
    if (current.x === toCell.x && current.y === toCell.y) break;
    for (const { cell } of openNeighbours(maze, current)) {
      const key = cellKey(cell.x, cell.y);
      if (!cameFrom.has(key)) { cameFrom.set(key, current); queue.push(cell); }
    }
  }
  if (!cameFrom.has(cellKey(toCell.x, toCell.y))) return [];
  const path = [];
  let cursor = toCell;
  while (cursor) { path.push(cursor); cursor = cameFrom.get(cellKey(cursor.x, cursor.y)); }
  return path.reverse();
}

function deadEndCells(maze) {
  return maze.cells.filter((cell) => openNeighbours(maze, cell).length === 1);
}

function spreadPicks(candidates, count, minGap) {
  const picked = [];
  for (const candidate of candidates) {
    if (picked.length >= count) break;
    if (picked.every((p) => Math.abs(p.x - candidate.x) + Math.abs(p.y - candidate.y) >= minGap)) {
      picked.push(candidate);
    }
  }
  if (picked.length < count) {
    for (const candidate of candidates) {
      if (picked.length >= count) break;
      if (!picked.includes(candidate)) picked.push(candidate);
    }
  }
  return picked;
}

export function placeDepthFeatures(maze, plan, seedText) {
  const random = makeSeededRandom(seedText + ":features");
  const start = maze.cellAt(0, maze.rows - 1);
  const fromStart = walkingDistances(maze, start);
  const byDistanceDesc = maze.cells.slice().sort(
    (a, b) => (fromStart.get(cellKey(b.x, b.y)) || 0) - (fromStart.get(cellKey(a.x, a.y)) || 0),
  );
  const gate = byDistanceDesc[0];
  const taken = new Set([cellKey(start.x, start.y), cellKey(gate.x, gate.y)]);
  const claim = (cell) => { taken.add(cellKey(cell.x, cell.y)); return cell; };
  const free = (cell) => !taken.has(cellKey(cell.x, cell.y));

  // Sun-shards: dead ends first, far from the start, spread so no single corner pays for the whole gate.
  const shardPool = random.shuffle(deadEndCells(maze).filter(free))
    .sort((a, b) => (fromStart.get(cellKey(b.x, b.y)) || 0) - (fromStart.get(cellKey(a.x, a.y)) || 0));
  let shards = spreadPicks(shardPool, plan.shardsPlaced, 5);
  if (shards.length < plan.shardsPlaced) {
    shards = shards.concat(spreadPicks(byDistanceDesc.filter((c) => free(c) && !shards.includes(c)),
      plan.shardsPlaced - shards.length, 4));
  }
  shards.forEach(claim);

  // Tide-portals: one near the drowned south-west, one in the far north-east, so the pair rewrites a route.
  const portalPool = maze.cells.filter(free);
  const southWest = portalPool.slice().sort((a, b) =>
    ((maze.rows - a.y) + a.x) - ((maze.rows - b.y) + b.x) || (fromStart.get(cellKey(a.x, a.y)) || 0) - (fromStart.get(cellKey(b.x, b.y)) || 0));
  const northEast = portalPool.slice().sort((a, b) =>
    (b.x + (maze.rows - b.y)) - (a.x + (maze.rows - a.y)));
  const portalA = claim(southWest.find((c) => (fromStart.get(cellKey(c.x, c.y)) || 0) >= 6) || southWest[0]);
  const portalB = claim(northEast.find((c) => free(c) && Math.abs(c.x - portalA.x) + Math.abs(c.y - portalA.y) > maze.cols * 0.7) || northEast[0]);

  // Braziers: mid-distance junctions, a reason to detour before the oil dies.
  const brazierPool = random.shuffle(maze.cells.filter((c) => free(c) && openNeighbours(maze, c).length >= 3));
  const braziers = spreadPicks(brazierPool, plan.braziers, 6);
  braziers.forEach(claim);

  // Wardens wake far from the start so the first minute teaches movement, not panic.
  const wardenPool = random.shuffle(byDistanceDesc.filter((c) => free(c) && (fromStart.get(cellKey(c.x, c.y)) || 0) > 14));
  const wardenSpawns = spreadPicks(wardenPool, plan.wardens, 7);

  return { start, gate, shards, portals: [portalA, portalB], braziers, wardenSpawns, fromStart };
}
