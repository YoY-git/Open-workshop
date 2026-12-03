import type { ModuleSpec } from '../types';
import { MODELS } from '../models';
import { resolveParams, type TemplateDef } from './index';

/** Formes : une boite, ou un modele detaille (guitare, fauteuil, plante...) qui remplit exactement les cotes. */
const SHAPES = [
  { value: 'box', label: 'Boite' },
  ...Object.entries(MODELS).map(([value, m]) => ({ value, label: m.label })),
];

/**
 * Objet releve en photo (radiateur, meuble garde, objet sans equivalent au catalogue) : represente dans le plan, pas
 * fabrique (pas de debit ni d'achats). Pose a `elevation` (bas de l'objet) ; dos contre le mur, face avant vers +z.
 */
export const surveyObject: TemplateDef = {
  id: 'survey-object',
  name: 'Objet releve',
  params: [
    { key: 'width', label: 'Largeur', type: 'number', unit: 'mm', min: 50, max: 4000, step: 10, default: 800 },
    { key: 'height', label: 'Hauteur', type: 'number', unit: 'mm', min: 20, max: 3000, step: 10, default: 600 },
    { key: 'depth', label: 'Profondeur', type: 'number', unit: 'mm', min: 10, max: 2500, step: 10, default: 100 },
    { key: 'elevation', label: 'Hauteur de pose (bas)', type: 'number', unit: 'mm', min: 0, max: 3000, step: 10, default: 150 },
    { key: 'shape', label: 'Forme', type: 'choice', default: 'box', choices: SHAPES },
    { key: 'color', label: 'Couleur', type: 'color', default: '#d1d5db' },
    { key: 'accent', label: 'Couleur secondaire (pieds, stand, pot, details)', type: 'color', default: '#1a1a1a' },
  ],
  expand(raw) {
    const p = resolveParams(surveyObject, raw);
    const [width, height, depth, color] = [p.width, p.height, p.depth, p.color];
    if (p.shape === 'box') return [{ id: 'body', kind: 'survey-box', at: [0, 0, 0], params: { width, height, depth, color } }];
    return [{ id: 'model', kind: 'survey-model', at: [0, 0, 0], params: { model: String(p.shape), width, height, depth, color, accent: p.accent } } satisfies ModuleSpec];
  },
  mount(raw) {
    return { elevation: resolveParams(surveyObject, raw).elevation as number };
  },
};
