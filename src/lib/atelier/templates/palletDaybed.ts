import { getMaterial } from '../catalog';
import { minFrameHeight } from '../modules/battenFrame';
import { TARP_T, tarpFor } from '../modules/tarp';
import type { ModuleSpec } from '../types';
import { AtelierError } from '../validate';
import { resolveParams, type TemplateDef } from './index';

/**
 * Lit-abri de balcon : palette EUR posee sur une ossature en tasseaux traites (montants, traverses, equerres, patins),
 * bache etanche sur le dessus, les cotes et le dos, devant en rideau. `height` = dessus de la palette (sous la bache).
 * La bache enveloppe tout : palette et ossature sont decalees de son epaisseur dessinee (`TARP_T`).
 */
export const palletDaybed: TemplateDef = {
  id: 'pallet-daybed',
  name: 'Lit-abri sur palette',
  params: [
    { key: 'palletLength', label: 'Longueur de la palette', type: 'number', unit: 'mm', min: 800, max: 1300, step: 10, default: 1200 },
    { key: 'palletWidth', label: 'Largeur de la palette', type: 'number', unit: 'mm', min: 600, max: 1000, step: 10, default: 800 },
    { key: 'palletHeight', label: 'Hauteur de la palette', type: 'number', unit: 'mm', min: 100, max: 170, step: 1, default: 144 },
    { key: 'height', label: 'Hauteur du dessus de la palette', type: 'number', unit: 'mm', min: 310, max: 900, step: 10, default: 450 },
    { key: 'batten', label: 'Tasseau', type: 'choice', default: 'batten-treated-c3-36x36', choices: [
      { value: 'batten-treated-c3-36x36', label: 'Tasseau traite 36 x 36' }] },
  ],
  expand(raw) {
    const p = resolveParams(palletDaybed, raw);
    const L = p.palletLength as number, W = p.palletWidth as number, H = p.palletHeight as number;
    const height = p.height as number, batten = p.batten as string;
    const frameTop = height - H, min = minFrameHeight(getMaterial(batten).thickness);
    if (frameTop < min) {
      throw new AtelierError('template.params.height', `trop basse : il faut au moins ${min + H} mm pour la palette et deux rangs de traverses`);
    }
    const tarp = tarpFor(L + 2 * height, W + 2 * height);
    if (!tarp) throw new AtelierError('template.params.height', `aucune bache du catalogue ne couvre ${L + 2 * height} x ${W + 2 * height} mm`);
    const modules: ModuleSpec[] = [
      { id: 'frame', kind: 'batten-frame', at: [TARP_T, 0, TARP_T], params: { length: L, width: W, height: frameTop, material: batten } },
      { id: 'pallet', kind: 'pallet', at: [TARP_T, frameTop, TARP_T], params: { length: L, width: W, height: H, material: 'pallet-wood', fixings: 'brackets' } },
      { id: 'tarp', kind: 'tarp', at: [0, 0, 0], params: { length: L, width: W, height, ref: tarp.id } },
    ];
    return modules;
  },
};
