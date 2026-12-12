// The two route-changing pressures of Lanternfall v2.
// Flood: tidewater creeps in from the south-west edges; wading is slow and eats oil, so the dry
// north-east route and the tide-portals gain value as a run ages. Portals: a linked pair of rings
// that trades one side of the maze for the other, with a cooldown so it is a decision, not a spin.

import { clampNumber } from "./seeded-random.js";

// How drowned a cell is at a given flood level (0 dry .. 1 the whole atlas under water).
// Distance is measured from the south and west rims, so the front reads as a diagonal tide-line.
export function floodDepthAtCell(cell, maze, floodLevel) {
  if (floodLevel <= 0) return 0;
  const fromSouth = maze.rows - 1 - cell.y;
  const fromWest = cell.x;
  const rimDistance = fromSouth * 1.0 + fromWest * 0.45;
  const front = floodLevel * (maze.rows + maze.cols * 0.45);
  return clampNumber((front - rimDistance) / 3.2, 0, 1);
}

export function isCellFlooded(cell, maze, floodLevel) {
  return floodDepthAtCell(cell, maze, floodLevel) > 0.35;
}

// Wading multiplier for anything standing in a cell: dry 1, waist-deep a punishing crawl.
export function wadingSpeedFactor(cell, maze, floodLevel) {
  return 1 - floodDepthAtCell(cell, maze, floodLevel) * 0.55;
}

export function advanceFlood(floodLevel, elapsedSeconds, plan, deltaSeconds) {
  if (elapsedSeconds < plan.floodStartDelay) return floodLevel;
  return clampNumber(floodLevel + plan.floodRate * deltaSeconds, 0, 0.92);
}

export function floodPercent(floodLevel) {
  return Math.round(floodLevel * 100);
}

// Portal state machine kept pure so the playtest can drive it without a browser.
export function makePortalLink(portalCells) {
  return { cells: portalCells, cooldownUntil: 0, trips: 0 };
}

export function portalPartnerIndex(link, index) {
  return index === 0 ? 1 : 0;
}

// Returns the destination cell centre when a traveller standing at (x, y) should be carried across,
// or null when they are merely near a ring / still cooling down.
export function portalTripDestination(link, x, y, nowSeconds) {
  if (nowSeconds < link.cooldownUntil) return null;
  for (let i = 0; i < link.cells.length; i++) {
    const cell = link.cells[i];
    const dx = x - (cell.x + 0.5);
    const dy = y - (cell.y + 0.5);
    if (dx * dx + dy * dy < 0.16) {
      const partner = link.cells[portalPartnerIndex(link, i)];
      link.cooldownUntil = nowSeconds + 2.4;
      link.trips += 1;
      return { x: partner.x + 0.5, y: partner.y + 0.5, fromIndex: i };
    }
  }
  return null;
}
