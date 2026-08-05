import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";

const sourceDirectory = path.join(".next", "server");
const standaloneDirectory = path.join(
  ".next",
  "standalone",
  ".next",
  "server",
);

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

async function copyIfMissing(fileName) {
  const source = path.join(sourceDirectory, fileName);
  const destination = path.join(standaloneDirectory, fileName);

  if (!(await exists(source)) || (await exists(destination))) return;

  await mkdir(standaloneDirectory, { recursive: true });
  await copyFile(source, destination);
}

// Next.js can omit the traced middleware entry from standalone output on
// Windows even though the entry and trace exist in .next/server. OpenNext
// requires the entry beside its trace while assembling the Worker bundle.
await copyIfMissing("middleware.js");
await copyIfMissing("middleware.js.map");
