// Atelier Appart, releve photo : banc de l'affinage des coins de mur (voir tooling/atelier-survey-corners.py).
// Usage : node tooling/atelier-survey-corners.ts <dossier> [--old]
// Departs du clic sur une grille 5 x 5 de +/- 25 px autour de chaque vrai coin (x l'echelle du dossier), sauf le coin
// lui-meme ; compte les faux coins (a plus de 4 px, x l'echelle) et les null. --old : affinage ponctuel d'avant
// (refineCorner, Shi-Tomasi dans 12 px) au lieu de findWallCorner (intersection des aretes).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findWallCorner, refineCorner, toGray, type Gray, type WallCorner } from '../src/lib/atelier/survey/image.ts';

const dir = process.argv[2], old = process.argv.includes('--old');
if (!dir) { console.error('Usage : node tooling/atelier-survey-corners.ts <dossier> [--old]'); process.exit(1); }
const bench = JSON.parse(readFileSync(join(dir, 'corners.json'), 'utf8')) as {
  scale: number; corners: { photo: string; corner: WallCorner; x: number; y: number; w: number; h: number }[];
};
const k = bench.scale, steps = [-25, -12, 0, 12, 25].map(v => v * k), grays: Record<string, Gray> = {};
let n = 0, wrong = 0, none = 0, sum = 0, max = 0;
for (const c of bench.corners) {
  const g = grays[c.photo] ??= toGray({ width: c.w, height: c.h, data: readFileSync(join(dir, `${c.photo}.rgba`)) });
  let cw = 0, cn = 0;
  for (const dx of steps) for (const dy of steps) {
    if (!dx && !dy) continue;
    const p = { x: c.x + dx, y: c.y + dy }, r = old ? refineCorner(g, p) : findWallCorner(g, p, c.corner);
    n++;
    if (!r) { none++; cn++; continue; }
    const e = Math.hypot(r.x - c.x, r.y - c.y) / k;
    if (e > 4) { wrong++; cw++; } else { sum += e; max = Math.max(max, e); }
  }
  console.log(`${c.photo.padEnd(12)} ${c.corner} : faux ${cw}, null ${cn}`);
}
const pc = (v: number) => `${(100 * v / n).toFixed(1)} %`, ok = n - wrong - none;
console.log(`${old ? 'refineCorner' : 'findWallCorner'} : ${n} departs, faux coins ${wrong} (${pc(wrong)}), null ${none} (${pc(none)}), `
  + `justes ${ok} (erreur moyenne ${ok ? (sum / ok).toFixed(2) : '-'} px, max ${max.toFixed(2)} px, a l'echelle 2000 x 1500)`);
