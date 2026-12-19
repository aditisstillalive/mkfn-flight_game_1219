// Thermal — an engineless sailplane game for the make.fun "best flight game" bounty.
//
// The game is game/: static files (index.html, ES modules under game/src, three.js vendored as
// game/vendor/three.min.js) that a desktop browser runs offline. You fly a 15 m sailplane in a chase or
// cockpit view; altitude is the only fuel, refilled by thermals and ridge lift, spent by sink, airbrakes
// and steep turns. Five missions over five generated landscapes (meadow, sea cliffs, desert mesas, alps,
// a city at night under storm cells), each with its own goals, landing strip, rings, day-night light and
// best-run ghost. screenshots/ holds four real renders of the game's own staged scenes (game/src/shots.js),
// each a different biome and kind of air: an alpine sunset thermal, ridge lift on sea cliffs with the
// ghost alongside, a night storm cell over the city, and short final over the desert strip.
//
// This program hands the entry in: it copies game/ and screenshots/ to the output directory (/output in
// the grader, MAKEFUN_OUTPUT_DIR elsewhere), checks the gate's rows it can see from here (screenshots,
// index.html's size, the dossier's size), writes dossier.json with the kit's buildDossier (unchanged under
// vendor/), and says how much of the source text fitted under the judge's text cap.
// Node 22, standard library only, well inside the grader's 10 seconds.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps for this bounty (RULES: The gate). */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
/** Limits from RULES (The gate) that buildDossier does not apply itself. */
const INDEX_MAX_BYTES = 1024 * 1024;
const DOSSIER_MAX_BYTES = 1.5 * 1024 * 1024;

/** Width and height of a PNG or baseline/progressive JPEG, read from its header. */
function imageSize(bytes: Buffer): { w: number; h: number } | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1]!;
    const len = bytes.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { w: bytes.readUInt16BE(i + 7), h: bytes.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  return null;
}

/** Every reason the gate's screenshots row would refuse screenshots/, one line each. */
function screenshotProblems(dir: string): string[] {
  const problems: string[] = [];
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  if (names.length < 3 || names.length > 4) problems.push(`screenshots/ holds ${names.length} images (3 to 4)`);
  for (const name of names) {
    const path = join(dir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`${name}: name must be letters, digits and . _ -`);
    if (statSync(path).size > caps.screenshots!.max_bytes!) problems.push(`${name}: ${statSync(path).size} bytes (max ${caps.screenshots!.max_bytes})`);
    const size = imageSize(readFileSync(path));
    if (!size) { problems.push(`${name}: not a PNG or JPEG`); continue; }
    const long = Math.max(size.w, size.h), short = Math.min(size.w, size.h);
    if (long > 1280 || short < 480) problems.push(`${name}: ${size.w}x${size.h} (long side <= 1280, short side >= 480)`);
  }
  return problems;
}

mkdirSync(out, { recursive: true });
cpSync(join(repo, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(repo, 'screenshots'))) cpSync(join(repo, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const problems = screenshotProblems(join(out, 'screenshots'));
const index = join(out, 'game', 'index.html');
if (!existsSync(index) || !statSync(index).isFile()) problems.push('game/index.html is missing');
else if (statSync(index).size > INDEX_MAX_BYTES) problems.push(`game/index.html: ${statSync(index).size} bytes (max ${INDEX_MAX_BYTES})`);

if (problems.length > 0) {
  console.error(`main.ts: the entry would fail the gate:\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
} else {
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const bytes = Buffer.byteLength(dossier);
    console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${bytes} bytes)`);
    if (bytes > DOSSIER_MAX_BYTES) {
      console.error(`main.ts: dossier.json is over the gate's ${DOSSIER_MAX_BYTES} bytes: shrink the screenshots`);
      process.exitCode = 1;
    }
    // the source text the judge's outline is drawn from: say whether every file went in whole
    const text: string = JSON.parse(Buffer.from(dossier).toString('utf8')).text ?? '';
    const last = text.trimEnd().split('\n').pop() ?? '';
    const cut = /left out/i.test(last);
    console.log(`main.ts: source text ${Buffer.byteLength(text)} of ${caps.text_max_bytes} bytes${cut ? ` (cut: ${last.trim()})` : ', every source whole'}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
