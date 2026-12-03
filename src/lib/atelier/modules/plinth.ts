import { getMaterial } from '../catalog';
import { grainFor, reader, type ModuleDef } from './index';

/** Plinthe avant, entre les montants ; `at` = coin arriere bas gauche de la plinthe. */
export const plinth: ModuleDef = {
  kind: 'plinth',
  build(spec) {
    const p = reader(spec);
    const width = p.int('width'), height = p.int('height'), material = p.str('material');
    const e = getMaterial(material).thickness;
    const [x, y, z] = spec.at;
    const piece = { id: `${spec.id}:plinth`, name: 'Plinthe', moduleId: spec.id, material, grain: grainFor(material),
      thicknessAxis: 'z' as const, box: { x, y, z, dx: width, dy: height, dz: e } };
    return {
      pieces: [piece],
      joints: ['plinthe / montant gauche', 'plinthe / montant droit'].map(label => ({ moduleId: spec.id, depth: height, thickness: e, label })),
      hardware: [],
      steps: [{ phase: 'structure', text: 'Fixer la plinthe entre les montants, en retrait sous le dessous.', pieceIds: [piece.id] }],
    };
  },
};
