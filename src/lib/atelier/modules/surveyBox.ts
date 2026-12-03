import type { ModuleDef } from './index';
import { reader } from './index';
import { AtelierError } from '../validate';

/** Objet existant releve en photo (radiateur, meuble garde...) : une boite pleine, ni decoupee ni achetee. */
export const surveyBox: ModuleDef = {
  kind: 'survey-box',
  build(spec) {
    const r = reader(spec);
    const width = r.int('width'), height = r.int('height'), depth = r.int('depth'), color = r.str('color');
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new AtelierError(`modules[${spec.id}].params.color`, 'doit etre une couleur #rrggbb');
    const [x, y, z] = spec.at;
    return {
      pieces: [{ id: `${spec.id}:body`, name: 'Objet releve', moduleId: spec.id, material: 'surveyed', grain: 'free', thicknessAxis: 'z',
        supply: 'reclaimed', color: color.toLowerCase(), box: { x, y, z, dx: width, dy: height, dz: depth } }],
      joints: [], hardware: [], steps: [],
    };
  },
};
