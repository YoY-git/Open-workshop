import { allHardware, DEFAULTS, getHardware, type Hardware } from '../catalog';
import type { Piece } from '../types';
import { reader, type ModuleDef } from './index';

/** Grammage minimal d'une bache d'abri (g/m2) : une 70 g se dechire en une saison (appel de Claude). */
export const MIN_TARP_GSM = 140;
/** Epaisseur dessinee de la bache (mm). */
export const TARP_T = 2;
/** Cote du rideau roule dessine devant, en haut (mm). */
export const ROLL = 60;
/** Pas des fixations vis + rondelle de la bache sur les traverses basses (mm). */
export const TARP_FIX_SPACING = 300;

/** Bache du catalogue qui couvre `length x width` (dans un sens ou l'autre) : la moins chere, puis la plus epaisse. */
export function tarpFor(length: number, width: number): Hardware | null {
  const covers = (h: Hardware) => (h.dims.length >= length && h.dims.width >= width) || (h.dims.length >= width && h.dims.width >= length);
  const fits = allHardware().filter(h => h.category === 'tarp' && (h.dims.gsm ?? 0) >= MIN_TARP_GSM && covers(h))
    .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || b.dims.gsm - a.dims.gsm || a.id.localeCompare(b.id));
  return fits[0] ?? null;
}

/** Nombre de fixations de la bache le long des cotes et du dos (bas de la bache). */
export const tarpFixings = (length: number, width: number) => Math.ceil((2 * width + length) / TARP_FIX_SPACING) + 1;

/**
 * Bache d'un lit-abri : dessus de la palette, cotes et dos jusqu'au sol, devant en rideau (dessine roule en haut).
 * `at` = coin arriere bas gauche de l'enveloppe ; la palette est a [TARP_T, ., TARP_T] ; `height` = dessus de la palette.
 */
export const tarp: ModuleDef = {
  kind: 'tarp',
  build(spec) {
    const p = reader(spec);
    const L = p.int('length'), W = p.int('width'), h = p.int('height'), ref = p.str('ref');
    const product = getHardware(ref);
    const [x0, y0, z0] = spec.at;
    const outerX = L + 2 * TARP_T, outerZ = W + TARP_T;
    const pieces: Piece[] = [];
    const add = (role: string, name: string, axis: Piece['thicknessAxis'], x: number, y: number, z: number, dx: number, dy: number, dz: number) =>
      pieces.push({ id: `${spec.id}:${role}`, name, moduleId: spec.id, material: 'pe-tarp', grain: 'free', thicknessAxis: axis, supply: 'bought',
        box: { x: x0 + x, y: y0 + y, z: z0 + z, dx, dy, dz } });
    add('top', 'Bache (dessus)', 'y', 0, h, 0, outerX, TARP_T, outerZ);
    add('left', 'Bache (cote gauche)', 'x', 0, 0, 0, TARP_T, h, outerZ);
    add('right', 'Bache (cote droit)', 'x', L + TARP_T, 0, 0, TARP_T, h, outerZ);
    add('back', 'Bache (dos)', 'z', 0, 0, 0, outerX, h, TARP_T);
    add('curtain', 'Rideau roule (bache)', 'y', 0, h - ROLL, outerZ, outerX, ROLL, ROLL);
    pieces[0].ref = ref;
    const n = tarpFixings(L, W), ids = pieces.map(q => q.id);
    return {
      pieces, joints: [],
      hardware: [
        { ref: DEFAULTS.frameScrew, qty: n, moduleId: spec.id, purpose: 'fixation de la bache' },
        { ref: DEFAULTS.tarpWasher, qty: n, moduleId: spec.id, purpose: 'rondelles de la bache' },
        { ref: DEFAULTS.bungee, qty: 2, moduleId: spec.id, purpose: 'tendeurs du rideau' },
      ],
      steps: [
        { phase: 'fit', text: `Poser ${product.name} sur la palette, la rabattre sur les cotes et le dos jusqu'au sol et la visser avec une rondelle large dans les traverses basses, tous les ${TARP_FIX_SPACING / 10} cm (${n} points).`, pieceIds: ids },
        { phase: 'fit', text: 'Devant, laisser pendre la bache en rideau : la rouler et la tenir en haut avec les deux tendeurs ; pour fermer, la derouler, passer chaque tendeur autour du pied d\'un montant avant et l\'accrocher dans un oeillet du bas.', pieceIds: [`${spec.id}:curtain`] },
      ],
    };
  },
};
