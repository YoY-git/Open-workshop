import type { AtelierProfile, HardwareLine, JoineryMode, ToolId } from './types';

/** Une liaison entre deux pieces (ex. dessus / montant), de la profondeur de la piece portee. */
export interface Joint { moduleId: string; depth: number; thickness: number; label: string; /** Meuble d'exterieur : visserie inox. */ outdoor?: boolean }

export const JOINERY_INFO: Record<JoineryMode, { label: string; tools: ToolId[]; pros: string; cons: string }> = {
  screws: { label: 'Vis directes avec avant-trou', tools: ['drill'], pros: 'Le plus simple, une perceuse suffit.', cons: 'Tetes de vis visibles sur les cotes.' },
  confirmat: { label: 'Vis Confirmat', tools: ['drill'], pros: 'Tres solide dans l\'agglomere, demontable.', cons: 'Percage etage (meche Confirmat), tetes a cacher par des caches.' },
  dowels: { label: 'Tourillons + colle', tools: ['drill', 'dowel-jig'], pros: 'Invisible, propre.', cons: 'Demande un gabarit de percage et de la precision ; non demontable.' },
  pocket: { label: 'Vis de poche', tools: ['drill', 'pocket-jig'], pros: 'Rapide, invisible d\'un cote.', cons: 'Demande un gabarit de vis de poche.' },
};

const FASTENER: Record<JoineryMode, string> = {
  screws: 'screw-chipboard-4x40', confirmat: 'confirmat-7x50', dowels: 'dowel-8x40', pocket: 'pocket-screw-32',
};

/** Vis inox A2 4 x 40 (Weldom) des liaisons exterieures. */
export const OUTDOOR_SCREW = 'screw-a2-4x40-pz-15-91182223';

/** Nombre d'elements par liaison : au moins 2, un tous les 150 mm de profondeur. */
const perJoint = (depth: number) => Math.max(2, Math.ceil(depth / 150));

export function jointHardware(mode: JoineryMode, joint: Joint): HardwareLine[] {
  const ref = joint.outdoor && mode === 'screws' ? OUTDOOR_SCREW : FASTENER[mode];
  const lines: HardwareLine[] = [{ ref, qty: perJoint(joint.depth), moduleId: joint.moduleId, purpose: joint.label }];
  if (mode === 'dowels') lines.push({ ref: 'wood-glue', qty: 1, moduleId: joint.moduleId, purpose: 'collage des tourillons' });
  return lines;
}

export const joineryAllowed = (mode: JoineryMode, profile: AtelierProfile): boolean =>
  JOINERY_INFO[mode].tools.every(tool => profile.tools.includes(tool));

/** Libelles des outils du profil d'atelier. */
export const TOOL_LABELS: Record<ToolId, string> = {
  drill: 'Perceuse-visseuse',
  'circular-saw': 'Scie circulaire',
  'track-saw': 'Scie plongeante sur rail',
  jigsaw: 'Scie sauteuse',
  'dowel-jig': 'Gabarit de tourillonnage',
  'pocket-jig': 'Gabarit de vis de poche',
  'hinge-bit': 'Meche a charniere 35 mm',
  'hammer-drill': 'Perceuse a percussion (beton, brique)',
};

/** Outils manquants au profil pour un mode d'assemblage (vide si permis). */
export const missingTools = (mode: JoineryMode, profile: AtelierProfile): ToolId[] =>
  JOINERY_INFO[mode].tools.filter(tool => !profile.tools.includes(tool));
