import { allStock, getMaterial } from '../catalog';
import { columnLayout } from '../modules/carcass';
import type { ModuleSpec } from '../types';
import { AtelierError } from '../validate';
import { listValues, resolveParams, type TemplateDef } from './index';

/** Ecart vertical minimal entre deux tablettes (mm). */
export const MIN_SHELF_GAP = 50;
/** Retrait de la plinthe sous la face avant (mm). */
export const PLINTH_SETBACK = 20;
/** Plinthe minimale (mm) : en dessous, la piece est trop etroite pour etre vissee en bout. */
export const MIN_PLINTH = 40;

/**
 * Joints du dos : aucun si le dos tient dans un format du commerce ; sinon le plus petit ensemble de milieux de
 * montants intermediaires tel que chaque panneau tienne dans un format (le plus a gauche a nombre egal) ; aucun ne
 * convient -> dos d'un seul tenant (il sera signale sans format).
 */
export function backSeams(width: number, height: number, material: string, layout: { x: number; width: number }[], e: number): number[] {
  const formats = allStock().filter(f => f.kind === 'sheet' && f.materialId === material);
  const fits = (w: number) => formats.some(f => Math.max(w, height) <= f.length && Math.min(w, height) <= f.width);
  if (fits(width)) return [];
  const mids = layout.slice(0, -1).map(c => c.x + c.width + Math.round(e / 2));
  let best: number[] | null = null;
  for (let mask = 1; mask < 1 << mids.length; mask++) {
    const seams = mids.filter((_, i) => mask & (1 << i));
    const edges = [0, ...seams, width];
    if (!edges.slice(1).every((s, i) => fits(s - edges[i]))) continue;
    if (!best || seams.length < best.length) best = seams;
  }
  return best ?? [];
}

export const bookcase: TemplateDef = {
  id: 'bookcase',
  name: 'Bibliotheque / caissons',
  params: [
    { key: 'width', label: 'Largeur', type: 'number', unit: 'mm', min: 300, max: 2400, step: 10, default: 800 },
    { key: 'height', label: 'Hauteur', type: 'number', unit: 'mm', min: 300, max: 2600, step: 10, default: 2000 },
    { key: 'depth', label: 'Profondeur', type: 'number', unit: 'mm', min: 200, max: 600, step: 10, default: 300 },
    { key: 'columns', label: 'Colonnes', type: 'number', min: 1, max: 6, step: 1, default: 1 },
    { key: 'shelvesPerColumn', label: 'Tablettes par colonne', type: 'number', min: 0, max: 10, step: 1, default: 4 },
    { key: 'shelfHeights', label: 'Hauteurs libres : dessus de chaque tablette depuis le sol (vide = reparti)', type: 'list', unit: 'mm', min: 50, max: 2600, default: '' },
    { key: 'movableShelves', label: 'Tablettes mobiles (taquets)', type: 'bool', default: true },
    { key: 'back', label: 'Dos', type: 'choice', default: 'applied', choices: [{ value: 'applied', label: 'En applique, visse' }, { value: 'none', label: 'Sans dos' }] },
    { key: 'plinth', label: 'Hauteur de plinthe', type: 'number', unit: 'mm', min: 0, max: 150, step: 5, default: 70 },
    { key: 'material', label: 'Panneau', type: 'choice', default: 'chipboard-melamine-18', choices: [
      { value: 'chipboard-melamine-18', label: 'Agglomere melamine 18 mm' }, { value: 'plywood-18', label: 'Contreplaque 18 mm' }, { value: 'mdf-18', label: 'MDF 18 mm' }] },
    { key: 'backMaterial', label: 'Panneau du dos', type: 'choice', default: 'hardboard-3', choices: [
      { value: 'hardboard-3', label: 'Fibres dur 3 mm' }, { value: 'plywood-5', label: 'Contreplaque 5 mm' }] },
  ],
  expand(raw) {
    const p = resolveParams(bookcase, raw);
    const width = p.width as number, height = p.height as number, depth = p.depth as number;
    const columns = p.columns as number, n = p.shelvesPerColumn as number, plinth = p.plinth as number;
    const material = p.material as string, movable = p.movableShelves as boolean;
    if (plinth > 0 && plinth < MIN_PLINTH) throw new AtelierError('template.params.plinth', `doit valoir 0 ou au moins ${MIN_PLINTH} mm`);
    const e = getMaterial(material).thickness;
    const eb = p.back === 'applied' ? getMaterial(p.backMaterial as string).thickness : 0;
    const zc = eb;
    let layout;
    try { layout = columnLayout(width, e, columns); }
    catch (err) { throw err instanceof AtelierError ? new AtelierError('template.params.columns', err.message) : err; }
    const modules: ModuleSpec[] = [
      { id: 'carcass', kind: 'carcass', at: [0, 0, zc], params: { width, height, depth, columns, plinth, material } },
    ];
    if (plinth > 0) modules.push({ id: 'plinth', kind: 'plinth', at: [e, 0, zc + depth - PLINTH_SETBACK - e], params: { width: width - 2 * e, height: plinth, material } });
    const inner = height - plinth - 2 * e;
    // Dessous de chaque tablette (mm depuis le sol du meuble) : hauteurs libres, sinon reparties regulierement.
    const free = listValues(p.shelfHeights);
    let bottoms: number[];
    if (free.length) {
      let below = plinth + e; // dessus de la piece du dessous (fond du caisson, puis tablette precedente)
      for (const top of free) {
        if (top - e - below < MIN_SHELF_GAP) throw new AtelierError('template.params.shelfHeights', `${top} : il faut au moins ${MIN_SHELF_GAP} mm libres sous la tablette (piece du dessous a ${below} mm)`);
        below = top;
      }
      if (height - e - below < MIN_SHELF_GAP) throw new AtelierError('template.params.shelfHeights', `${below} : il faut au moins ${MIN_SHELF_GAP} mm libres sous le dessus du meuble (a ${height - e} mm)`);
      bottoms = free.map(top => top - e);
    } else {
      const gap = (inner - n * e) / (n + 1);
      if (n > 0 && gap < MIN_SHELF_GAP) throw new AtelierError('template.params.shelvesPerColumn', `trop nombreuses : ecart ${Math.floor(gap)} mm < ${MIN_SHELF_GAP} mm`);
      bottoms = Array.from({ length: n }, (_, i) => plinth + e + Math.round((i + 1) * gap + i * e));
    }
    layout.forEach((col, c) => {
      for (let k = 1; k <= bottoms.length; k++) {
        const y = bottoms[k - 1];
        modules.push({
          id: `shelf-${c + 1}-${k}`, kind: 'shelf',
          at: movable ? [col.x + 1, y, zc] : [col.x, y, zc],
          params: { width: movable ? col.width - 2 : col.width, depth: movable ? depth - 10 : depth, material, movable },
        });
      }
    });
    if (eb > 0) {
      const seams = backSeams(width, height, p.backMaterial as string, layout, e);
      modules.push({ id: 'back', kind: 'back', at: [0, 0, 0], params: { width, height, material: p.backMaterial as string, ...(seams.length ? { seams: seams.join(',') } : {}) } });
    }
    return modules;
  },
};
