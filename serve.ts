// Tiny static server for local play and screenshot renders: Node standard library only,
// serves this repository's game/ folder on http://127.0.0.1:8917/ with no caching.

import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const gameRoot = join(here, "game");
const port = Number(process.env.PORT || 8917);
const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

createServer((request, response) => {
  const urlPath = decodeURIComponent(new URL(request.url || "/", "http://127.0.0.1").pathname);
  const relative = normalize(urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, ""));
  const filePath = join(gameRoot, relative);
  if (!filePath.startsWith(gameRoot) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
    return;
  }
  response.writeHead(200, {
    "content-type": contentTypes[extname(filePath)] || "application/octet-stream",
    "cache-control": "no-store",
  });
  response.end(readFileSync(filePath));
}).listen(port, "127.0.0.1", () => {
  console.log("Lanternfall serving game/ at http://127.0.0.1:" + port + "/");
});
