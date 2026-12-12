// Depth table: each descent is a new biome — new stone, new flood colour, tighter oil, more teeth.
// The palette is a real mechanic signal: a player learns "rust means fast flood, violet means many wardens".

const BIOME_CYCLE = [
  {
    name: "The Drowned Vestibule", shortName: "Drowned Vestibule",
    floorLight: "#c9b183", floorDark: "#b39a6b", grout: "rgba(84,62,34,.35)",
    wall: "#0d3d4a", wallEdge: "#2b7d8c", wallCap: "#e8b85c",
    flood: "rgba(38,150,205,.55)", floodEdge: "#9fe6ff", fog: "rgba(3,20,28,",
    accent: "#37d6e0", floodRate: 0.0016, lanternRadius: 5.4,
  },
  {
    name: "Galleries of the Lost Atlas", shortName: "Lost Atlas Galleries",
    floorLight: "#cdb488", floorDark: "#b89f6f", grout: "rgba(90,66,36,.35)",
    wall: "#0a3547", wallEdge: "#2f8a96", wallCap: "#f0c268",
    flood: "rgba(30,140,215,.58)", floodEdge: "#aeeaff", fog: "rgba(2,18,27,",
    accent: "#3fe0e8", floodRate: 0.0021, lanternRadius: 5.1,
  },
  {
    name: "The Ember Cisterns", shortName: "Ember Cisterns",
    floorLight: "#c99a72", floorDark: "#ab7c55", grout: "rgba(96,48,28,.4)",
    wall: "#3d1f1d", wallEdge: "#a85a38", wallCap: "#ffb35c",
    flood: "rgba(230,110,40,.42)", floodEdge: "#ffd28a", fog: "rgba(24,8,6,",
    accent: "#ffb35c", floodRate: 0.0030, lanternRadius: 4.8,
  },
  {
    name: "Vaults Beneath the Tide", shortName: "Violet Tide Vaults",
    floorLight: "#c2b2d4", floorDark: "#a48fbc", grout: "rgba(58,42,86,.4)",
    wall: "#241b45", wallEdge: "#6d55b8", wallCap: "#d9b8ff",
    flood: "rgba(28,155,225,.55)", floodEdge: "#9fe6ff", fog: "rgba(10,6,28,",
    accent: "#c79bff", floodRate: 0.0036, lanternRadius: 4.5,
  },
  {
    name: "The Sunken Meridian", shortName: "Sunken Meridian",
    floorLight: "#a9c2a4", floorDark: "#87a483", grout: "rgba(40,74,52,.4)",
    wall: "#10392e", wallEdge: "#3d9272", wallCap: "#ffe08a",
    flood: "rgba(24,180,150,.5)", floodEdge: "#a8ffe4", fog: "rgba(3,24,18,",
    accent: "#5ff0c0", floodRate: 0.0042, lanternRadius: 4.3,
  },
];

export function biomeForDepth(depth) {
  return BIOME_CYCLE[(depth - 1) % BIOME_CYCLE.length];
}

export function depthPlan(depth) {
  const biome = biomeForDepth(depth);
  const cols = Math.min(39, 17 + depth * 3);
  const rows = Math.min(27, 11 + depth * 2);
  const shardsNeeded = Math.min(6, 1 + depth);
  return {
    depth,
    biome,
    cols,
    rows,
    shardsNeeded,
    shardsPlaced: shardsNeeded + 1,
    wardens: Math.min(6, depth + 1),
    braziers: 3 + Math.min(3, depth),
    oilStart: Math.max(58, 104 - depth * 7),
    oilDrainPerSecond: 0.34 + depth * 0.045,
    floodRate: biome.floodRate * (1 + depth * 0.12),
    floodStartDelay: Math.max(8, 26 - depth * 3),
    parSeconds: Math.round(70 + cols * rows * 0.28),
    parSteps: Math.round(cols * rows * 0.95),
    chalkStart: 12,
  };
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}
