// Warden minds: hooded patrols that walk the corridors, smell lantern light, and hunt by pathfinding.
// A catch costs time and oil and throws the cartographer back — a wrong turn has teeth.

import { shortestPathCells } from "./maze-forge.js";
import { makeSeededRandom } from "./seeded-random.js";

export function wakeWarden(spawnCell, index, seedText) {
  const random = makeSeededRandom(seedText + ":warden:" + index);
  return {
    x: spawnCell.x + 0.5,
    y: spawnCell.y + 0.5,
    home: spawnCell,
    state: "patrol", // patrol | chase | stunned
    path: [],
    pathIndex: 0,
    repathTimer: random.range(0, 0.6),
    patrolTimer: 0,
    speed: 1.55 + index * 0.07,
    random,
    facing: 1,
    alertFlash: 0,
  };
}

function followPath(warden, deltaSeconds, speedFactor) {
  if (warden.pathIndex >= warden.path.length) return true;
  const target = warden.path[warden.pathIndex];
  const tx = target.x + 0.5;
  const ty = target.y + 0.5;
  const dx = tx - warden.x;
  const dy = ty - warden.y;
  const distance = Math.hypot(dx, dy);
  const step = warden.speed * speedFactor * deltaSeconds;
  if (distance < Math.max(0.04, step)) {
    warden.x = tx; warden.y = ty; warden.pathIndex += 1;
    return warden.pathIndex >= warden.path.length;
  }
  warden.x += (dx / distance) * step;
  warden.y += (dy / distance) * step;
  if (Math.abs(dx) > 0.02) warden.facing = dx > 0 ? 1 : -1;
  return false;
}

// One warden tick. `senses` carries the maze, the player's cell and whether lantern light betrays them.
export function tickWarden(warden, senses, deltaSeconds) {
  if (warden.alertFlash > 0) warden.alertFlash -= deltaSeconds;
  if (warden.state === "stunned") {
    warden.patrolTimer -= deltaSeconds;
    if (warden.patrolTimer <= 0) warden.state = "patrol";
    return "stunned";
  }
  const wardenCell = senses.maze.cellAt(Math.floor(warden.x), Math.floor(warden.y)) || warden.home;
  const cellGap = Math.abs(wardenCell.x - senses.playerCell.x) + Math.abs(wardenCell.y - senses.playerCell.y);
  const smellsLight = senses.lanternLit && cellGap <= senses.smellRadius;
  const wasChasing = warden.state === "chase";
  warden.state = smellsLight ? "chase" : "patrol";
  if (warden.state === "chase" && !wasChasing) warden.alertFlash = 0.9;

  warden.repathTimer -= deltaSeconds;
  if (warden.state === "chase" && warden.repathTimer <= 0) {
    warden.path = shortestPathCells(senses.maze, wardenCell, senses.playerCell).slice(1);
    warden.pathIndex = 0;
    warden.repathTimer = 0.45;
  }
  if (warden.state === "patrol" && (warden.pathIndex >= warden.path.length)) {
    const wander = senses.maze.cells[warden.random.nextInt(senses.maze.cells.length)];
    warden.path = shortestPathCells(senses.maze, wardenCell, wander).slice(1, 9);
    warden.pathIndex = 0;
  }
  const speedFactor = (warden.state === "chase" ? 1.28 : 0.72) * senses.wadingFactor;
  followPath(warden, deltaSeconds, speedFactor);
  return warden.state;
}

export function wardenHasCaughtPlayer(warden, player) {
  if (warden.state === "stunned" || player.invulnerableFor > 0) return false;
  const dx = warden.x - player.x;
  const dy = warden.y - player.y;
  return dx * dx + dy * dy < 0.22;
}
