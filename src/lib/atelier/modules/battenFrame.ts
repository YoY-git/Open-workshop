import { DEFAULTS, getHardware, getMaterial } from '../catalog';
import type { Piece } from '../types';
import { AtelierError } from '../validate';
import { reader, type ModuleDef } from './index';

/** Hauteur des patins sous les montants (mm). */
export const PAD_H = 5;
/** Dessous des traverses basses (mm du sol) : 5 cm a enjamber devant, le sol reste libre dessous. */
export const LOW_RAIL_Y = 50;
/** Bras de l'equerre d'assemblage (mm) : equerre haute sous la traverse haute, equerre basse sous la traverse basse. */
const bracketArm = () => getHardware(DEFAULTS.frameBracket).dims.armA;

/**
 * Hauteur minimale de l'ossature (dessus des montants) pour deux rangs de traverses de section `section` : le bras de
 * l'equerre haute descend sous la traverse haute sans toucher la traverse basse.
 */
export const minFrameHeight = (section: number) => LOW_RAIL_Y + 2 * section + bracketArm();

/**
 * Ossature en tasseaux sous une palette : 4 montants aux coins sur patins, traverses hautes gauche / droite / arriere
 * (dessus = dessus des montants), traverses basses gauche / droite / arriere a `LOW_RAIL_Y` du sol, une equerre
 * d'assemblage sous chaque bout de traverse. Devant libre jusqu'au sol (pas de traverse basse avant : les deux cotes et
 * le dos contreventes, avec la palette fixee dessus, suffisent). `at` = coin arriere bas gauche de l'emprise ; `height` = dessus des montants.
 */
export const battenFrame: ModuleDef = {
  kind: 'batten-frame',
  build(spec) {
    const p = reader(spec);
    const L = p.int('length'), W = p.int('width'), H = p.int('height'), material = p.str('material');
    const path = `modules[${spec.id}].params`;
    const m = getMaterial(material);
    if (m.kind !== 'batten') throw new AtelierError(`${path}.material`, `doit etre un tasseau (${material})`);
    const s = m.thickness;
    if (H < minFrameHeight(s)) throw new AtelierError(`${path}.height`, `trop faible : au moins ${minFrameHeight(s)} mm pour deux rangs de traverses`);
    const [x0, y0, z0] = spec.at;
    const pieces: Piece[] = [];
    const add = (role: string, name: string, axis: Piece['thicknessAxis'], x: number, y: number, z: number, dx: number, dy: number, dz: number) =>
      pieces.push({ id: `${spec.id}:${role}`, name, moduleId: spec.id, material, grain: 'length', thicknessAxis: axis,
        box: { x: x0 + x, y: y0 + y, z: z0 + z, dx, dy, dz } });

    const corners = [['back-left', 0, 0], ['back-right', L - s, 0], ['front-left', 0, W - s], ['front-right', L - s, W - s]] as const;
    for (const [c, x, z] of corners) add(`post-${c}`, 'Montant', 'x', x, PAD_H, z, s, H - PAD_H, s);
    const topY = H - s;
    add('rail-top-left', 'Traverse haute gauche', 'x', 0, topY, s, s, s, W - 2 * s);
    add('rail-top-right', 'Traverse haute droite', 'x', L - s, topY, s, s, s, W - 2 * s);
    add('rail-top-back', 'Traverse haute arriere', 'z', s, topY, 0, L - 2 * s, s, s);
    add('rail-low-left', 'Traverse basse gauche', 'x', 0, LOW_RAIL_Y, s, s, s, W - 2 * s);
    add('rail-low-right', 'Traverse basse droite', 'x', L - s, LOW_RAIL_Y, s, s, s, W - 2 * s);
    add('rail-low-back', 'Traverse basse arriere', 'z', s, LOW_RAIL_Y, 0, L - 2 * s, s, s);
    const posts = pieces.filter(q => q.id.includes(':post-')), rails = pieces.filter(q => q.id.includes(':rail-'));

    // Patins : sous chaque montant, dans l'emprise (alignes sur le bord exterieur du montant).
    const pad = getHardware(DEFAULTS.pad), side = pad.dims.diameter ?? pad.dims.width ?? s;
    const pads: Piece[] = corners.map(([, x, z], i) => ({
      id: `${spec.id}:pad-${i + 1}`, name: 'Patin', moduleId: spec.id, material: 'pp-plastic', grain: 'free', thicknessAxis: 'y',
      supply: 'bought', ref: DEFAULTS.pad,
      box: { x: x0 + (x === 0 ? 0 : x + s - side), y: y0, z: z0 + (z === 0 ? 0 : z + s - side), dx: side, dy: PAD_H, dz: side },
    }));
    pieces.push(...pads);

    const brackets = 2 * rails.length;
    const holes = getHardware(DEFAULTS.frameBracket).dims.holes ?? 4;
    return {
      pieces, joints: [],
      hardware: [
        { ref: DEFAULTS.frameBracket, qty: brackets, moduleId: spec.id, purpose: 'equerres montant / traverse' },
        { ref: DEFAULTS.frameScrew, qty: brackets * holes, moduleId: spec.id, purpose: 'vissage des equerres' },
      ],
      steps: [
        { phase: 'prepare', text: 'Couper les tasseaux aux longueurs du debit (scie a main ; coupe en magasin si elle est proposee).', pieceIds: [...posts, ...rails].map(q => q.id) },
        { phase: 'structure', text: 'Assembler deux cadres de cote (deux montants, traverses haute et basse), puis les relier par les deux traverses arriere ; une equerre sous chaque bout de traverse, cote interieur (sous la traverse haute, et sous la traverse basse entre elle et le sol) ; verifier l\'equerrage (diagonales egales) avant de serrer. Le devant reste libre jusqu\'au sol.', pieceIds: [...posts, ...rails].map(q => q.id) },
        { phase: 'fit', text: 'Clouer un patin sous chaque montant (le bois ne touche pas le sol mouille).', pieceIds: pads.map(q => q.id) },
      ],
    };
  },
};
