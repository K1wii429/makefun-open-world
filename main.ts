// Lantern Vale submission packager.
// Copies the playable game/ folder and its screenshots/ beside this file into the output directory,
// then asks the make.fun kit to build dossier.json under the bounty's exact size caps.
// Node 22+ can run this TypeScript entry directly (node main.ts).

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countFiles(path: string): number {
  if (!existsSync(path)) return 0;
  return readdirSync(path, { withFileTypes: true }).reduce((total, entry) => {
    const child = join(path, entry.name);
    return total + (entry.isDirectory() ? countFiles(child) : 1);
  }, 0);
}

function copyToOutput(): void {
  mkdirSync(OUTPUT, { recursive: true });
  for (const folder of ['game', 'screenshots']) {
    const source = join(HERE, folder);
    const target = join(OUTPUT, folder);
    if (!existsSync(source)) throw new Error(`Missing required folder beside main.ts: ${source}`);
    rmSync(target, { recursive: true, force: true });
    cpSync(source, target, { recursive: true });
  }
}

function printSummary(): void {
  const gameDir = join(OUTPUT, 'game');
  const shotsDir = join(OUTPUT, 'screenshots');
  let gameBytes = 0;
  if (existsSync(gameDir)) {
    for (const file of readdirSync(gameDir, { recursive: true, withFileTypes: true })) {
      if (file.isFile()) gameBytes += statSync(join(file.parentPath, file.name)).size;
    }
  }
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).length
    : 0;
  console.log(`Lantern Vale → ${OUTPUT}`);
  console.log(`  game/: ${countFiles(gameDir)} files, ${(gameBytes / 1024).toFixed(1)} KiB`);
  console.log(`  screenshots/: ${shots} image${shots === 1 ? '' : 's'} staged`);
}

function run(): void {
  copyToOutput();
  printSummary();
  try {
    const dossier = buildDossier(OUTPUT, CAPS);
    writeFileSync(join(OUTPUT, 'dossier.json'), dossier);
    console.log(`  dossier.json: ${dossier.byteLength} bytes — written`);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`DossierError (${error.limit ?? 'input'}): ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
