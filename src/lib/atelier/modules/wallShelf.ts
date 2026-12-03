import { DEFAULTS, getHardware, getMaterial, getRule } from '../catalog';
import type { Piece, ToolId } from '../types';
import { AtelierError } from '../validate';
import { grainFor, reader, type ModuleDef } from './index';

/** Encombrement dessine d'une equerre (mm) : largeur et epaisseur du fer, pour la vue 3D seulement. */
const BRACKET_WIDTH = 20, BRACKET_THICKNESS = 3;
export type WallKind = 'concrete' | 'plaster' | 'brick';
export const ANCHOR_FOR: Record<WallKind, string> = { concrete: DEFAULTS.anchorConcrete, plaster: DEFAULTS.anchorPlaster, brick: DEFAULTS.anchorBrick };

/** Nombre d'equerres d'une tablette : au moins 2, entraxe au plus `shelfBracketMaxSpacing`, extremes a `shelfBracketEdge` des bouts. */
export function bracketsFor(length: number): number {
  const edge = getRule('shelfBracketEdge').value, spacing = getRule('shelfBracketMaxSpacing').value;
  return Math.max(2, Math.ceil((length - 2 * edge) / spacing) + 1);
}

/** Axes des equerres depuis le bord gauche de la tablette (mm). */
export function bracketAxes(length: number): number[] {
  const edge = getRule('shelfBracketEdge').value, n = bracketsFor(length);
  return Array.from({ length: n }, (_, i) => Math.round(edge + (i * (length - 2 * edge)) / (n - 1)));
}

export interface BracketPose { bearing: number; vertical: number; loadKg?: number }

/**
 * Poses possibles d'une equerre : bras porteur (horizontal, sous la tablette) et bras mural (vertical). Une console
 * renforcee Dolmen est vendue "P x H" : `armA` sous le plateau, une seule pose ; une equerre simple (Normo) se pose
 * dans les deux sens.
 */
export function bracketPoses(ref: string): BracketPose[] {
  const d = getHardware(ref).dims;
  const sold = { bearing: d.armA, vertical: d.armB, loadKg: d.loadKg };
  return ref.startsWith('bracket-dolmen-') || d.armA === d.armB ? [sold] : [sold, { bearing: d.armB, vertical: d.armA, loadKg: d.loadKg }];
}

/** Pose d'une equerre dont le bras porteur vaut `bearing` (par defaut la pose au plus long bras porteur). */
export function bracketArms(ref: string, bearing?: number): BracketPose {
  const poses = bracketPoses(ref);
  if (bearing === undefined) return poses.reduce((a, b) => (b.bearing > a.bearing ? b : a));
  const pose = poses.find(p => p.bearing === bearing);
  if (!pose) throw new AtelierError('bracket', `l'equerre ${ref} n'a pas de bras porteur de ${bearing} mm`);
  return pose;
}

/**
 * Etageres murales sur equerres : `levels` tablettes espacees de `spacing` (de dessous a dessous) ; `at` = point le plus bas
 * de l'equerre basse, contre le mur, a gauche. `fromFloor` = hauteur de ce point au-dessus du sol (pour les cotes de percage).
 */
export const wallShelf: ModuleDef = {
  kind: 'wall-shelf',
  build(spec) {
    const p = reader(spec);
    const length = p.int('length'), depth = p.int('depth'), levels = p.int('levels'), spacing = p.int('spacing'), material = p.str('material');
    const fromFloor = p.int('fromFloor', 0), bracket = p.str('bracket');
    // Hauteurs libres : ecart de chaque tablette a la premiere (mm, croissant), a la place de k * spacing.
    const offsets = typeof spec.params.offsets === 'string' && spec.params.offsets ? spec.params.offsets.split(',').map(Number) : null;
    if (offsets && offsets.length !== levels) throw new AtelierError(`modules[${spec.id}].params.offsets`, `doit compter ${levels} valeurs`);
    const wall = (spec.params.wall ?? 'concrete') as WallKind;
    if (!(wall in ANCHOR_FOR)) throw new AtelierError(`modules[${spec.id}].params.wall`, "doit valoir 'concrete', 'plaster' ou 'brick'");
    const e = getMaterial(material).thickness;
    const { bearing, vertical, loadKg } = bracketArms(bracket, spec.params.bearing === undefined ? undefined : p.int('bearing'));
    const axes = bracketAxes(length);
    const [x0, y0, z0] = spec.at;
    const pieces: Piece[] = [];
    const tops: number[] = [];
    for (let k = 0; k < levels; k++) {
      const off = offsets ? offsets[k] : k * spacing;
      const yb = y0 + vertical + off;
      tops.push(fromFloor + vertical + off);
      pieces.push({ id: `${spec.id}:shelf-${k + 1}`, name: 'Tablette murale', moduleId: spec.id, material, grain: grainFor(material), thicknessAxis: 'y',
        box: { x: x0, y: yb, z: z0, dx: length, dy: e, dz: depth } });
      axes.forEach((ax, i) => {
        const x = x0 + ax - BRACKET_WIDTH / 2, base = { moduleId: spec.id, material: 'steel', grain: 'free' as const, supply: 'bought' as const };
        pieces.push({ ...base, id: `${spec.id}:bracket-${k + 1}-${i + 1}`, name: 'Equerre', thicknessAxis: 'y', ref: bracket,
          box: { x, y: yb - BRACKET_THICKNESS, z: z0, dx: BRACKET_WIDTH, dy: BRACKET_THICKNESS, dz: bearing } });
        pieces.push({ ...base, id: `${spec.id}:bracket-${k + 1}-${i + 1}-wall`, name: 'Equerre (bras mural)', thicknessAxis: 'z',
          box: { x, y: yb - vertical, z: z0, dx: BRACKET_WIDTH, dy: vertical - BRACKET_THICKNESS, dz: BRACKET_THICKNESS } });
      });
    }
    const n = levels * axes.length;
    const anchor = ANCHOR_FOR[wall];
    const screwsIncluded = getHardware(anchor).dims.screwDia !== undefined;
    const requires: ToolId[] = wall === 'plaster' ? [] : ['hammer-drill'];
    const shelfIds = pieces.filter(x => x.id.includes(':shelf-')).map(x => x.id);
    return {
      pieces, joints: [], requires,
      hardware: [
        { ref: anchor, qty: 2 * n, moduleId: spec.id, purpose: 'chevilles des equerres' },
        ...(screwsIncluded ? [] : [{ ref: DEFAULTS.screwAnchor, qty: 2 * n, moduleId: spec.id, purpose: 'vis des chevilles' }]),
        { ref: 'screw-3.5x16', qty: 2 * n, moduleId: spec.id, purpose: 'vissage des tablettes sur les equerres' },
      ],
      steps: [
        { phase: 'prepare', text: `Tracer au niveau a bulle : axes des equerres a ${axes.join(', ')} mm du bord gauche ; haut des equerres a ${tops.join(', ')} mm du sol.`, pieceIds: [] },
        { phase: 'structure', text: `Percer (${wall === 'plaster' ? 'placo : meche 10 mm' : 'beton ou brique : perceuse a percussion, meche 8 mm'}), cheviller et visser les equerres, en verifiant le niveau.`, pieceIds: [] },
        { phase: 'fit', text: `Poser les tablettes et les visser par-dessous (2 vis par equerre)${loadKg ? ` ; charge indicative ${axes.length * loadKg} kg par tablette (${axes.length} x ${loadKg} kg)` : ''}.`, pieceIds: shelfIds },
      ],
    };
  },
};
