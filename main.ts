// Golden Hour Cup — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Run it outside the grader with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The game itself is plain static files a desktop browser loads offline:
// game/index.html and its ES modules, no library and no network request.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written: ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${refusalSummary(out)}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the copied tree, one line each:
 * a cap with the path over it, or another rule a file breaks. It reads only
 * directory listings and each screenshot's size, so it stays fast.
 */
function refusalSummary(dir: string): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  const walk = (root: string, label: string, maxFiles: number, maxBytes: number): void => {
    const tree = join(dir, root);
    if (!existsSync(tree)) {
      found.push(`dossier: ${label}/ is missing or not a directory`);
      return;
    }
    let entries = 0;
    let bytes = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let listing: ReturnType<typeof readdirSync>;
      try {
        listing = readdirSync(rel === '' ? tree : join(tree, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${label}/${rel} cannot be read`);
        continue;
      }
      for (const entry of listing) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) {
          found.push(`dossier cap: ${label}/${path} is over ${n(GAME_PATH_MAX_BYTES)} bytes as a path`);
        }
        entries += 1;
        const full = join(tree, path);
        const stat = lstatSync(full);
        if (stat.isDirectory()) stack.push(path);
        else if (stat.isFile()) bytes += stat.size;
        else found.push(`dossier: ${label}/${path} is a link or special file (plain files only)`);
      }
    }
    if (entries > maxFiles) found.push(`dossier cap: ${label}/ has ${n(entries)} entries (max ${n(maxFiles)})`);
    if (bytes > maxBytes) found.push(`dossier cap: ${label}/ comes to ${n(bytes)} bytes (max ${n(maxBytes)})`);
    if (root === 'game') {
      const index = join(tree, 'index.html');
      if (!existsSync(index)) found.push('dossier: game/index.html is missing (the page a browser opens)');
      else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
        found.push(`dossier cap: game/index.html is ${n(lstatSync(index).size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
      }
    }
  };

  walk('game', 'game', caps.game_max_files, caps.game_max_bytes);

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds the screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
    }
  }

  if (found.length === 0) return 'buildDossier refuses this entry, but no local check found why';
  return [`buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`)].join('\n');
}
