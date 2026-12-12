// HUD, objective rail and overlay panels. Panels hug the left edge and stay compact on purpose:
// the maze, the chart and the gate beam must dominate every frame, title screen included.

import { formatClock } from "./depth-biomes.js";
import { floodPercent } from "./flood-and-portals.js";
import { exploredPercent } from "./parchment-chart.js";

export const LAYOUT = {
  width: 1280,
  height: 720,
  hudHeight: 64,
  play: { x: 0, y: 64, w: 928, h: 656 },
  rail: { x: 928, y: 64, w: 352, h: 656 },
  chart: { x: 942, y: 76, w: 324, h: 336 },
  tile: 46,
};

export function objectiveText(state) {
  if (state.gateOpen) return "Reach the OPEN gold gate — follow its beam and escape!";
  const missing = state.plan.shardsNeeded - state.shardsHeld;
  if (missing > 0) {
    return "Gather " + missing + " more sun-shard" + (missing === 1 ? "" : "s") +
      " from dead ends to unchain the gate";
  }
  return "The gate is unchained — run for the gold beam!";
}

function panelPath(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function statBlock(ctx, label, value, x, colour) {
  ctx.textAlign = "left";
  ctx.fillStyle = "#8fb8bc";
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText(label, x, 22);
  ctx.fillStyle = colour || "#f5ecd2";
  ctx.font = "bold 25px Georgia, serif";
  ctx.fillText(value, x, 52);
}

export function drawTopHud(ctx, state) {
  const gradient = ctx.createLinearGradient(0, 0, 0, LAYOUT.hudHeight);
  gradient.addColorStop(0, "#0a3342");
  gradient.addColorStop(1, "#06222e");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.hudHeight);
  ctx.fillStyle = "#e8b85c";
  ctx.fillRect(0, LAYOUT.hudHeight - 2, LAYOUT.width, 2);

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd94d";
  ctx.font = "bold 26px Georgia, serif";
  ctx.fillText("LANTERNFALL", 16, 32);
  ctx.fillStyle = "#9fd8d4";
  ctx.font = "italic 13px Georgia, serif";
  ctx.fillText(state.plan.biome.name, 17, 54);

  statBlock(ctx, "DEPTH", String(state.plan.depth), 252, "#ffd94d");
  statBlock(ctx, "TIME", formatClock(state.elapsed), 322);
  statBlock(ctx, "STEPS", String(state.steps), 414);
  statBlock(ctx, "PAR", formatClock(state.plan.parSeconds), 492, "#b9d6d2");

  // Shard pips.
  ctx.fillStyle = "#8fb8bc";
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText("SUN-SHARDS", 572, 22);
  for (let i = 0; i < state.plan.shardsNeeded; i++) {
    const px = 584 + i * 26;
    const py = 40;
    ctx.beginPath();
    ctx.moveTo(px, py - 11); ctx.lineTo(px + 8, py); ctx.lineTo(px, py + 11); ctx.lineTo(px - 8, py);
    ctx.closePath();
    if (i < state.shardsHeld) { ctx.fillStyle = "#4fe8f2"; ctx.fill(); }
    ctx.strokeStyle = "#4fe8f2"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.fillStyle = "#4fe8f2";
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText(state.shardsHeld + "/" + state.plan.shardsNeeded, 584 + state.plan.shardsNeeded * 26 + 4, 49);

  // Oil gauge.
  const oilX = 806;
  ctx.fillStyle = "#8fb8bc";
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText("LANTERN OIL", oilX, 22);
  panelPath(ctx, oilX, 30, 128, 15, 7);
  ctx.fillStyle = "#12262e"; ctx.fill();
  const oilFraction = Math.max(0, Math.min(1, state.oil / 100));
  if (oilFraction > 0.02) {
    panelPath(ctx, oilX + 2, 32, 124 * oilFraction, 11, 5);
    ctx.fillStyle = state.oil < 22 ? "#ff5a4d" : state.oil < 45 ? "#ff9d3c" : "#ffd94d";
    ctx.fill();
  }
  ctx.fillStyle = "#f5ecd2";
  ctx.font = "bold 19px Georgia, serif";
  ctx.fillText(String(Math.ceil(state.oil)), oilX + 136, 45);

  statBlock(ctx, "FLOOD", floodPercent(state.floodLevel) + "%", 1006, "#8fd8ff");
  statBlock(ctx, "SCORE", String(state.score), 1086, "#ffd94d");
  statBlock(ctx, "BEST", String(state.best), 1180, "#b9d6d2");
}

export function drawObjectiveRail(ctx, state) {
  const x = LAYOUT.rail.x + 14;
  const w = LAYOUT.rail.w - 28;
  let y = 424;

  panelPath(ctx, x, y, w, 74, 12);
  ctx.fillStyle = state.gateOpen ? "rgba(92,64,8,.92)" : "rgba(8,52,66,.94)";
  ctx.fill();
  ctx.strokeStyle = state.gateOpen ? "#ffd94d" : "#37b8c4";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = state.gateOpen ? "#ffd94d" : "#5fe8f2";
  ctx.font = "bold 12px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("OBJECTIVE", x + 16, y + 22);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 17px Georgia, serif";
  wrapText(ctx, objectiveText(state), x + 16, y + 45, w - 58, 20, 2);
  // Arrow toward the gate, relative to the cartographer.
  const gateAngle = Math.atan2(
    state.features.gate.y + 0.5 - state.player.y,
    state.features.gate.x + 0.5 - state.player.x,
  );
  ctx.save();
  ctx.translate(x + w - 28, y + 40);
  ctx.rotate(gateAngle);
  ctx.fillStyle = state.gateOpen ? "#ffd94d" : "#5fe8f2";
  ctx.beginPath();
  ctx.moveTo(15, 0); ctx.lineTo(-9, -9); ctx.lineTo(-4, 0); ctx.lineTo(-9, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  y += 80;

  // Stamina + chalk + flood meter on one honest row each.
  ctx.fillStyle = "#8fb8bc";
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText("DASH STAMINA (SHIFT)", x, y + 12);
  panelPath(ctx, x, y + 18, 196, 11, 5);
  ctx.fillStyle = "#12262e"; ctx.fill();
  panelPath(ctx, x + 2, y + 20, 192 * Math.max(0, Math.min(1, state.stamina)), 7, 3);
  ctx.fillStyle = "#7de08a"; ctx.fill();
  ctx.fillStyle = "#f5ecd2";
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillText("✕ chalk × " + state.chalkLeft, x + 212, y + 29);
  y += 37;

  ctx.fillStyle = "#8fb8bc";
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText("TIDE FLOOD — WADING SLOWS YOU + EATS OIL", x, y + 12);
  panelPath(ctx, x, y + 18, 196, 11, 5);
  ctx.fillStyle = "#12262e"; ctx.fill();
  if (state.floodLevel > 0.01) {
    panelPath(ctx, x + 2, y + 20, 192 * state.floodLevel, 7, 3);
    ctx.fillStyle = "#3fa9e0"; ctx.fill();
  }
  ctx.fillStyle = "#8fd8ff";
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillText("≈ " + floodPercent(state.floodLevel) + "%", x + 212, y + 29);
  y += 37;

  const chasing = state.wardens.some((warden) => warden.state === "chase");
  if (chasing || state.oil < 22 || state.floodLevel > 0.45) {
    panelPath(ctx, x, y, w, 34, 9);
    ctx.fillStyle = chasing ? "rgba(120,18,14,.95)" : "rgba(96,58,8,.95)";
    ctx.fill();
    ctx.strokeStyle = chasing ? "#ff7a6b" : "#ffb35c";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15.5px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(
      chasing ? "⚠ A WARDEN HAS YOUR LIGHT — RUN" :
        state.oil < 22 ? "⚠ OIL NEARLY GONE — FIND A BRAZIER" : "⚠ TIDE RISING — TAKE A PORTAL",
      x + w / 2, y + 22,
    );
    ctx.textAlign = "left";
    y += 40;
  }

  ctx.fillStyle = "#cfe4e2";
  ctx.font = "13.5px Georgia, serif";
  const lines = [
    "WASD / arrows — walk (walls slide)",
    "Mouse aims lantern · Click / Space — chalk ✕",
    "Shift — dash · Violet rings — tide-portals",
    "P pause · R restart · M mute · Braziers refill oil",
  ];
  lines.forEach((line, index) => ctx.fillText(line, x, y + 14 + index * 18));
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "";
  let drawn = 0;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + drawn * lineHeight);
      drawn += 1;
      if (drawn >= maxLines) return;
      line = word;
    } else line = trial;
  }
  if (line && drawn < maxLines) ctx.fillText(line, x, y + drawn * lineHeight);
}

function goldButton(ctx, x, y, w, label) {
  const gradient = ctx.createLinearGradient(x, y, x, y + 46);
  gradient.addColorStop(0, "#ffe27a");
  gradient.addColorStop(1, "#e8a83c");
  panelPath(ctx, x, y, w, 46, 23);
  ctx.fillStyle = gradient; ctx.fill();
  ctx.strokeStyle = "#7a5410"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#3d2a05";
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + 30);
  ctx.textAlign = "left";
}

// Compact left-edge title card: maze, chart and gate beam stay visible around it.
export function drawTitlePanel(ctx, state) {
  const x = 26, y = 118, w = 408, h = 540;
  panelPath(ctx, x, y, w, h, 18);
  ctx.fillStyle = "rgba(5,36,48,.93)";
  ctx.fill();
  ctx.strokeStyle = "#e8b85c"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd94d";
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText("LANTERNFALL", x + w / 2, y + 62);
  ctx.fillStyle = "#7fe8e0";
  ctx.font = "italic 17px Georgia, serif";
  ctx.fillText("Chart the flooded atlas. Outrun the wardens.", x + w / 2, y + 90);
  ctx.fillStyle = "#e8f2ee";
  ctx.font = "15.5px Georgia, serif";
  ctx.textAlign = "left";
  wrapText(ctx,
    "Each depth is a new seeded maze. Gather sun-shards from dead ends to unchain the gold gate, " +
    "ink the parchment chart as you walk, and escape before the oil dies — while the tide floods in " +
    "from the south-west and violet tide-portals rewrite your route.",
    x + 30, y + 124, w - 60, 21, 6);

  const rows = [
    ["WASD / ←↑↓→", "walk — walls slide"],
    ["Mouse + Click", "aim lantern · drop chalk ✕"],
    ["Shift", "dash on stamina"],
    ["≈ Flood", "tidewater slows you and eats oil"],
    ["◎ Portals", "violet rings trade maze sides"],
    ["Braziers", "stand close to refill lantern oil"],
    ["Wardens", "caught = +8s, lost oil, thrown back"],
    ["P · R · M", "pause · restart depth · mute"],
  ];
  rows.forEach(([key, meaning], index) => {
    const rowY = y + 262 + index * 27;
    ctx.fillStyle = "#ffd94d";
    ctx.font = "bold 15px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(key, x + 138, rowY);
    ctx.fillStyle = "#dceeea";
    ctx.font = "15px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(meaning, x + 152, rowY);
  });

  goldButton(ctx, x + 44, y + h - 82, w - 88, "▶  BEGIN DEPTH 1  (Enter)");
  ctx.fillStyle = "#9fc6c9";
  ctx.font = "italic 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Best score on this chart table: " + state.best, x + w / 2, y + h - 18);
  ctx.textAlign = "left";
}

export function drawCompletePanel(ctx, state) {
  const x = 70, y = 128, w = 520, h = 492;
  panelPath(ctx, x, y, w, h, 18);
  ctx.fillStyle = "rgba(5,36,48,.94)";
  ctx.fill();
  ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd94d";
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText("DEPTH " + state.plan.depth + " CHARTED!", x + w / 2, y + 62);
  ctx.fillStyle = "#7fe8e0";
  ctx.font = "italic 16.5px Georgia, serif";
  ctx.fillText("The gate sighs open. Below, the atlas turns another page…", x + w / 2, y + 92);
  const stats = [
    ["Time (par " + formatClock(state.plan.parSeconds) + ")", formatClock(state.elapsed)],
    ["Steps taken (par " + state.plan.parSteps + ")", String(state.steps)],
    ["Sun-shards gathered", state.shardsHeld + " / " + state.plan.shardsPlaced],
    ["Parchment inked", exploredPercent(state) + "%"],
    ["Tide survived", floodPercent(state.floodLevel) + "% flood"],
    ["Portal trips · Warden catches", state.portalLink.trips + " · " + state.catches],
    ["Depth score", String(state.depthScore)],
    ["Total score", String(state.score)],
  ];
  stats.forEach(([label, value], index) => {
    const rowY = y + 138 + index * 36;
    ctx.fillStyle = "#cfe4e2";
    ctx.font = "16.5px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 64, rowY);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 19px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(value, x + w - 64, rowY);
    ctx.strokeStyle = "rgba(232,184,92,.28)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 64, rowY + 10); ctx.lineTo(x + w - 64, rowY + 10); ctx.stroke();
  });
  goldButton(ctx, x + 70, y + h - 72, w - 140, "▼  DESCEND TO DEPTH " + (state.plan.depth + 1) + "  (Enter)");
  ctx.textAlign = "left";
}

export function drawGameOverPanel(ctx, state) {
  const x = 92, y = 150, w = 560, h = 430;
  panelPath(ctx, x, y, w, h, 18);
  ctx.fillStyle = "rgba(26,10,12,.94)";
  ctx.fill();
  ctx.strokeStyle = "#ff7a6b"; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffb3a3";
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText("THE LIGHT DIES", x + w / 2, y + 64);
  ctx.fillStyle = "#e8d8d2";
  ctx.font = "italic 16.5px Georgia, serif";
  ctx.fillText("Depth " + state.plan.depth + " keeps its secrets — this time.", x + w / 2, y + 94);
  const stats = [
    ["Survived", formatClock(state.elapsed) + " · " + state.steps + " steps"],
    ["Sun-shards gathered", state.shardsHeld + " / " + state.plan.shardsNeeded],
    ["Parchment inked", exploredPercent(state) + "%"],
    ["Warden catches", String(state.catches)],
    ["Final score", String(state.score)],
    ["Best score", String(state.best)],
  ];
  stats.forEach(([label, value], index) => {
    const rowY = y + 146 + index * 38;
    ctx.fillStyle = "#d8c8c2";
    ctx.font = "16.5px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 64, rowY);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 19px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(value, x + w - 64, rowY);
  });
  goldButton(ctx, x + 70, y + h - 72, w - 140, "↻  RELIGHT AT DEPTH 1  (Enter)");
  ctx.textAlign = "left";
}

export function drawPausedPanel(ctx, state) {
  const x = 264, y = 252, w = 400, h = 190;
  panelPath(ctx, x, y, w, h, 16);
  ctx.fillStyle = "rgba(5,36,48,.93)";
  ctx.fill();
  ctx.strokeStyle = "#37b8c4"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd94d";
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText("PAUSED", x + w / 2, y + 58);
  ctx.fillStyle = "#dceeea";
  ctx.font = "16px Georgia, serif";
  ctx.fillText("Depth " + state.plan.depth + " · " + formatClock(state.elapsed) + " · " + state.steps + " steps", x + w / 2, y + 92);
  ctx.fillText("P resume · R restart depth · M mute", x + w / 2, y + 124);
  goldButton(ctx, x + 60, y + h - 62, w - 120, "▶  RESUME  (P)");
  ctx.textAlign = "left";
}
