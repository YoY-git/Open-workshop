import { getMaterial } from '../catalog';
import { grainFor, reader, type ModuleDef } from './index';

/** Traverse droite posee a plat (le long de x) ; `at` = coin arriere bas gauche ; vissee a ses deux bouts. */
export const rail: ModuleDef = {
  kind: 'rail',
  build(spec) {
    const p = reader(spec);
    const width = p.int('width'), depth = p.int('depth'), material = p.str('material');
    const { thickness: e, outdoor } = getMaterial(material);
    const [x, y, z] = spec.at;
    const piece = { id: `${spec.id}:rail`, name: 'Traverse', moduleId: spec.id, material, grain: grainFor(material), thicknessAxis: 'y' as const,
      box: { x, y, z, dx: width, dy: e, dz: depth } };
    return {
      pieces: [piece],
      joints: ['traverse / montant gauche', 'traverse / montant droit'].map(label => ({ moduleId: spec.id, depth, thickness: e, label, outdoor })),
      hardware: [],
      steps: [{ phase: 'structure', text: 'Fixer la traverse entre les montants.', pieceIds: [piece.id] }],
    };
  },
};
