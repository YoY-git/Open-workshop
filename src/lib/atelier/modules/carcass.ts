import { getMaterial } from '../catalog';
import { AtelierError } from '../validate';
import type { Piece } from '../types';
import { grainFor, reader, type ModuleDef } from './index';

/** Largeur interieure minimale d'une colonne (mm). */
export const MIN_COLUMN_WIDTH = 100;
/** Hauteur interieure minimale d'un caisson (mm). */
export const MIN_INNER_HEIGHT = 100;
/** Largeur des traverses hautes d'un caisson sans dessus plein (mm). */
export const RAIL_DEPTH = 100;
/** Nombre maximal de colonnes d'un caisson (garde-fou). */
export const MAX_COLUMNS = 20;

/** Colonnes de largeur egale (entiers) ; le reste de la division va a la derniere colonne. */
export function columnLayout(width: number, thickness: number, columns: number): { x: number; width: number }[] {
  if (columns < 1 || columns > MAX_COLUMNS) throw new AtelierError('columns', `doit etre entre 1 et ${MAX_COLUMNS}`);
  const inner = width - 2 * thickness - (columns - 1) * thickness;
  const base = Math.floor(inner / columns);
  if (base < MIN_COLUMN_WIDTH) throw new AtelierError('columns', `trop nombreuses : largeur interieure ${base} mm < ${MIN_COLUMN_WIDTH} mm`);
  return Array.from({ length: columns }, (_, i) => ({
    x: thickness + i * (base + thickness),
    width: i === columns - 1 ? inner - base * (columns - 1) : base,
  }));
}

/** Caisson : deux montants pleine hauteur, dessous (sur la plinthe), dessus, montants intermediaires. */
export const carcass: ModuleDef = {
  kind: 'carcass',
  build(spec) {
    const p = reader(spec);
    const width = p.int('width'), height = p.int('height'), depth = p.int('depth'), columns = p.int('columns');
    const plinthH = p.int('plinth', 0), material = p.str('material');
    const top = spec.params.top ?? 'panel';
    if (top !== 'panel' && top !== 'rails') throw new AtelierError(`modules[${spec.id}].params.top`, "doit valoir 'panel' ou 'rails'");
    const outdoor = getMaterial(material).outdoor;
    const e = getMaterial(material).thickness;
    const [x0, y0, z0] = spec.at;
    const inner = height - plinthH - 2 * e;
    if (inner < MIN_INNER_HEIGHT) throw new AtelierError('height', `trop faible : hauteur interieure ${inner} mm`);
    const piece = (role: string, name: string, x: number, y: number, dx: number, dy: number, thicknessAxis: Piece['thicknessAxis']): Piece => ({
      id: `${spec.id}:${role}`, name, moduleId: spec.id, material, grain: grainFor(material), thicknessAxis,
      box: { x: x0 + x, y: y0 + y, z: z0, dx, dy, dz: depth },
    });
    const pieces: Piece[] = [
      piece('side-left', 'Montant gauche', 0, 0, e, height, 'x'),
      piece('side-right', 'Montant droit', width - e, 0, e, height, 'x'),
      piece('bottom', 'Dessous', e, plinthH, width - 2 * e, e, 'y'),
    ];
    if (top === 'rails') {
      for (const [role, name, z] of [['rail-back', 'Traverse haute arriere', 0], ['rail-front', 'Traverse haute avant', depth - RAIL_DEPTH]] as const) {
        pieces.push({ ...piece(role, name, e, height - e, width - 2 * e, e, 'y'), box: { x: x0 + e, y: y0 + height - e, z: z0 + z, dx: width - 2 * e, dy: e, dz: RAIL_DEPTH } });
      }
    } else pieces.push(piece('top', 'Dessus', e, height - e, width - 2 * e, e, 'y'));
    const layout = columnLayout(width, e, columns);
    layout.slice(0, -1).forEach((col, i) => {
      pieces.push(piece(`divider-${i + 1}`, `Montant intermediaire ${i + 1}`, col.x + col.width, plinthH + e, e, inner, 'x'));
    });
    const joints = [
      ...['dessous / montant gauche', 'dessous / montant droit', 'dessus / montant gauche', 'dessus / montant droit']
        .map(label => ({ moduleId: spec.id, depth: top === 'rails' && label.startsWith('dessus') ? 2 * RAIL_DEPTH : depth, thickness: e, label, outdoor })),
      ...layout.slice(0, -1).flatMap((_, i) => ['dessous', 'dessus'].map(part => ({ moduleId: spec.id, depth, thickness: e, label: `${part} / montant intermediaire ${i + 1}`, outdoor }))),
    ];
    const ids = pieces.map(x => x.id);
    return {
      pieces, joints, hardware: [],
      steps: [
        { phase: 'structure', text: 'Assembler le dessous sur le montant gauche (avec la plinthe si presente), puis le montant droit.', pieceIds: [ids[0], ids[1], ids[2]] },
        top === 'rails'
          ? { phase: 'structure' as const, text: 'Poser les traverses hautes avant et arriere entre les montants (elles recevront le plateau).', pieceIds: ids.filter(id => id.includes(':rail-')) }
          : { phase: 'structure' as const, text: 'Poser le dessus entre les montants.', pieceIds: ids.filter(id => id.endsWith(':top')) },
        ...(columns > 1 ? [{ phase: 'structure' as const, text: 'Inserer et fixer les montants intermediaires entre dessous et dessus.', pieceIds: ids.filter(id => id.includes(':divider-')) }] : []),
      ],
    };
  },
};
