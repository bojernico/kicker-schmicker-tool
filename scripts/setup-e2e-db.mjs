import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const persistPath = path.resolve(projectRoot, ".wrangler/e2e");
const relativePersistPath = path.relative(projectRoot, persistPath);

if (relativePersistPath.startsWith("..") || path.isAbsolute(relativePersistPath)) {
  throw new Error("Der E2E-D1-Pfad liegt außerhalb des Projekts.");
}

rmSync(persistPath, { recursive: true, force: true });
mkdirSync(persistPath, { recursive: true });

const wrangler = path.join(projectRoot, "node_modules", "wrangler", "bin", "wrangler.js");
const result = spawnSync(process.execPath, [
  wrangler, "d1", "migrations", "apply", "DB", "--local", "--persist-to", persistPath,
], {
  cwd: projectRoot,
  stdio: "inherit",
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
