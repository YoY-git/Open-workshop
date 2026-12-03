import { allHardware, getMaterial } from '../catalog';
import { bracketPoses, type BracketPose } from '../modules/wallShelf';
import { AtelierError } from '../validate';
import { listValues, resolveParams, type TemplateDef } from './index';

/** Debord admis de la tablette au-dela du bras porteur de l'equerre (mm). */
export const SHELF_OVERHANG = 50;

/**
 * Plus petite equerre d'etagere (gamme Normo) et sa pose : bras porteur entre `depth - SHELF_OVERHANG` et `depth` (jamais
 * plus long que la tablette), le plus long possible pour cette equerre.
 */
export function shelfBracketFor(depth: number): ({ ref: string } & BracketPose) | null {
  const candidates = allHardware().filter(h => h.category === 'bracket' && h.id.startsWith('bracket-normo-'))
    .flatMap(h => bracketPoses(h.id).map(pose => ({ ref: h.id, ...pose })))
    .filter(b => b.bearing <= depth && b.bearing >= depth - SHELF_OVERHANG)
    .sort((a, b) => Math.max(a.bearing, a.vertical) - Math.max(b.bearing, b.vertical) || b.bearing - a.bearing || a.ref.localeCompare(b.ref));
  return candidates[0] ?? null;
}

/** Etageres murales sur equerres ; le meuble se pose a la hauteur du bas de l'equerre la plus basse (`mount.elevation`). */
export const wallShelves: TemplateDef = {
  id: 'wall-shelves',
  name: 'Etageres murales sur equerres',
  params: [
    { key: 'length', label: 'Longueur', type: 'number', unit: 'mm', min: 300, max: 2400, step: 10, default: 800 },
    { key: 'depth', label: 'Profondeur', type: 'number', unit: 'mm', min: 150, max: 350, step: 10, default: 200 },
    { key: 'levels', label: 'Niveaux', type: 'number', min: 1, max: 6, step: 1, default: 3 },
    { key: 'spacing', label: 'Ecart entre tablettes', type: 'number', unit: 'mm', min: 200, max: 600, step: 10, default: 350 },
    { key: 'firstHeight', label: 'Hauteur du dessus de la tablette basse', type: 'number', unit: 'mm', min: 300, max: 2000, step: 10, default: 1000 },
    { key: 'heights', label: 'Hauteurs libres : dessus de chaque tablette depuis le sol (vide = regulier)', type: 'list', unit: 'mm', min: 300, max: 2600, default: '' },
    { key: 'material', label: 'Tablette', type: 'choice', default: 'chipboard-melamine-18', choices: [
      { value: 'chipboard-melamine-18', label: 'Agglomere melamine 18 mm' }, { value: 'plywood-18', label: 'Contreplaque 18 mm' },
      { value: 'plywood-ext-18', label: 'Contreplaque exterieur 18 mm' }] },
    { key: 'wall', label: 'Mur', type: 'choice', default: 'concrete', choices: [
      { value: 'concrete', label: 'Beton' }, { value: 'brick', label: 'Brique' }, { value: 'plaster', label: 'Plaque de platre' }] },
  ],
  expand(raw) {
    const p = resolveParams(wallShelves, raw);
    const depth = p.depth as number, material = p.material as string;
    const bracket = shelfBracketFor(depth);
    if (!bracket) throw new AtelierError('template.params.depth', `trop profonde pour les equerres du catalogue (${depth} mm)`);
    const minSpacing = bracket.vertical + getMaterial(material).thickness;
    const free = listValues(p.heights);
    for (let k = 1; k < free.length; k++) {
      if (free[k] - free[k - 1] < minSpacing) throw new AtelierError('template.params.heights', `${free[k - 1]} et ${free[k]} : au moins ${minSpacing} mm entre deux tablettes, le bras mural de l'equerre (${bracket.vertical} mm) traverserait la tablette du dessous`);
    }
    if (free.length) {
      const elevation = wallShelves.mount!(p)!.elevation;
      return [{ id: 'shelves', kind: 'wall-shelf', at: [0, 0, 0], params: {
        length: p.length as number, depth, levels: free.length, spacing: 1, offsets: free.map(h => h - free[0]).join(','), material, bracket: bracket.ref, bearing: bracket.bearing, wall: p.wall as string, fromFloor: elevation,
      } }];
    }
    if ((p.levels as number) > 1 && (p.spacing as number) < minSpacing) {
      throw new AtelierError('template.params.spacing', `au moins ${minSpacing} mm : le bras mural de l'equerre (${bracket.vertical} mm) traverserait la tablette du dessous`);
    }
    const elevation = wallShelves.mount!(p)!.elevation;
    return [{ id: 'shelves', kind: 'wall-shelf', at: [0, 0, 0], params: {
      length: p.length as number, depth, levels: p.levels as number, spacing: p.spacing as number, material, bracket: bracket.ref, bearing: bracket.bearing, wall: p.wall as string, fromFloor: elevation,
    } }];
  },
  mount(raw) {
    const p = resolveParams(wallShelves, raw);
    const bracket = shelfBracketFor(p.depth as number);
    if (!bracket) return null;
    const first = listValues(p.heights)[0] ?? (p.firstHeight as number);
    const elevation = first - getMaterial(p.material as string).thickness - bracket.vertical;
    if (elevation < 0) throw new AtelierError(listValues(p.heights).length ? 'template.params.heights' : 'template.params.firstHeight', 'trop basse pour la hauteur des equerres');
    return { elevation };
  },
};
