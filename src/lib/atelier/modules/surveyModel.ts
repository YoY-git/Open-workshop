import type { ModuleDef } from './index';
import { reader } from './index';
import { AtelierError } from '../validate';
import { MODELS } from '../models';
import { fitToEnvelope, toPieces } from '../models/kit';

const COLOR = /^#[0-9a-fA-F]{6}$/;

/**
 * Objet releve detaille (guitare, fauteuil, plante...) : modele fait de formes (cylindres, tours, extrusions, tubes,
 * feuilles) mis a l'echelle de son enveloppe width x height x depth. Represente, ni decoupe ni achete.
 */
export const surveyModel: ModuleDef = {
  kind: 'survey-model',
  build(spec) {
    const r = reader(spec);
    const model = r.str('model'), width = r.int('width'), height = r.int('height'), depth = r.int('depth');
    const main = r.str('color'), accent = r.str('accent');
    const def = MODELS[model];
    if (!def) throw new AtelierError(`modules[${spec.id}].params.model`, `est inconnu (${model})`);
    for (const [key, v] of [['color', main], ['accent', accent]] as const) {
      if (!COLOR.test(v)) throw new AtelierError(`modules[${spec.id}].params.${key}`, 'doit etre une couleur #rrggbb');
    }
    const [x, y, z] = spec.at;
    const pieces = toPieces(fitToEnvelope(def.build(width, height, depth, { main, accent }), [width, height, depth]), spec.id)
      .map(p => ({ ...p, box: { ...p.box, x: p.box.x + x, y: p.box.y + y, z: p.box.z + z } }));
    return { pieces, joints: [], hardware: [], steps: [] };
  },
};
