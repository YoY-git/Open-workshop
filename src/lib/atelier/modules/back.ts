import { DEFAULTS, getMaterial } from '../catalog';
import { AtelierError } from '../validate';
import { grainFor, reader, type ModuleDef } from './index';

/** Pas de vissage du dos en applique (mm). */
export const BACK_SCREW_SPACING = 200;

/**
 * Joints verticaux du dos : positions x (mm) separees par des virgules, ex. "812,1606" (les parametres de module
 * n'ont pas de tableaux). Chaque joint tombe au milieu d'un montant intermediaire.
 */
export function parseSeams(raw: string, width: number, id: string): number[] {
  if (raw.trim() === '') return [];
  const seams = raw.split(',').map(s => Number(s.trim()));
  if (seams.some((s, i) => !Number.isSafeInteger(s) || s <= (i ? seams[i - 1] : 0) || s >= width)) {
    throw new AtelierError(`modules[${id}].params.seams`, `doit lister des entiers croissants entre 0 et ${width} mm, separes par des virgules`);
  }
  return seams;
}

/** Vis du dos selon son panneau : inox A2 4 x 40 dehors, 4 x 40 au-dela de 5 mm (dos plein), 3,5 x 16 pour un fond mince. */
export function backScrew(material: string): string {
  const m = getMaterial(material);
  return m.outdoor ? DEFAULTS.screwOutdoor : m.thickness > 5 ? 'screw-chipboard-4x40' : 'screw-3.5x16';
}

/** Dos en applique visse a l'arriere du caisson ; `at` = coin arriere bas gauche. Avec `seams`, un panneau par intervalle. */
export const back: ModuleDef = {
  kind: 'back',
  build(spec) {
    const p = reader(spec);
    const width = p.int('width'), height = p.int('height'), material = p.str('material');
    const seams = spec.params.seams === undefined ? [] : parseSeams(p.str('seams'), width, spec.id);
    const e = getMaterial(material).thickness;
    const [x, y, z] = spec.at;
    const edges = [0, ...seams, width];
    const pieces = edges.slice(0, -1).map((x0, i) => ({
      id: seams.length ? `${spec.id}:back-${i + 1}` : `${spec.id}:back`, name: seams.length ? `Dos ${i + 1}` : 'Dos', moduleId: spec.id, material,
      grain: grainFor(material), thicknessAxis: 'z' as const, box: { x: x + x0, y, z, dx: edges[i + 1] - x0, dy: height, dz: e },
    }));
    const screws = pieces.reduce((s, piece) => s + Math.ceil((2 * (piece.box.dx + height)) / BACK_SCREW_SPACING), 0);
    const steps = [{ phase: 'close' as const, text: 'Verifier l\'equerre (diagonales egales), puis visser le dos sur le pourtour.', pieceIds: pieces.map(q => q.id) }];
    if (seams.length) steps.push({ phase: 'close', text: `Les joints du dos tombent sur les montants intermediaires (a ${seams.join(', ')} mm du bord gauche) : visser chaque panneau sur son montant.`, pieceIds: pieces.map(q => q.id) });
    return {
      pieces, joints: [],
      hardware: [{ ref: backScrew(material), qty: screws, moduleId: spec.id, purpose: 'fixation du dos' }],
      steps,
    };
  },
};
