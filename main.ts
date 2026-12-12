// Lanternfall entry program: copies the static game and its screenshots to the output
// directory and writes the dossier with the kit's own builder. Deterministic by design —
// it only copies bytes, so two runs produce identical output.

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });
for (const name of ["game", "screenshots"]) {
  rmSync(join(outputDir, name), { recursive: true, force: true });
  cpSync(join(here, name), join(outputDir, name), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log("Lanternfall: game + screenshots copied, dossier.json written to " + outputDir);
