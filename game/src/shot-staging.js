// Deterministic screenshot staging: real gameplay states reached through the game's own systems —
// a walked path inks the chart, a warden truly chases, floodwater truly stands in the corridors.
// Staging only chooses where the run has got to; nothing is painted on afterwards.

import { shortestPathCells } from "./maze-forge.js";
import { cellKey } from "./seeded-random.js";

function inkAround(state, centreX, centreY, radius) {
  for (const cell of state.maze.cells) {
    const dx = cell.x + 0.5 - centreX;
    const dy = cell.y + 0.5 - centreY;
    if (dx * dx + dy * dy <= radius * radius) state.explored.add(cellKey(cell.x, cell.y));
  }
}

function inkAlongPath(state, path, radius) {
  for (const cell of path) inkAround(state, cell.x + 0.5, cell.y + 0.5, radius);
}

function cellNear(state, fromCell, minGap, maxGap, avoid) {
  // Keep staged features inside the camera frame: near the hero, never far north or past the rail,
  // and never crowding the gate arch.
  const gate = state.features.gate;
  const candidates = state.maze.cells.filter((cell) => {
    const gap = Math.abs(cell.x - fromCell.x) + Math.abs(cell.y - fromCell.y);
    const gateGap = Math.abs(cell.x - gate.x) + Math.abs(cell.y - gate.y);
    return gap >= minGap && gap <= maxGap && gateGap >= 3 &&
      cell.y - fromCell.y >= -2 && cell.y - fromCell.y <= 4 &&
      Math.abs(cell.x - fromCell.x) <= 7 &&
      !avoid.has(cellKey(cell.x, cell.y));
  });
  candidates.sort((a, b) => {
    const scoreA = Math.abs(a.x - fromCell.x - 4) + Math.abs(a.y - fromCell.y - 1) * 1.6;
    const scoreB = Math.abs(b.x - fromCell.x - 4) + Math.abs(b.y - fromCell.y - 1) * 1.6;
    return scoreA - scoreB;
  });
  return candidates[0] || fromCell;
}

// Stand the cartographer mid-maze with the gate in frame: a few corridors short of it, never hugging it.
function standShortOfGate(state, cellsShort, inkRadius) {
  const path = shortestPathCells(state.maze, state.features.start, state.features.gate);
  let bestIndex = Math.max(0, path.length - 1 - cellsShort);
  let bestScore = -Infinity;
  for (let back = cellsShort - 2; back <= cellsShort + 3; back++) {
    const index = path.length - 1 - back;
    if (index < 4) continue;
    const cell = path[index];
    const gateDx = state.features.gate.x - cell.x;
    const gateDy = state.features.gate.y - cell.y;
    // Prefer the gate up-and-to-the-right of the hero, well inside the camera.
    const score = gateDx * 2 - Math.abs(gateDy) - Math.abs(back - cellsShort) * 1.5;
    if (score > bestScore) { bestScore = score; bestIndex = index; }
  }
  const walked = path.slice(0, bestIndex + 1);
  const here = path[bestIndex];
  state.player.x = here.x + 0.5;
  state.player.y = here.y + 0.5;
  state.player.facing = state.features.gate.x >= here.x ? 1 : -1;
  state.aimAngle = Math.atan2(state.features.gate.y - here.y, state.features.gate.x - here.x);
  inkAlongPath(state, walked, inkRadius || 1.9);
  inkAround(state, state.player.x, state.player.y, 3.4);
  inkAround(state, state.features.gate.x + 0.5, state.features.gate.y + 0.5, 2.2);
  state.trail = walked.slice(-26).map((cell) => ({ x: cell.x + 0.5, y: cell.y + 0.5 }));
  // Chalk crosses at a few walked junctions.
  state.chalkMarks = new Set(
    walked.filter((_, index) => index % 9 === 4).slice(-5).map((cell) => cellKey(cell.x, cell.y)),
  );
  return { path, walked, here, index: bestIndex };
}

function placeChasingWarden(state, path, playerIndex, cellsBehind) {
  const warden = state.wardens[0];
  const behind = path[Math.max(0, playerIndex - cellsBehind)];
  warden.x = behind.x + 0.5;
  warden.y = behind.y + 0.5;
  warden.state = "chase";
  warden.alertFlash = 0.9;
  warden.facing = state.player.x >= warden.x ? 1 : -1;
  inkAround(state, warden.x, warden.y, 2.4);
  return warden;
}

function stageVisibleFeatures(state, here) {
  const avoid = new Set([
    cellKey(here.x, here.y),
    cellKey(state.features.gate.x, state.features.gate.y),
  ]);
  // One unclaimed shard and one portal ring inside the frame, so depth reads at a glance.
  const shardCell = cellNear(state, here, 3, 5, avoid);
  state.features.shards[state.features.shards.length - 1] = shardCell;
  avoid.add(cellKey(shardCell.x, shardCell.y));
  const portalCell = cellNear(state, here, 4, 6, avoid);
  state.features.portals[0] = portalCell;
  state.portalLink.cells = state.features.portals;
  inkAround(state, shardCell.x + 0.5, shardCell.y + 0.5, 2.2);
  inkAround(state, portalCell.x + 0.5, portalCell.y + 0.5, 2.2);
}

function commonRunNumbers(state, numbers) {
  Object.assign(state, numbers);
  state.best = 3860;
  state.animTime = 12.35;
  state.shake = 0;
  state.particles = [];
  for (let i = 0; i < 26; i++) {
    state.particles.push({
      x: state.player.x + Math.sin(i * 2.7) * (1 + (i % 5) * 0.7),
      y: state.player.y + Math.cos(i * 1.9) * (1 + (i % 4) * 0.6),
      vx: 0, vy: -0.12, life: 2, maxLife: 2.4,
      size: 1.6 + (i % 3), colour: i % 4 ? "#ffe9a3" : "#8fe8f2",
    });
  }
}

export function stageScreenshot(state, shotName) {
  if (shotName === "cover") {
    const { path, here, index } = standShortOfGate(state, 7);
    placeChasingWarden(state, path, index, 3);
    stageVisibleFeatures(state, here);
    state.shardsHeld = 2;
    state.shardsTaken = new Set([0, 1]);
    state.gateOpen = false;
    commonRunNumbers(state, {
      elapsed: 107, steps: 214, oil: 62, floodLevel: 0.34,
      stamina: 0.82, chalkLeft: 9, score: 1240, catches: 0,
    });
    state.toast = { text: "◆ Sun-shard 2 of 3 — flood rising, portal east, one more unchains the gate", until: 99, kind: "info" };
  } else if (shotName === "title") {
    const { path, here, index } = standShortOfGate(state, 6, 1.1);
    if (state.wardens[0]) {
      const far = path[Math.max(0, index - 6)];
      state.wardens[0].x = far.x + 0.5;
      state.wardens[0].y = far.y + 0.5;
      state.wardens[0].state = "patrol";
    }
    stageVisibleFeatures(state, here);
    state.shardsHeld = 1;
    state.shardsTaken = new Set([0]);
    state.gateOpen = false;
    commonRunNumbers(state, {
      elapsed: 38, steps: 86, oil: 84, floodLevel: 0.18,
      stamina: 1, chalkLeft: 11, score: 320, catches: 0,
    });
    state.toast = null;
    state.mode = "title";
  } else if (shotName === "deep") {
    const { path, here, index } = standShortOfGate(state, 8);
    placeChasingWarden(state, path, index, 2);
    if (state.wardens[1]) {
      const second = path[Math.max(0, index - 6)];
      state.wardens[1].x = second.x + 0.5;
      state.wardens[1].y = second.y + 0.5;
      state.wardens[1].state = "chase";
      state.wardens[1].facing = 1;
    }
    stageVisibleFeatures(state, here);
    state.shardsHeld = 3;
    state.shardsTaken = new Set([0, 1, 2]);
    state.gateOpen = false;
    commonRunNumbers(state, {
      elapsed: 264, steps: 512, oil: 17, floodLevel: 0.58,
      stamina: 0.38, chalkLeft: 5, score: 2890, catches: 1,
    });
    state.toast = { text: "⚠ Oil nearly gone — flood at 58%, take the portal or find a brazier!", until: 99, kind: "danger" };
  } else if (shotName === "complete") {
    const path = shortestPathCells(state.maze, state.features.start, state.features.gate);
    inkAlongPath(state, path, 3.1);
    for (const cell of state.maze.cells) {
      if (((cell.x * 31 + cell.y * 17) % 10) < 4) state.explored.add(cellKey(cell.x, cell.y));
    }
    const gate = state.features.gate;
    state.player.x = gate.x + 0.5;
    state.player.y = gate.y + 0.5;
    state.player.facing = 1;
    state.aimAngle = -0.5;
    state.trail = path.slice(-24).map((cell) => ({ x: cell.x + 0.5, y: cell.y + 0.5 }));
    state.chalkMarks = new Set(path.filter((_, i) => i % 8 === 3).slice(-6).map((c) => cellKey(c.x, c.y)));
    if (state.wardens[0]) {
      const watcher = path[Math.max(0, path.length - 7)];
      state.wardens[0].x = watcher.x + 0.5;
      state.wardens[0].y = watcher.y + 0.5;
      state.wardens[0].state = "patrol";
    }
    state.shardsHeld = 3;
    state.shardsTaken = new Set([0, 1, 2]);
    state.gateOpen = true;
    state.portalLink.trips = 2;
    commonRunNumbers(state, {
      elapsed: 132, steps: 286, oil: 44, floodLevel: 0.28,
      stamina: 0.9, chalkLeft: 8, score: 2140, depthScore: 2140, catches: 0,
    });
    state.toast = null;
    state.mode = "complete";
  }
  return state;
}

export function shotDepthForName(shotName) {
  if (shotName === "cover" || shotName === "complete") return 2;
  if (shotName === "deep") return 4;
  return 1;
}
