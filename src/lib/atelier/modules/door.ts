import { DEFAULTS, getHardware, getHingeRule, getMaterial } from '../catalog';
import { AtelierError } from '../validate';
import { grainFor, reader, type ModuleDef } from './index';

/** Jeux des portes en applique totale (mm) : a chaque bord exterieur, et entre deux portes. */
export const DOOR_EDGE_GAP = 2;
export const DOOR_GAP = 3;
/** Distance de l'axe des charnieres extremes au haut et au bas de la porte (mm). */
export const HINGE_END_DISTANCE = 100;
/** Distance du bord de la cuvette au chant de la porte (mm) : valeur courante des cuvettes 35 mm, absente des fiches Weldom. */
export const CUP_EDGE_DISTANCE = 4;

/** Nombre de charnieres d'une porte de hauteur `height` (graphique Blum) ; au-dela du dernier seuil : erreur. */
export function hingesFor(height: number): number {
  const t = getHingeRule().thresholds.find(s => height <= s.maxHeight);
  if (!t) throw new AtelierError('height', `porte trop haute (${height} mm) pour la regle des charnieres`);
  return t.hinges;
}

/** Hauteurs des axes de charnieres depuis le bas de la porte : extremes a 100 mm, les autres a egale distance. */
export function hingePositions(height: number): number[] {
  const n = hingesFor(height), first = HINGE_END_DISTANCE, last = height - HINGE_END_DISTANCE;
  return Array.from({ length: n }, (_, i) => Math.round(first + (i * (last - first)) / (n - 1)));
}

/**
 * Largeurs de `count` portes en applique totale sur une facade de `width` : toutes egales (une seule bande de refente
 * en magasin) ; le reste de la division (moins de `count` mm) s'ajoute au jeu du bord droit.
 */
export function doorLayout(width: number, count: number): number[] {
  const free = width - 2 * DOOR_EDGE_GAP - (count - 1) * DOOR_GAP;
  return Array.from({ length: count }, () => Math.floor(free / count));
}

/** Porte en applique sur charnieres invisibles a cuvette 35 mm ; `at` = coin arriere bas gauche du panneau de porte. */
export const door: ModuleDef = {
  kind: 'door',
  build(spec) {
    const p = reader(spec);
    const width = p.int('width'), height = p.int('height'), material = p.str('material');
    const side = spec.params.side === 'right' ? 'right' : 'left';
    const hingeRef = typeof spec.params.hinge === 'string' ? spec.params.hinge : DEFAULTS.hinge;
    const hinge = getHardware(hingeRef);
    const e = getMaterial(material).thickness;
    const path = `modules[${spec.id}].params`;
    if ((hinge.dims.doorMin !== undefined && e < hinge.dims.doorMin) || (hinge.dims.doorMax !== undefined && e > hinge.dims.doorMax)) {
      throw new AtelierError(`${path}.material`, `epaisseur ${e} mm hors de la plage de la charniere (${hinge.dims.doorMin}-${hinge.dims.doorMax} mm)`);
    }
    let positions: number[];
    try { positions = hingePositions(height); }
    catch (err) { throw err instanceof AtelierError ? new AtelierError(`${path}.height`, err.message) : err; }
    const [x, y, z] = spec.at;
    const piece = { id: `${spec.id}:door`, name: 'Porte', moduleId: spec.id, material, grain: grainFor(material), thicknessAxis: 'z' as const,
      box: { x, y, z, dx: width, dy: height, dz: e } };
    const n = positions.length;
    return {
      pieces: [piece], joints: [],
      hardware: [
        { ref: hingeRef, qty: n, moduleId: spec.id, purpose: 'charnieres de porte' },
        { ref: 'screw-3.5x16', qty: 4 * n, moduleId: spec.id, purpose: 'vissage des charnieres' },
      ],
      requires: ['hinge-bit'],
      steps: [
        { phase: 'prepare', text: `Percer les cuvettes de charniere (35 mm, profondeur 12-13 mm, a ${CUP_EDGE_DISTANCE} mm du chant ${side === 'left' ? 'gauche' : 'droit'} : valeur a verifier sur la notice de la charniere) a ${positions.join(', ')} mm du bas de la porte.`, pieceIds: [piece.id] },
        { phase: 'fit', text: 'Visser les charnieres et leurs embases, clipser la porte, regler le jeu avec les 3 vis de reglage.', pieceIds: [piece.id] },
      ],
    };
  },
};
