import { DEFAULTS, getHardware, getMaterial } from '../catalog';
import { MIN_INNER_HEIGHT } from '../modules/carcass';
import { doorLayout, DOOR_EDGE_GAP, DOOR_GAP } from '../modules/door';
import type { ModuleSpec } from '../types';
import { AtelierError } from '../validate';
import { resolveParams, type TemplateDef } from './index';

/** Materiau du dos (cote mur) d'un meuble d'exterieur. */
export const BALCONY_BACK_MATERIAL = 'plywood-ext-15';
/** Retrait des pieds par rapport aux bords du caisson (mm). */
export const FOOT_INSET = 30;

/**
 * Meuble de fond de balcon : palette entiere posee en plateau sur un caisson a portes (traverses hautes, sans dessus plein).
 * Dos du caisson et dos de la palette alignes contre le mur (z = 0) ; la palette deborde de `overhang` devant et sur les cotes.
 */
export const balconyCabinet: TemplateDef = {
  id: 'balcony-cabinet',
  name: 'Meuble de balcon sur palette',
  params: [
    { key: 'palletLength', label: 'Longueur de la palette', type: 'number', unit: 'mm', min: 800, max: 1300, step: 10, default: 1200 },
    { key: 'palletWidth', label: 'Largeur de la palette', type: 'number', unit: 'mm', min: 600, max: 1000, step: 10, default: 800 },
    { key: 'palletHeight', label: 'Hauteur de la palette', type: 'number', unit: 'mm', min: 100, max: 170, step: 1, default: 144 },
    { key: 'overhang', label: 'Debord de la palette (devant, cotes)', type: 'number', unit: 'mm', min: 0, max: 80, step: 5, default: 20 },
    { key: 'height', label: 'Hauteur hors tout', type: 'number', unit: 'mm', min: 500, max: 1100, step: 10, default: 900 },
    { key: 'doors', label: 'Portes', type: 'number', min: 1, max: 2, step: 1, default: 2 },
    { key: 'shelf', label: 'Tablette a mi-hauteur', type: 'bool', default: true },
    { key: 'feet', label: 'Pieds', type: 'choice', default: 'adjustable', choices: [{ value: 'adjustable', label: 'Pieds reglables' }, { value: 'none', label: 'Sans pieds' }] },
    { key: 'material', label: 'Panneau', type: 'choice', default: 'plywood-ext-18', choices: [
      { value: 'plywood-ext-18', label: 'Contreplaque exterieur 18 mm' }, { value: 'plywood-ext-15', label: 'Contreplaque exterieur 15 mm' },
      { value: 'plywood-18', label: 'Contreplaque interieur 18 mm (abrite seulement)' }] },
  ],
  expand(raw) {
    const p = resolveParams(balconyCabinet, raw);
    const L = p.palletLength as number, W = p.palletWidth as number, H = p.palletHeight as number, o = p.overhang as number;
    const height = p.height as number, doors = p.doors as number, material = p.material as string;
    const e = getMaterial(material).thickness, eb = getMaterial(BALCONY_BACK_MATERIAL).thickness;
    const footH = p.feet === 'adjustable' ? getHardware(DEFAULTS.foot).dims.heightMin : 0;
    const ch = height - H - footH;
    if (ch - 2 * e < MIN_INNER_HEIGHT) {
      throw new AtelierError('template.params.height', `trop faible : il reste ${ch} mm de caisson sous la palette (minimum ${2 * e + MIN_INNER_HEIGHT})`);
    }
    const cw = L - 2 * o, total = W - o - e, cd = total - eb;
    const modules: ModuleSpec[] = [
      { id: 'back', kind: 'back', at: [o, footH, 0], params: { width: cw, height: ch, material: BALCONY_BACK_MATERIAL } },
      { id: 'carcass', kind: 'carcass', at: [o, footH, eb], params: { width: cw, height: ch, depth: cd, columns: 1, plinth: 0, material, top: 'rails' } },
      { id: 'pallet', kind: 'pallet', at: [0, footH + ch, 0], params: { length: L, width: W, height: H, material: 'pallet-wood' } },
    ];
    if (p.shelf) {
      modules.push({ id: 'shelf', kind: 'shelf', at: [o + e, footH + e + Math.round((ch - 3 * e) / 2), eb], params: { width: cw - 2 * e, depth: cd, material, movable: false } });
    }
    let x = o + DOOR_EDGE_GAP;
    doorLayout(cw, doors).forEach((w, i) => {
      modules.push({ id: `door-${i + 1}`, kind: 'door', at: [x, footH + DOOR_EDGE_GAP, total],
        params: { width: w, height: ch - 2 * DOOR_EDGE_GAP, material, side: i < doors / 2 ? 'left' : 'right' } });
      x += w + DOOR_GAP;
    });
    if (footH > 0) {
      const side = getHardware(DEFAULTS.foot).dims.diameter ?? 40;
      for (const [fx, fz] of [[o + FOOT_INSET, eb + FOOT_INSET], [o + cw - FOOT_INSET - side, eb + FOOT_INSET],
        [o + FOOT_INSET, eb + cd - FOOT_INSET - side], [o + cw - FOOT_INSET - side, eb + cd - FOOT_INSET - side]]) {
        modules.push({ id: `foot-${modules.length}`, kind: 'foot', at: [fx, 0, fz], params: { height: footH } });
      }
    }
    return modules;
  },
};
