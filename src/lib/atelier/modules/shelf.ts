import { getMaterial } from '../catalog';
import { grainFor, reader, type ModuleDef } from './index';

/** Tablette : `at` = coin arriere bas gauche ; mobile (4 taquets) ou fixe (vissee aux deux montants). */
export const shelf: ModuleDef = {
  kind: 'shelf',
  build(spec) {
    const p = reader(spec);
    const width = p.int('width'), depth = p.int('depth'), material = p.str('material'), movable = p.bool('movable');
    const e = getMaterial(material).thickness;
    const [x, y, z] = spec.at;
    const piece = { id: `${spec.id}:shelf`, name: movable ? 'Tablette mobile' : 'Tablette fixe', moduleId: spec.id, material,
      grain: grainFor(material), thicknessAxis: 'y' as const, box: { x, y, z, dx: width, dy: e, dz: depth } };
    if (movable) {
      return {
        pieces: [piece], joints: [],
        hardware: [{ ref: 'shelf-pin-5', qty: 4, moduleId: spec.id, purpose: 'taquets de tablette' }],
        steps: [
          { phase: 'prepare', text: 'Percer les trous de taquets (diametre 5 mm) dans les montants, a l\'aide d\'un gabarit.', pieceIds: [] },
          { phase: 'fit', text: 'Enfoncer les taquets et poser les tablettes mobiles.', pieceIds: [piece.id] },
        ],
      };
    }
    return {
      pieces: [piece],
      joints: ['tablette / montant gauche', 'tablette / montant droit'].map(label => ({ moduleId: spec.id, depth, thickness: e, label, outdoor: getMaterial(material).outdoor })),
      hardware: [],
      steps: [{ phase: 'structure', text: 'Fixer les tablettes fixes entre les montants.', pieceIds: [piece.id] }],
    };
  },
};
