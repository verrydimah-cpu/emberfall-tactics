// Emberfall Tactics — hand-in program (Node 22+, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html plus its ES modules, no library, no
// network request). This program copies game/ and screenshots/ beside itself
// into the output directory and writes dossier.json there with the vendored
// make.fun library — the summary the judge reads.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: at most 4 screenshots of 256 KiB each, a bounded
// game/ tree, and a text budget that shapes how much source the dossier
// carries. Anything over a cap is refused here first, with the reason named,
// instead of failing silently inside the grader.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written to', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const problem of localProblems(out)) console.error(`  ${problem}`);
  process.exitCode = 1;
}

/** The common refusal causes, checked locally so the message can name them. */
function localProblems(dir: string): string[] {
  const problems: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4): ${shots.join(', ')}`);
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    }
  } else {
    problems.push('screenshots/ is missing');
  }
  if (!existsSync(join(dir, 'game', 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens, at game/ root)');
  }
  return problems;
}
