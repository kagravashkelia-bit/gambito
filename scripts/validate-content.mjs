// Verifica que cada táctica y lección sea legal, que las líneas terminen en
// mate o en ganancia de material, y que el motor coincida con la solución.
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { Chess } from 'chess.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'scripts', '.tmp-content.mjs');

await build({
  entryPoints: [path.join(root, 'src/lib/content.ts'), path.join(root, 'src/lib/engine.ts')],
  outdir: path.join(root, 'scripts', '.tmp'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  external: ['chess.js'],
  logLevel: 'silent',
});

const content = await import(pathToFileURL(path.join(root, 'scripts/.tmp/content.js')).href);
const engine = await import(pathToFileURL(path.join(root, 'scripts/.tmp/engine.js')).href);

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
let problems = 0;

function material(game, color) {
  let d = 0;
  for (const row of game.board()) for (const p of row) {
    if (!p) continue;
    d += p.color === color ? VALUE[p.type] : -VALUE[p.type];
  }
  return d;
}

console.log(`\n=== TÁCTICAS (${content.TACTICS.length}) ===`);
for (const t of content.TACTICS) {
  const game = new Chess();
  try {
    game.load(t.fen);
  } catch (e) {
    console.log(`✗ ${t.id}: FEN inválido — ${e.message}`);
    problems++;
    continue;
  }
  const mover = game.turn();
  const startMaterial = material(game, mover);
  let ok = true;
  for (const san of t.solution) {
    try {
      game.move(san);
    } catch (e) {
      console.log(`✗ ${t.id}: jugada ilegal "${san}" — ${e.message}`);
      ok = false;
      problems++;
      break;
    }
  }
  if (!ok) continue;

  const mate = t.solution.some((s) => s.includes('#'));
  if (mate && !game.isCheckmate()) {
    console.log(`✗ ${t.id}: la línea no termina en mate.`);
    problems++;
    continue;
  }
  if (!mate) {
    const gain = material(game, mover) - startMaterial;
    if (gain < 2) {
      console.log(`✗ ${t.id}: sin ganancia material (${gain}).`);
      problems++;
      continue;
    }
  }

  const fresh = new Chess(t.fen);
  const best = engine.searchBest(fresh.fen(), 2, 30000);
  const first = best?.san;
  const matches = first === t.solution[0];
  console.log(
    `${matches ? '✓' : '~'} ${t.id}: solución ${t.solution.join(' ')} | motor ${first ?? '—'} ${matches ? '' : '← revisar'}`,
  );
  if (!matches) problems++;
}

console.log(`\n=== LECCIONES (${content.LESSONS.length}) ===`);
for (const l of content.LESSONS) {
  const game = new Chess();
  try {
    game.load(l.fen);
  } catch (e) {
    console.log(`✗ ${l.id}: FEN inválido — ${e.message}`);
    problems++;
    continue;
  }
  let ok = true;
  for (const step of l.steps) {
    const legal = game.moves().includes(step.san);
    if (!legal) {
      console.log(`✗ ${l.id}: "${step.san}" ilegal en ${game.fen()}`);
      problems++;
      ok = false;
      break;
    }
    game.move(step.san);
  }
  if (ok) console.log(`✓ ${l.id} (${l.steps.length} pasos)`);
}

fs.rmSync(path.join(root, 'scripts', '.tmp'), { recursive: true, force: true });
fs.rmSync(out, { force: true });

console.log(`\n${problems === 0 ? 'Todo validado.' : `${problems} problema(s) por corregir.`}\n`);
process.exit(problems === 0 ? 0 : 1);
