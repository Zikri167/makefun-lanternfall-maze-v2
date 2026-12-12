// Lanternfall main: owns the run state and the frame loop, wires input to systems.
// Maze forging, flood/portals, wardens, audio, chart and rendering each live in their own module;
// this file is the conductor, not the orchestra.

import { depthPlan } from "./depth-biomes.js";
import { forgeMaze, placeDepthFeatures, openNeighbours } from "./maze-forge.js";
import {
  advanceFlood, floodDepthAtCell, wadingSpeedFactor,
  makePortalLink, portalTripDestination,
} from "./flood-and-portals.js";
import { wakeWarden, tickWarden, wardenHasCaughtPlayer } from "./warden-minds.js";
import { makeLanternAudio } from "./lantern-audio.js";
import { drawParchmentChart, exploredPercent } from "./parchment-chart.js";
import {
  LAYOUT, drawTopHud, drawObjectiveRail,
  drawTitlePanel, drawCompletePanel, drawGameOverPanel, drawPausedPanel,
} from "./hud-and-panels.js";
import { drawPlayArea, cameraForState } from "./maze-renderer.js";
import { stageScreenshot, shotDepthForName } from "./shot-staging.js";
import { cellKey, clampNumber, makeSeededRandom } from "./seeded-random.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const audio = makeLanternAudio();
const params = new URLSearchParams(window.location.search);
const shotName = params.get("shot");
const baseSeed = params.get("seed") || ("atlas-" + Math.floor(Date.now() / 86400000));

function loadBestScore() {
  try { return Number(window.localStorage.getItem("lanternfall-best") || 0) || 0; }
  catch { return 0; }
}
function saveBestScore(value) {
  try { window.localStorage.setItem("lanternfall-best", String(value)); } catch { /* private mode */ }
}

function createDepthState(depth, carriedScore) {
  const plan = depthPlan(depth);
  const seedText = baseSeed + ":depth:" + depth;
  const maze = forgeMaze(seedText, plan.cols, plan.rows);
  const features = placeDepthFeatures(maze, plan, seedText);
  const state = {
    mode: "playing",
    plan,
    maze,
    features,
    seedText,
    player: {
      x: features.start.x + 0.5, y: features.start.y + 0.5,
      vx: 0, vy: 0, facing: 1, moving: false, stepPhase: 0,
      invulnerableFor: 0, distanceWalked: 0,
    },
    wardens: features.wardenSpawns.map((spawn, index) => wakeWarden(spawn, index, seedText)),
    explored: new Set(),
    chalkMarks: new Set(),
    shardsTaken: new Set(),
    shardsHeld: 0,
    gateOpen: false,
    portalLink: makePortalLink(features.portals),
    oil: plan.oilStart,
    floodLevel: 0,
    floodWarnedAt: 0,
    elapsed: 0,
    steps: 0,
    stamina: 1,
    chalkLeft: plan.chalkStart,
    score: carriedScore,
    scoreAtDepthStart: carriedScore,
    depthScore: 0,
    best: loadBestScore(),
    catches: 0,
    aimAngle: -0.4,
    animTime: 0,
    shake: 0,
    toast: null,
    particles: [],
    trail: [],
    camera: { x: 0, y: 0 },
    lastCellKey: cellKey(features.start.x, features.start.y),
    draftCooldownUntil: 0,
    gateToastUntil: 0,
    brazierToastUntil: 0,
    footstepDistance: 0,
    dustRandom: makeSeededRandom(seedText + ":dust"),
  };
  markExploredAround(state, state.player.x, state.player.y, 3.4);
  return state;
}

let state = createDepthState(shotName ? shotDepthForName(shotName) : 1, 0);
if (!shotName) state.mode = "title";
if (shotName) stageScreenshot(state, shotName);
window.__lanternfall = { getState: () => state };

const keysDown = new Set();
const mouse = { x: 640, y: 360, inside: false };

function markExploredAround(current, centreX, centreY, radius) {
  for (const cell of current.maze.cells) {
    const dx = cell.x + 0.5 - centreX;
    const dy = cell.y + 0.5 - centreY;
    if (dx * dx + dy * dy <= radius * radius) current.explored.add(cellKey(cell.x, cell.y));
  }
}

function showToast(text, kind, seconds) {
  state.toast = { text, kind: kind || "info", until: state.animTime + (seconds || 3.2) };
}

function burstParticles(x, y, colour, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + state.dustRandom.nextFloat() * 0.5;
    const velocity = speed * (0.4 + state.dustRandom.nextFloat() * 0.8);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.35,
      life: 0.9, maxLife: 0.9,
      size: 2 + state.dustRandom.nextFloat() * 2.6,
      colour,
    });
  }
}

function playerCell() {
  return state.maze.cellAt(
    clampNumber(Math.floor(state.player.x), 0, state.maze.cols - 1),
    clampNumber(Math.floor(state.player.y), 0, state.maze.rows - 1),
  );
}

// Circle-versus-wall-segment collision: push the cartographer out of every nearby wall,
// which is what makes walls slide and corners forgive instead of snagging.
function collideWithWalls(player) {
  const radius = 0.27;
  const cellX = Math.floor(player.x);
  const cellY = Math.floor(player.y);
  for (let y = cellY - 1; y <= cellY + 1; y++) {
    for (let x = cellX - 1; x <= cellX + 1; x++) {
      const cell = state.maze.cellAt(x, y);
      if (!cell) continue;
      const segments = [];
      if (cell.walls.n) segments.push([x, y, x + 1, y]);
      if (cell.walls.s) segments.push([x, y + 1, x + 1, y + 1]);
      if (cell.walls.w) segments.push([x, y, x, y + 1]);
      if (cell.walls.e) segments.push([x + 1, y, x + 1, y + 1]);
      for (const [x1, y1, x2, y2] of segments) {
        const closestX = clampNumber(player.x, Math.min(x1, x2), Math.max(x1, x2));
        const closestY = clampNumber(player.y, Math.min(y1, y2), Math.max(y1, y2));
        let dx = player.x - closestX;
        let dy = player.y - closestY;
        const distance = Math.hypot(dx, dy);
        if (distance < radius && distance > 0.0001) {
          dx /= distance; dy /= distance;
          player.x = closestX + dx * radius;
          player.y = closestY + dy * radius;
        } else if (distance <= 0.0001) {
          player.y += radius;
        }
      }
    }
  }
  player.x = clampNumber(player.x, radius, state.maze.cols - radius);
  player.y = clampNumber(player.y, radius, state.maze.rows - radius);
}

function dropChalkMark() {
  if (state.mode !== "playing") return;
  const cell = playerCell();
  const key = cellKey(cell.x, cell.y);
  if (state.chalkMarks.has(key)) { showToast("✕ Chalk already marks this junction", "info", 1.6); return; }
  if (state.chalkLeft <= 0) { showToast("✕ No chalk left — trust the chart", "danger", 2); return; }
  state.chalkMarks.add(key);
  state.chalkLeft -= 1;
  audio.chalkScratch();
  burstParticles(state.player.x, state.player.y + 0.3, "#fff8dc", 7, 0.7);
  showToast("✕ Chalk dropped — " + state.chalkLeft + " left", "info", 1.6);
}

function computeLiveScore() {
  const depthPoints =
    state.shardsHeld * 250 +
    exploredPercent(state) * 4 +
    state.portalLink.trips * 60 -
    Math.floor(state.elapsed) * 2 -
    state.catches * 150;
  return Math.max(state.scoreAtDepthStart, state.scoreAtDepthStart + Math.max(0, depthPoints));
}

function finishDepth() {
  const parBonus = Math.max(0, Math.round((state.plan.parSeconds - state.elapsed) * 6));
  const oilBonus = Math.round(state.oil * 3);
  state.depthScore = 900 + state.shardsHeld * 250 + exploredPercent(state) * 5 + parBonus + oilBonus - state.catches * 150;
  state.score = state.scoreAtDepthStart + state.depthScore;
  if (state.score > state.best) { state.best = state.score; saveBestScore(state.best); }
  state.mode = "complete";
  audio.gateUnlock();
  audio.depthCharted();
  burstParticles(state.player.x, state.player.y, "#ffd94d", 42, 2.4);
  burstParticles(state.player.x, state.player.y, "#8fe8f2", 24, 1.7);
}

function endRunOilDied() {
  state.score = computeLiveScore();
  if (state.score > state.best) { state.best = state.score; saveBestScore(state.best); }
  state.mode = "gameover";
  audio.oilDied();
  showToast("The lantern gutters out…", "danger", 4);
}

function startDepth(depth, carriedScore) {
  const best = state.best;
  state = createDepthState(depth, carriedScore);
  state.best = Math.max(best, state.best);
  state.mode = "playing";
  audio.unlock();
  audio.startDrone();
  showToast(
    "Depth " + depth + " — " + state.plan.biome.name + ": gather " +
    state.plan.shardsNeeded + " sun-shards, mind the flood",
    "info", 3.6,
  );
}

function handleWardenCatch(warden) {
  state.catches += 1;
  state.elapsed += 8;
  state.oil = Math.max(1, state.oil - 12);
  state.shake = 1;
  state.player.invulnerableFor = 2.6;
  warden.state = "stunned";
  warden.patrolTimer = 3;
  // Thrown back along the breadcrumb trail — lost ground you can see and re-walk.
  const throwback = state.trail[Math.max(0, state.trail.length - 14)] || state.features.start;
  state.player.x = throwback.x ?? (throwback.x + 0.5);
  state.player.y = throwback.y ?? (throwback.y + 0.5);
  if (state.trail.length === 0) {
    state.player.x = state.features.start.x + 0.5;
    state.player.y = state.features.start.y + 0.5;
  }
  state.player.vx = 0; state.player.vy = 0;
  audio.caughtThud();
  audio.wardenSting();
  burstParticles(state.player.x, state.player.y, "#ff7a6b", 22, 1.8);
  showToast("⚠ Caught! +8 seconds, oil spilled, thrown back down the corridor", "danger", 3.4);
}

function updatePlaying(deltaSeconds) {
  state.elapsed += deltaSeconds;
  const player = state.player;
  const cell = playerCell();
  const wet = floodDepthAtCell(cell, state.maze, state.floodLevel);
  const wading = wadingSpeedFactor(cell, state.maze, state.floodLevel);

  // --- movement: acceleration, wall sliding, dash stamina, wading drag
  let inputX = 0;
  let inputY = 0;
  if (keysDown.has("a") || keysDown.has("arrowleft")) inputX -= 1;
  if (keysDown.has("d") || keysDown.has("arrowright")) inputX += 1;
  if (keysDown.has("w") || keysDown.has("arrowup")) inputY -= 1;
  if (keysDown.has("s") || keysDown.has("arrowdown")) inputY += 1;
  const inputLength = Math.hypot(inputX, inputY) || 1;
  const wantsDash = (keysDown.has("shift")) && state.stamina > 0.04 && (inputX || inputY);
  if (wantsDash) state.stamina = Math.max(0, state.stamina - deltaSeconds * 0.42);
  else state.stamina = Math.min(1, state.stamina + deltaSeconds * 0.24);
  const topSpeed = (wantsDash ? 5.3 : 3.15) * wading;
  const targetVx = (inputX / inputLength) * topSpeed * (inputX || inputY ? 1 : 0);
  const targetVy = (inputY / inputLength) * topSpeed * (inputX || inputY ? 1 : 0);
  const responsiveness = 1 - Math.exp(-deltaSeconds * 11);
  player.vx += (targetVx - player.vx) * responsiveness;
  player.vy += (targetVy - player.vy) * responsiveness;
  const beforeX = player.x;
  const beforeY = player.y;
  player.x += player.vx * deltaSeconds;
  player.y += player.vy * deltaSeconds;
  collideWithWalls(player);
  const moved = Math.hypot(player.x - beforeX, player.y - beforeY);
  player.moving = moved > 0.0015;
  if (player.moving) {
    player.distanceWalked += moved;
    player.stepPhase += moved * 3.4;
    state.steps = Math.floor(player.distanceWalked * 2);
    state.footstepDistance += moved;
    if (state.footstepDistance > 0.55) {
      state.footstepDistance = 0;
      audio.footstep(wet > 0.35);
      if (wet > 0.35) burstParticles(player.x, player.y + 0.3, "#9fe6ff", 4, 0.6);
    }
    if (Math.abs(player.vx) > 0.25) player.facing = player.vx > 0 ? 1 : -1;
    const lastTrail = state.trail[state.trail.length - 1];
    if (!lastTrail || Math.hypot(player.x - lastTrail.x, player.y - lastTrail.y) > 0.55) {
      state.trail.push({ x: player.x, y: player.y });
      if (state.trail.length > 220) state.trail.shift();
    }
  }
  if (player.invulnerableFor > 0) player.invulnerableFor -= deltaSeconds;
  markExploredAround(state, player.x, player.y, 3.4);

  // --- mouse aim: the lantern cone follows the cursor in world space
  const camera = cameraForState(state);
  const playerScreenX = LAYOUT.play.x + player.x * LAYOUT.tile - camera.x;
  const playerScreenY = LAYOUT.play.y + player.y * LAYOUT.tile - camera.y;
  if (mouse.inside) state.aimAngle = Math.atan2(mouse.y - playerScreenY, mouse.x - playerScreenX);

  // --- flood: rises on schedule, warns at thresholds, wading eats extra oil
  const previousFlood = state.floodLevel;
  state.floodLevel = advanceFlood(state.floodLevel, state.elapsed, state.plan, deltaSeconds);
  for (const threshold of [0.25, 0.5, 0.75]) {
    if (previousFlood < threshold && state.floodLevel >= threshold) {
      audio.floodWarning();
      showToast("≈ Tide flood at " + Math.round(threshold * 100) + "% — dry routes and portals gain value", "danger", 3.4);
    }
  }

  // --- oil: burns always, faster in floodwater, braziers refill
  state.oil -= (state.plan.oilDrainPerSecond + wet * 0.55) * deltaSeconds;
  for (const brazier of state.features.braziers) {
    const gap = Math.hypot(player.x - (brazier.x + 0.5), player.y - (brazier.y + 0.5));
    if (gap < 0.95 && state.oil < 100) {
      const wasLow = state.oil < 45;
      state.oil = Math.min(100, state.oil + 20 * deltaSeconds);
      if (wasLow && state.animTime > state.brazierToastUntil) {
        state.brazierToastUntil = state.animTime + 6;
        audio.brazierFlare();
        showToast("🔥 Brazier warmth — lantern oil refilling", "info", 2.2);
      }
    }
  }
  if (state.oil <= 0) { state.oil = 0; endRunOilDied(); return; }

  // --- portals: step into a ring, arrive at its twin
  const trip = portalTripDestination(state.portalLink, player.x, player.y, state.animTime);
  if (trip) {
    burstParticles(player.x, player.y, "#c79bff", 26, 1.9);
    player.x = trip.x;
    player.y = trip.y;
    player.vx = 0; player.vy = 0;
    markExploredAround(state, player.x, player.y, 3.4);
    burstParticles(player.x, player.y, "#e6ccff", 26, 1.9);
    audio.portalWash();
    showToast("◎ Tide-portal — the maze folds; you are elsewhere now", "info", 2.6);
  }

  // --- shards and the gate
  state.features.shards.forEach((shard, index) => {
    if (state.shardsTaken.has(index)) return;
    if (Math.hypot(player.x - (shard.x + 0.5), player.y - (shard.y + 0.5)) < 0.58) {
      state.shardsTaken.add(index);
      state.shardsHeld += 1;
      audio.shardChime(state.shardsHeld);
      burstParticles(shard.x + 0.5, shard.y + 0.5, "#4fe8f2", 24, 1.7);
      if (state.shardsHeld >= state.plan.shardsNeeded && !state.gateOpen) {
        state.gateOpen = true;
        audio.gateUnlock();
        showToast("★ The gold gate unchains — follow its beam and escape!", "info", 3.6);
      } else {
        showToast("◆ Sun-shard " + state.shardsHeld + " of " + state.plan.shardsNeeded + " — dead ends pay", "info", 2.6);
      }
    }
  });
  const gateGap = Math.hypot(player.x - (state.features.gate.x + 0.5), player.y - (state.features.gate.y + 0.5));
  if (gateGap < 0.62) {
    if (state.gateOpen) { finishDepth(); return; }
    if (state.animTime > state.gateToastUntil) {
      state.gateToastUntil = state.animTime + 4;
      showToast("🔒 Chained — " + (state.plan.shardsNeeded - state.shardsHeld) + " more sun-shard(s) from dead ends", "danger", 2.6);
    }
  }

  // --- dead-end cold draft: the maze warns you before you waste oil
  const currentKey = cellKey(cell.x, cell.y);
  if (currentKey !== state.lastCellKey) {
    state.lastCellKey = currentKey;
    const isDeadEnd = openNeighbours(state.maze, cell).length === 1;
    const holdsShard = state.features.shards.some((s) => s.x === cell.x && s.y === cell.y);
    if (isDeadEnd && !holdsShard && state.animTime > state.draftCooldownUntil) {
      state.draftCooldownUntil = state.animTime + 7;
      audio.coldDraft();
      showToast("❄ Cold draft — dead end. Chalk it and turn back", "info", 2.2);
    }
  }

  // --- wardens
  for (const warden of state.wardens) {
    const wardenCell = state.maze.cellAt(
      clampNumber(Math.floor(warden.x), 0, state.maze.cols - 1),
      clampNumber(Math.floor(warden.y), 0, state.maze.rows - 1),
    );
    const beforeState = warden.state;
    tickWarden(warden, {
      maze: state.maze,
      playerCell: cell,
      lanternLit: state.oil > 4,
      smellRadius: 7,
      wadingFactor: wadingSpeedFactor(wardenCell, state.maze, state.floodLevel),
    }, deltaSeconds);
    if (warden.state === "chase" && beforeState !== "chase") audio.wardenSting();
    if (wardenHasCaughtPlayer(warden, player)) { handleWardenCatch(warden); break; }
  }

  state.score = computeLiveScore();
  if (state.score > state.best) state.best = state.score;
}

function updateAmbient(deltaSeconds) {
  if (state.shake > 0) state.shake = Math.max(0, state.shake - deltaSeconds * 2.6);
  for (const particle of state.particles) {
    particle.life -= deltaSeconds;
    particle.x += particle.vx * deltaSeconds;
    particle.y += particle.vy * deltaSeconds;
    particle.vy -= deltaSeconds * 0.25;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  // Drifting dust motes in the lantern light.
  if (state.dustRandom.nextFloat() < deltaSeconds * 7) {
    state.particles.push({
      x: state.player.x + state.dustRandom.range(-3.4, 3.4),
      y: state.player.y + state.dustRandom.range(-2.6, 2.6),
      vx: state.dustRandom.range(-0.08, 0.08),
      vy: state.dustRandom.range(-0.14, -0.03),
      life: 2.6, maxLife: 2.6,
      size: 1.4 + state.dustRandom.nextFloat() * 1.8,
      colour: "#ffe9a3",
    });
  }
}

function render() {
  ctx.fillStyle = "#07222d";
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  // Right rail backdrop.
  const railGradient = ctx.createLinearGradient(LAYOUT.rail.x, 0, LAYOUT.width, 0);
  railGradient.addColorStop(0, "#082b39");
  railGradient.addColorStop(1, "#051c26");
  ctx.fillStyle = railGradient;
  ctx.fillRect(LAYOUT.rail.x, LAYOUT.hudHeight, LAYOUT.rail.w, LAYOUT.rail.h);
  ctx.fillStyle = "#e8b85c";
  ctx.fillRect(LAYOUT.rail.x, LAYOUT.hudHeight, 2, LAYOUT.rail.h);

  drawPlayArea(ctx, state);
  drawParchmentChart(ctx, state, LAYOUT.chart);
  drawObjectiveRail(ctx, state);
  drawTopHud(ctx, state);

  if (state.mode === "title") drawTitlePanel(ctx, state);
  else if (state.mode === "complete") drawCompletePanel(ctx, state);
  else if (state.mode === "gameover") drawGameOverPanel(ctx, state);
  else if (state.mode === "paused") drawPausedPanel(ctx, state);
}

let lastTimestamp = performance.now();
function frameLoop(timestamp) {
  const deltaSeconds = Math.min(0.033, (timestamp - lastTimestamp) / 1000 || 0.016);
  lastTimestamp = timestamp;
  if (!shotName) {
    state.animTime += deltaSeconds;
    if (state.mode === "playing") updatePlaying(deltaSeconds);
    updateAmbient(deltaSeconds);
  }
  render();
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);

// --- input wiring
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  audio.unlock();
  if (key === "enter") {
    if (state.mode === "title") startDepth(1, 0);
    else if (state.mode === "complete") startDepth(state.plan.depth + 1, state.score);
    else if (state.mode === "gameover") startDepth(1, 0);
    return;
  }
  if (key === "p" || key === "escape") {
    if (state.mode === "playing") state.mode = "paused";
    else if (state.mode === "paused") state.mode = "playing";
    return;
  }
  if (key === "r" && (state.mode === "playing" || state.mode === "paused")) {
    startDepth(state.plan.depth, state.scoreAtDepthStart);
    return;
  }
  if (key === "m") {
    const muted = audio.toggleMute();
    showToast(muted ? "🔇 Sound muted (M)" : "🔊 Sound on (M)", "info", 1.6);
    return;
  }
  if (key === " " || key === "e") { dropChalkMark(); return; }
  keysDown.add(key === "shift" ? "shift" : key);
});
window.addEventListener("keyup", (event) => {
  keysDown.delete(event.key.toLowerCase());
});
canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * LAYOUT.width;
  mouse.y = ((event.clientY - rect.top) / rect.height) * LAYOUT.height;
  mouse.inside = true;
});
canvas.addEventListener("mouseleave", () => { mouse.inside = false; });
canvas.addEventListener("mousedown", () => {
  audio.unlock();
  audio.startDrone();
  if (state.mode === "title") startDepth(1, 0);
  else if (state.mode === "complete") startDepth(state.plan.depth + 1, state.score);
  else if (state.mode === "gameover") startDepth(1, 0);
  else if (state.mode === "paused") state.mode = "playing";
  else dropChalkMark();
});
