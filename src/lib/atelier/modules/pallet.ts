import { DEFAULTS, getHardware, getPalletRule } from '../catalog';
import { AtelierError } from '../validate';
import type { Piece } from '../types';
import { reader, type ModuleDef } from './index';

/** Epaisseur des planches et traverses d'une palette EUR (mm, sources tierces : a mesurer sur la sienne). */
export const PALLET_BOARD = 22;
/** Largeurs des planches du dessus (mm) : larges 145 et etroites 100 en alternance (fiche EPAL). */
export const PALLET_TOP_WIDTHS = [145, 100, 145, 100, 145];
const WIDE = 145, NARROW = 100;

/** Positions de depart d'elements de largeurs `widths` repartis sur `span` (premier et dernier aux bords). */
function spread(span: number, widths: number[], path: string): number[] {
  const free = span - widths.reduce((s, w) => s + w, 0);
  if (free < 0) throw new AtelierError(path, `trop petite pour ses planches (${span} mm)`);
  const gap = free / (widths.length - 1);
  let pos = 0;
  return widths.map(w => { const p = Math.round(pos); pos += w + gap; return p; });
}

/**
 * Palette entiere de reemploi posee a plat ; `at` = coin arriere bas gauche ; x = longueur, z = largeur.
 * De bas en haut : 3 planches de dessous (le long de x), 9 des, 3 traverses (le long de z), 5 planches de dessus (le long de x).
 * Aucune piece n'est a decouper ; la premiere planche du dessus porte l'article `pallet-eur` (une palette a recuperer).
 * `fixings: 'brackets'` (facultatif) : palette fixee sur l'ossature par une equerre sous chaque bout de planche de dessous
 * (bras vertical contre la traverse haute, bras horizontal sous la planche : les des empechent de visser par-dessus).
 */
export const pallet: ModuleDef = {
  kind: 'pallet',
  build(spec) {
    const p = reader(spec);
    const length = p.int('length'), width = p.int('width'), height = p.int('height'), material = p.str('material');
    const path = `modules[${spec.id}].params`;
    const t = PALLET_BOARD, block = height - 3 * t;
    if (block < 40) throw new AtelierError(`${path}.height`, `trop faible pour une palette : des de ${block} mm`);
    const [x0, y0, z0] = spec.at;
    const pieces: Piece[] = [];
    const add = (role: string, name: string, x: number, y: number, z: number, dx: number, dy: number, dz: number) =>
      pieces.push({ id: `${spec.id}:${role}`, name, moduleId: spec.id, material, grain: 'length', thicknessAxis: 'y', supply: 'reclaimed',
        box: { x: x0 + x, y: y0 + y, z: z0 + z, dx, dy, dz } });
    const xs3 = spread(length, [WIDE, WIDE, WIDE], `${path}.length`);
    const zsBottom = spread(width, [NARROW, NARROW, NARROW], `${path}.width`);
    const zsBlocks = spread(width, [NARROW, WIDE, NARROW], `${path}.width`);
    const zsTop = spread(width, PALLET_TOP_WIDTHS, `${path}.width`);
    zsBottom.forEach((z, i) => add(`bottom-${i + 1}`, 'Planche de dessous (palette)', 0, 0, z, length, t, NARROW));
    xs3.forEach((x, i) => zsBlocks.forEach((z, j) => add(`block-${i + 1}-${j + 1}`, 'De (palette)', x, t, z, WIDE, block, j === 1 ? WIDE : NARROW)));
    xs3.forEach((x, i) => add(`cross-${i + 1}`, 'Traverse (palette)', x, t + block, 0, WIDE, t, width));
    zsTop.forEach((z, i) => add(`top-${i + 1}`, 'Planche du dessus (palette)', 0, 2 * t + block, z, length, t, PALLET_TOP_WIDTHS[i]));
    const top = pieces.find(x => x.id === `${spec.id}:top-1`)!;
    top.ref = DEFAULTS.pallet;
    const rule = getPalletRule();
    const fixings = spec.params.fixings;
    if (fixings !== undefined && fixings !== 'brackets') throw new AtelierError(`${path}.fixings`, `doit valoir "brackets" (${String(fixings)})`);
    const fixed = fixings === 'brackets';
    const bottoms = pieces.filter(x => x.id.includes(':bottom-'));
    const brackets = 2 * bottoms.length, holes = getHardware(DEFAULTS.frameBracket).dims.holes ?? 4;
    return {
      pieces, joints: [],
      hardware: fixed ? [
        { ref: DEFAULTS.frameBracket, qty: brackets, moduleId: spec.id, purpose: 'fixation de la palette' },
        { ref: DEFAULTS.frameScrew, qty: brackets * holes, moduleId: spec.id, purpose: 'vissage des equerres de la palette' },
      ] : [],
      steps: [...(fixed ? [{
        phase: 'fit' as const,
        text: 'Poser la palette sur les traverses hautes et la fixer par une equerre sous chaque bout de planche de dessous : bras vertical contre la face interieure de la traverse haute, bras horizontal sous la planche.',
        pieceIds: bottoms.map(x => x.id),
      }] : []), {
        phase: 'prepare',
        text: `Choisir une palette ${rule.length} x ${rule.width} marquee HT (traitement thermique), jamais MB ; poncer le dessus ; retirer ou rabattre les clous qui depassent. Sections de palette approximatives : mesurer la sienne.`,
        pieceIds: [top.id],
      }],
    };
  },
};
