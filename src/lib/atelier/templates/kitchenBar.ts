import { allStock, getHardware, getMaterial, getRule } from '../catalog';
import { overhangSupport } from '../modules/worktop';
import { AtelierError } from '../validate';
import { doorLayout, DOOR_EDGE_GAP, DOOR_GAP } from '../modules/door';
import type { ModuleSpec } from '../types';
import { resolveParams, type TemplateDef } from './index';
import { PLINTH_SETBACK } from './bookcase';

/** Plateau stratifie des meubles de cuisine. */
export const WORKTOP_MATERIAL = 'worktop-38';
/** Nez du plan de travail devant les portes quand le debord n'est pas en facade (mm). */
export const WORKTOP_NOSE = 20;
const BACK_MATERIAL = 'hardboard-3';

const counter = getRule('kitchenCounterHeight').value, bar = getRule('barHeight').value;

/**
 * Meuble bas de cuisine (caisson sur plinthe en retrait, dos, portes) et plan de travail qui deborde d'un cote pour
 * faire bar ; le soutien du debord est choisi par le module `worktop`.
 */
export const kitchenBar: TemplateDef = {
  id: 'kitchen-bar',
  name: 'Meuble de cuisine avec bar',
  rules: ['kitchenCounterHeight', 'barHeight'],
  params: [
    { key: 'width', label: 'Largeur du caisson', type: 'number', unit: 'mm', min: 400, max: 2400, step: 10, default: 1200 },
    { key: 'depth', label: 'Profondeur du caisson (dos compris)', type: 'number', unit: 'mm', min: 300, max: 650, step: 10, default: 580 },
    { key: 'height', label: 'Hauteur du plan de travail', type: 'number', unit: 'mm', min: counter, max: bar + 50, step: 10, default: counter },
    { key: 'doors', label: 'Portes', type: 'number', min: 0, max: 2, step: 1, default: 2 },
    { key: 'overhangSide', label: 'Cote du bar', type: 'choice', default: 'right', choices: [
      { value: 'back', label: 'Arriere' }, { value: 'front', label: 'Avant' }, { value: 'left', label: 'Gauche' }, { value: 'right', label: 'Droite' }] },
    { key: 'overhang', label: 'Debord du bar', type: 'number', unit: 'mm', min: 0, max: 600, step: 10, default: 300 },
    { key: 'material', label: 'Panneau du caisson', type: 'choice', default: 'chipboard-melamine-18', choices: [
      { value: 'chipboard-melamine-18', label: 'Agglomere melamine 18 mm' }, { value: 'plywood-18', label: 'Contreplaque 18 mm' }, { value: 'mdf-18', label: 'MDF 18 mm' }] },
  ],
  expand(raw) {
    const p = resolveParams(kitchenBar, raw);
    const width = p.width as number, depth = p.depth as number, height = p.height as number, doors = p.doors as number;
    const side = p.overhangSide as string, overhang = p.overhang as number, material = p.material as string;
    const support = overhang > 0 ? overhangSupport(overhang) : null;
    if (support?.kind === 'brackets' && side === 'front') {
      throw new AtelierError('template.params.overhangSide', `debord avant de ${overhang} mm : il faudrait des consoles, qui tomberaient sur les portes ou la face ouverte ; mettre le bar sur un autre cote ou limiter le debord a ${getRule('worktopOverhangUnsupported').value} mm`);
    }
    // Consoles d'un bar arriere : vissees dans un dos plein du panneau du caisson (18 mm), jamais dans un fond de 3 mm.
    const backMaterial = support?.kind === 'brackets' && side === 'back' ? material : BACK_MATERIAL;
    const e = getMaterial(material).thickness, eb = getMaterial(backMaterial).thickness, et = getMaterial(WORKTOP_MATERIAL).thickness;
    const plinth = getRule('toeKickHeight').value;
    const ch = height - et;
    const front = depth + (doors > 0 ? e : 0);
    if (support?.kind === 'legs') {
      const leg = getHardware(support.ref).dims;
      if (ch < leg.heightMin || ch > leg.heightMax) {
        throw new AtelierError('template.params.overhang', `debord de ${overhang} mm : pieds de bar necessaires (${leg.heightMin}-${leg.heightMax} mm), incompatibles avec ${ch} mm sous le plateau ; reduire le debord ou la hauteur`);
      }
    }
    const modules: ModuleSpec[] = [
      { id: 'back', kind: 'back', at: [0, 0, 0], params: { width, height: ch, material: backMaterial } },
      { id: 'carcass', kind: 'carcass', at: [0, 0, eb], params: { width, height: ch, depth: depth - eb, columns: 1, plinth, material } },
      { id: 'plinth', kind: 'plinth', at: [e, 0, depth - PLINTH_SETBACK - e], params: { width: width - 2 * e, height: plinth, material } },
    ];
    let x = DOOR_EDGE_GAP;
    if (doors > 0) doorLayout(width, doors).forEach((w, i) => {
      modules.push({ id: `door-${i + 1}`, kind: 'door', at: [x, plinth + DOOR_EDGE_GAP, depth],
        params: { width: w, height: ch - plinth - 2 * DOOR_EDGE_GAP, material, side: i < doors / 2 ? 'left' : 'right' } });
      x += w + DOOR_GAP;
    });
    const nose = side === 'front' ? 0 : WORKTOP_NOSE;
    const left = side === 'left' ? overhang : 0, right = side === 'right' ? overhang : 0;
    const back = side === 'back' ? overhang : 0, frontOver = side === 'front' ? overhang : 0;
    // Un plan de travail ne se raboute pas : sa profondeur doit tenir dans le plus profond des formats du commerce.
    const maxDepth = Math.max(...allStock().filter(f => f.materialId === WORKTOP_MATERIAL && f.kind === 'sheet').map(f => f.width));
    if (front + nose > maxDepth) throw new AtelierError('template.params.depth', `plan de travail de ${front + nose} mm de profondeur : les formats du commerce font au plus ${maxDepth} mm`);
    if (back + front + nose + frontOver > maxDepth) {
      throw new AtelierError('template.params.overhang', `debord ${side === 'back' ? 'arriere' : 'avant'} de ${overhang} mm : plateau de ${back + front + nose + frontOver} mm de profondeur, les plans de travail du commerce font au plus ${maxDepth} mm ; mettre le bar a gauche ou a droite, ou limiter le debord a ${maxDepth - front - nose} mm`);
    }
    modules.push({ id: 'worktop', kind: 'worktop', at: [-left, ch, -back], params: {
      length: width + left + right, depth: back + front + nose + frontOver, material: WORKTOP_MATERIAL, side, overhang,
    } });
    return modules;
  },
};
