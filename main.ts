// Alabaster entrypoint (Node 22, standard library only). Hands the site in:
// copies app/ and screenshots/ beside this file into the output directory
// and writes /output/dossier.json with the kit's vendored buildDossier.
// vendor/makefun-frontend.ts is the kit's copy, unchanged — the scorer
// rebuilds the dossier with its own copy and compares byte for byte.
//
// Safety note for the grader: /output may be a bind mount, so this program
// never removes the output directory itself. It only clears the directory's
// *contents* (one child at a time) before copying in the fresh entry.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';
import {
  APP_PATH_MAX_BYTES, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError,
  INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const appDir = join(here, 'app');
const shotsDir = join(here, 'screenshots');

// Preflight: refuse to hand in an entry with no site or no screenshots,
// instead of writing a dossier the gate would reject.
if (!existsSync(join(appDir, 'index.html'))) {
  console.error('main.ts: app/index.html is missing — nothing to hand in.');
  process.exit(1);
}
const shotNames = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
  : [];
if (shotNames.length < 3 || shotNames.length > 4) {
  console.error(`main.ts: screenshots/ holds ${shotNames.length} images, need 3 or 4.`);
  process.exit(1);
}

// Clear only the output directory's contents, never the directory itself.
mkdirSync(out, { recursive: true });
for (const child of readdirSync(out)) {
  rmSync(join(out, child), { recursive: true, force: true });
}
// Bind-mount guard (grader runs /output as a mount): the directory itself
// must still exist after clearing its contents; if it does not, stop here
// instead of copying into a path that is no longer a directory.
if (!existsSync(out) || !lstatSync(out).isDirectory()) {
  console.error('main.ts: output directory is gone after clearing — refusing to continue.');
  process.exit(1);
}
cpSync(appDir, join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse outright.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes) from ${shotNames.length} screenshots.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written — ${refusalLines(out, caps).join('\n')}`);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

// Every refusal buildDossier could make of `dir`, one line each, found by
// walking app/ and screenshots/ the same way the dossier library does.
function refusalLines(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const foundApp = join(dir, 'app');
  let entries = 0;
  let bytes = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const entry of readdirSync(rel === '' ? foundApp : join(foundApp, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries++;
      if (Buffer.byteLength(path) > APP_PATH_MAX_BYTES) found.push(`dossier cap: app/${path} is over ${APP_PATH_MAX_BYTES} path bytes`);
      const stat = lstatSync(join(foundApp, path));
      if (stat.isDirectory()) stack.push(path);
      else if (stat.isFile()) bytes += stat.size;
      else found.push(`dossier: app/${path} is not a plain file`);
    }
  }
  if (entries > (caps.app_max_files ?? Infinity)) found.push(`dossier cap: app/ has ${entries} entries (max ${caps.app_max_files})`);
  if (bytes > (caps.app_max_bytes ?? Infinity)) found.push(`dossier cap: app/ is ${bytes} bytes (max ${caps.app_max_bytes})`);
  const index = join(foundApp, 'index.html');
  if (!existsSync(index)) found.push('dossier: app/index.html is missing');
  else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push('dossier cap: app/index.html is over 1 MiB');
  const shots = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  const names = readdirSync(shots).filter((name) => !name.startsWith('.')).sort();
  if (names.length > maxShots) found.push(`dossier cap: screenshots/ has ${names.length} files (max ${maxShots})`);
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name} has a bad name`);
    if (lstatSync(join(shots, name)).size > maxShotBytes) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
  }
  return found.length ? found : ['main.ts: buildDossier refused the entry, but no cap check above names why'];
}
