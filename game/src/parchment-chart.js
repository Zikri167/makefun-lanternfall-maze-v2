// The parchment chart: ink only where the lantern has been. Unexplored atlas stays dark slate with
// faint survey crosses, explored corridors turn warm parchment — the fill-in must read at thumbnail size,
// so the gate is a gold labelled seal and the cartographer a big ringed dot, never a speck.

import { cellKey } from "./seeded-random.js";
import { floodDepthAtCell } from "./flood-and-portals.js";

export function exploredPercent(state) {
  return Math.round((state.explored.size / state.maze.cells.length) * 100);
}

function roundedRectPath(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawParchmentChart(ctx, state, rect) {
  const { maze, plan } = state;
  // Panel + parchment sheet with a burnt-gold rim.
  roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  const sheet = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  sheet.addColorStop(0, "#f3dfae");
  sheet.addColorStop(0.55, "#ecd39c");
  sheet.addColorStop(1, "#dfc084");
  ctx.fillStyle = sheet;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#8a6428";
  ctx.stroke();
  roundedRectPath(ctx, rect.x + 7, rect.y + 7, rect.w - 14, rect.h - 14, 10);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(122,84,32,.55)";
  ctx.stroke();

  ctx.fillStyle = "#4a3410";
  ctx.font = "bold 17px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("CHART OF DEPTH " + plan.depth, rect.x + 18, rect.y + 30);
  ctx.textAlign = "right";
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillStyle = "#7a4d12";
  ctx.fillText(exploredPercent(state) + "% inked", rect.x + rect.w - 18, rect.y + 30);
  ctx.textAlign = "left";
  ctx.font = "italic 12.5px Georgia, serif";
  ctx.fillStyle = "#7a5c28";
  ctx.fillText(plan.biome.shortName + " · flood " + Math.round(state.floodLevel * 100) + "%", rect.x + 18, rect.y + 49);

  // Map area: fit the whole maze, centred.
  const mapX = rect.x + 18;
  const mapY = rect.y + 60;
  const mapW = rect.w - 36;
  const mapH = rect.h - 108;
  const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
  const originX = mapX + (mapW - cell * maze.cols) / 2;
  const originY = mapY + (mapH - cell * maze.rows) / 2;

  // Unexplored: dark slate block — deliberately the opposite value from inked parchment.
  ctx.fillStyle = "#26343d";
  ctx.fillRect(originX - 3, originY - 3, cell * maze.cols + 6, cell * maze.rows + 6);
  ctx.strokeStyle = "rgba(74,52,16,.8)";
  ctx.lineWidth = 2;
  ctx.strokeRect(originX - 3, originY - 3, cell * maze.cols + 6, cell * maze.rows + 6);

  for (const mazeCell of maze.cells) {
    const px = originX + mazeCell.x * cell;
    const py = originY + mazeCell.y * cell;
    const inked = state.explored.has(cellKey(mazeCell.x, mazeCell.y));
    if (!inked) {
      // Faint survey cross: "not yet walked" without pretending to know the walls.
      ctx.strokeStyle = "rgba(190,214,220,.20)";
      ctx.lineWidth = 1;
      const inset = cell * 0.32;
      ctx.beginPath();
      ctx.moveTo(px + inset, py + inset); ctx.lineTo(px + cell - inset, py + cell - inset);
      ctx.moveTo(px + cell - inset, py + inset); ctx.lineTo(px + inset, py + cell - inset);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = (mazeCell.x + mazeCell.y) % 2 ? "#f7e8bd" : "#f1dcab";
    ctx.fillRect(px, py, cell, cell);
    const wet = floodDepthAtCell(mazeCell, maze, state.floodLevel);
    if (wet > 0.1) {
      ctx.fillStyle = "rgba(38,140,205," + (0.25 + wet * 0.5) + ")";
      ctx.fillRect(px, py, cell, cell);
    }
    ctx.strokeStyle = "#274b57";
    ctx.lineWidth = Math.max(1.6, cell * 0.22);
    ctx.lineCap = "round";
    ctx.beginPath();
    if (mazeCell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (mazeCell.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (mazeCell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (mazeCell.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
  }

  const centre = (c) => [originX + (c.x + 0.5) * cell, originY + (c.y + 0.5) * cell];

  // Chalk crosses the player dropped.
  ctx.strokeStyle = "#b3402e";
  ctx.lineWidth = 2;
  for (const key of state.chalkMarks) {
    const [cx, cy] = key.split(",").map(Number);
    const px = originX + (cx + 0.5) * cell;
    const py = originY + (cy + 0.5) * cell;
    const arm = Math.max(3, cell * 0.3);
    ctx.beginPath();
    ctx.moveTo(px - arm, py - arm); ctx.lineTo(px + arm, py + arm);
    ctx.moveTo(px + arm, py - arm); ctx.lineTo(px - arm, py + arm);
    ctx.stroke();
  }

  // Remaining shards (cyan diamonds), portals (violet rings), braziers (orange dots).
  state.features.shards.forEach((shard, index) => {
    if (state.shardsTaken.has(index)) return;
    const [px, py] = centre(shard);
    ctx.fillStyle = "#0fb9c9";
    ctx.strokeStyle = "#075e6b";
    ctx.lineWidth = 1.2;
    const r = Math.max(3.4, cell * 0.34);
    ctx.beginPath();
    ctx.moveTo(px, py - r); ctx.lineTo(px + r * 0.7, py); ctx.lineTo(px, py + r); ctx.lineTo(px - r * 0.7, py);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  });
  for (const portal of state.features.portals) {
    const [px, py] = centre(portal);
    ctx.strokeStyle = "#7b3fe0";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(px, py, Math.max(4, cell * 0.4), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#c79bff";
    ctx.beginPath(); ctx.arc(px, py, 2, 0, Math.PI * 2); ctx.fill();
  }
  for (const brazier of state.features.braziers) {
    const [px, py] = centre(brazier);
    ctx.fillStyle = "#e07b24";
    ctx.beginPath(); ctx.arc(px, py, Math.max(2.4, cell * 0.22), 0, Math.PI * 2); ctx.fill();
  }

  // Gate seal: always charted (the atlas knows where down is), gold, labelled, impossible to miss small.
  const [gateX, gateY] = centre(state.features.gate);
  ctx.fillStyle = state.gateOpen ? "#ffd94d" : "#e8b85c";
  ctx.strokeStyle = "#6e4a0e";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(gateX, gateY, Math.max(8, cell * 0.85), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#4a2f05";
  ctx.font = "bold " + Math.max(10, cell * 0.95) + "px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("★", gateX, gateY + Math.max(4, cell * 0.34));
  const label = state.gateOpen ? "GATE OPEN" : "GATE";
  ctx.font = "bold 12px Georgia, serif";
  const labelW = ctx.measureText(label).width + 12;
  const labelX = Math.min(Math.max(gateX - labelW / 2, rect.x + 10), rect.x + rect.w - labelW - 10);
  const labelY = gateY < originY + 34 ? gateY + 14 : gateY - 30;
  roundedRectPath(ctx, labelX, labelY, labelW, 18, 9);
  ctx.fillStyle = "#fff3cf"; ctx.fill();
  ctx.strokeStyle = "#8a6428"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = "#5a3c0a";
  ctx.fillText(label, labelX + labelW / 2, labelY + 13.5);

  // Cartographer: big teal dot, white ring, gold core — readable when the sheet shrinks to a thumbnail.
  const playerPx = originX + state.player.x * cell;
  const playerPy = originY + state.player.y * cell;
  ctx.fillStyle = "rgba(20,120,130,.35)";
  ctx.beginPath(); ctx.arc(playerPx, playerPy, Math.max(10, cell * 1.05), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0e7c86";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(playerPx, playerPy, Math.max(6, cell * 0.62), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffd94d";
  ctx.beginPath(); ctx.arc(playerPx, playerPy, Math.max(2.6, cell * 0.28), 0, Math.PI * 2); ctx.fill();

  // Compass + legend line.
  const compassX = rect.x + rect.w - 34;
  const compassY = rect.y + rect.h - 30;
  ctx.strokeStyle = "#7a5c28"; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(compassX, compassY, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(compassX, compassY - 15); ctx.lineTo(compassX, compassY + 15);
  ctx.moveTo(compassX - 15, compassY); ctx.lineTo(compassX + 15, compassY);
  ctx.stroke();
  ctx.fillStyle = "#4a3410"; ctx.font = "bold 11px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("N", compassX, compassY - 19);
  ctx.textAlign = "left";
  ctx.font = "italic 12.5px Georgia, serif";
  ctx.fillStyle = "#7a5c28";
  ctx.fillText("ink follows your lantern · ◎ = tide-portal", rect.x + 18, rect.y + rect.h - 16);
}
