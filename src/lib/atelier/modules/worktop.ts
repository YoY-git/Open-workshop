import { allHardware, DEFAULTS, getHardware, getMaterial, getRule } from '../catalog';
import type { HardwareLine, Piece } from '../types';
import { AtelierError } from '../validate';
import { grainFor, reader, type ModuleDef } from './index';
import { bracketArms, bracketAxes } from './wallShelf';

export type OverhangSide = 'front' | 'back' | 'left' | 'right';
/** Marge entre le bout du debord et le bout du bras d'equerre ou l'axe d'un pied (mm). */
export const SUPPORT_MARGIN = 50;
/** Longueur de bord libre soutenue par un pied de bar (mm). */
export const LEG_SPACING = 600;
const BRACKET_WIDTH = 30, BRACKET_THICKNESS = 4;

/** Bout de plateau laisse libre au-dela du bras d'une equerre (mm) : au-dela, pieds de bar. */
export const MAX_FREE_TIP = 100;

/** Consoles renforcees (gamme Dolmen) dans leur pose de vente (bras P sous le plateau). */
const reinforced = () => allHardware().filter(h => h.id.startsWith('bracket-dolmen-reinforced-'))
  .map(h => ({ id: h.id, ...bracketArms(h.id) }));

/**
 * Soutien d'un debord : aucun jusqu'a la regle ; sinon la console dont le bras sous le plateau est le plus long sans
 * depasser le debord et laisse au plus `MAX_FREE_TIP` de bout libre ; sinon pieds de bar au bord libre.
 */
export function overhangSupport(overhang: number):
  { kind: 'none' } | { kind: 'brackets'; ref: string; bearing: number; vertical: number } | { kind: 'legs'; ref: string } {
  if (overhang <= getRule('worktopOverhangUnsupported').value) return { kind: 'none' };
  const b = reinforced().filter(x => x.bearing <= overhang && overhang - x.bearing <= MAX_FREE_TIP).sort((a, c) => c.bearing - a.bearing)[0];
  return b ? { kind: 'brackets', ref: b.id, bearing: b.bearing, vertical: b.vertical } : { kind: 'legs', ref: DEFAULTS.barLeg };
}

/**
 * Plan de travail ; `at` = coin arriere bas gauche du plateau. Le debord `overhang` du cote `side` est la bande du plateau
 * hors caisson ; son soutien (equerres sous le plateau contre le caisson, ou pieds au bord) suit `overhangSupport`.
 */
export const worktop: ModuleDef = {
  kind: 'worktop',
  build(spec) {
    const p = reader(spec);
    const length = p.int('length'), depth = p.int('depth'), material = p.str('material'), overhang = p.int('overhang', 0);
    const side = (spec.params.side ?? 'back') as OverhangSide;
    if (!['front', 'back', 'left', 'right'].includes(side)) throw new AtelierError(`modules[${spec.id}].params.side`, 'cote inconnu');
    const e = getMaterial(material).thickness;
    const [x0, y0, z0] = spec.at;
    const top: Piece = { id: `${spec.id}:worktop`, name: 'Plan de travail', moduleId: spec.id, material, grain: grainFor(material), thicknessAxis: 'y',
      box: { x: x0, y: y0, z: z0, dx: length, dy: e, dz: depth } };
    const pieces: Piece[] = [top], hardware: HardwareLine[] = [];
    const steps: { phase: 'fit'; text: string; pieceIds: string[] }[] = [{ phase: 'fit', text: 'Poser le plan de travail et le visser par-dessous a travers le dessus du caisson.', pieceIds: [top.id] }];
    const along = side === 'back' || side === 'front' ? length : depth;
    // Repere local du bord : u le long du bord, v vers l'exterieur depuis la face du caisson ; conversion en x / z.
    const face = { back: overhang, front: depth - overhang, left: overhang, right: length - overhang }[side];
    const out = side === 'back' || side === 'left' ? -1 : 1;
    const toXZ = (u: number, v: number) => side === 'back' || side === 'front' ? { x: u, z: face + out * v } : { x: face + out * v, z: u };
    const box = (u: number, v: number, du: number, dv: number) => {
      const a = toXZ(u, v), b = toXZ(u + du, v + dv);
      return { x: x0 + Math.min(a.x, b.x), z: z0 + Math.min(a.z, b.z), dx: Math.abs(b.x - a.x), dz: Math.abs(b.z - a.z) };
    };
    const support = overhang > 0 ? overhangSupport(overhang) : { kind: 'none' as const };
    const rule = getRule('worktopOverhangUnsupported');
    const ruleText = `regle : jusqu'a ${rule.value} mm sans support${rule.verified ? '' : ', valeur prudente a verifier'}`;
    if (support.kind === 'none') {
      if (overhang > 0) steps.push({ phase: 'fit', text: `Debord de ${overhang} mm : sans support (${ruleText}).`, pieceIds: [top.id] });
    } else if (support.kind === 'brackets') {
      const { bearing, vertical } = support;
      const axes = bracketAxes(along);
      axes.forEach((u, i) => {
        const h = box(u - BRACKET_WIDTH / 2, -BRACKET_THICKNESS, BRACKET_WIDTH, bearing);
        pieces.push({ id: `${spec.id}:bracket-${i + 1}`, name: 'Equerre renforcee', moduleId: spec.id, material: 'steel', grain: 'free', thicknessAxis: 'y',
          supply: 'bought', ref: support.ref, box: { ...h, y: y0 - BRACKET_THICKNESS, dy: BRACKET_THICKNESS } });
        const v = box(u - BRACKET_WIDTH / 2, -BRACKET_THICKNESS, BRACKET_WIDTH, BRACKET_THICKNESS);
        pieces.push({ id: `${spec.id}:bracket-${i + 1}-face`, name: 'Equerre renforcee (bras vertical)', moduleId: spec.id, material: 'steel', grain: 'free',
          thicknessAxis: side === 'back' || side === 'front' ? 'z' : 'x', supply: 'bought', box: { ...v, y: y0 - vertical, dy: vertical - BRACKET_THICKNESS } });
      });
      // 3,5 x 16 : ne traverse ni un panneau de 18 mm ni le plateau de 38 mm (a confronter a la notice des consoles).
      hardware.push({ ref: 'screw-3.5x16', qty: 4 * axes.length, moduleId: spec.id, purpose: 'vissage des equerres renforcees' });
      steps.push({ phase: 'fit', text: `Debord de ${overhang} mm (${ruleText}) : ${axes.length} equerres renforcees ${getHardware(support.ref).name}, axes a ${axes.join(', ')} mm le long du bord, vissees sur la face du caisson et sous le plateau.`, pieceIds: [top.id] });
    } else {
      const leg = getHardware(support.ref);
      if (y0 < leg.dims.heightMin || y0 > leg.dims.heightMax) {
        throw new AtelierError(`modules[${spec.id}].params.overhang`, `debord de ${overhang} mm : pieds de bar necessaires, mais leur hauteur (${leg.dims.heightMin}-${leg.dims.heightMax} mm) ne convient pas a ${y0} mm sous le plateau`);
      }
      const n = Math.max(2, Math.ceil(along / LEG_SPACING)), w = leg.dims.width ?? 60;
      const us = Array.from({ length: n }, (_, i) => Math.round(SUPPORT_MARGIN + (i * (along - 2 * SUPPORT_MARGIN - w)) / (n - 1)));
      us.forEach((u, i) => {
        const b = box(u, overhang - SUPPORT_MARGIN - w, w, w);
        pieces.push({ id: `${spec.id}:leg-${i + 1}`, name: 'Pied de bar', moduleId: spec.id, material: 'steel', grain: 'free', thicknessAxis: 'y',
          supply: 'bought', ref: support.ref, box: { ...b, y: 0, dy: y0 } });
      });
      steps.push({ phase: 'fit', text: `Debord de ${overhang} mm, sans console du catalogue adaptee (bras sous le plateau plus long que le debord, ou bout libre de plus de ${MAX_FREE_TIP} mm) : ${n} pieds de bar sous le bord libre, a ${SUPPORT_MARGIN} mm du bord.`, pieceIds: [top.id] });
    }
    const warnings = support.kind === 'legs' ? [`Debord de ${overhang} mm soutenu par des pieds de bar (aucune console du catalogue ne convient).`] : [];
    return { pieces, joints: [], hardware, steps, warnings };
  },
};
