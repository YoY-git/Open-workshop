import { DEFAULTS, getHardware } from '../catalog';
import { reader, type ModuleDef } from './index';

/** Pied achete tel quel ; `at` = coin arriere bas gauche de son encombrement ; `ref` facultatif (defaut : pied reglable). */
export const foot: ModuleDef = {
  kind: 'foot',
  build(spec) {
    const p = reader(spec);
    const height = p.int('height');
    const ref = typeof spec.params.ref === 'string' ? spec.params.ref : DEFAULTS.foot;
    const hw = getHardware(ref);
    const side = hw.dims.diameter ?? hw.dims.width ?? 40;
    const [x, y, z] = spec.at;
    const piece = { id: `${spec.id}:foot`, name: 'Pied', moduleId: spec.id, material: 'steel', grain: 'free' as const, thicknessAxis: 'y' as const,
      supply: 'bought' as const, ref, box: { x, y, z, dx: side, dy: height, dz: side } };
    return {
      pieces: [piece], joints: [], hardware: [],
      steps: [{ phase: 'fit', text: 'Visser les pieds sous le dessous, a 30 mm des bords.', pieceIds: [piece.id] }],
    };
  },
};
