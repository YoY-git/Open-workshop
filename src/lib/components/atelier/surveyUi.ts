// Boite "Releve photo" : aides pures (etapes, libelles, selection de points). Coordonnees normalisees 0..1.
import type { Pt } from '$lib/atelier/survey/homography';
import type { Survey, SurveyElement, SurveyElementType, SurveyPhoto } from '$lib/atelier/survey/model';

/** Empreinte d'un releve pour savoir s'il a change : sans les photos (lourdes) ni les couleurs (re-echantillonnees
 * automatiquement au chargement). */
export function surveyFingerprint(survey: Survey | null): string {
  if (!survey) return '';
  return JSON.stringify({ ...survey, photos: survey.photos.map(({ image: _image, ...p }) =>
    ({ ...p, elements: p.elements.map(({ color: _color, ...e }) => e) })) });
}

/** Zones de couleur, radiateurs et objets d'une photo encore sans couleur (brouillon lu depuis le fichier). */
export function unsampled(photo: SurveyPhoto): SurveyElement[] {
  return photo.elements.filter(e => (e.type === 'wall-color' || e.type === 'radiator' || e.type === 'object') && !e.color);
}

export const TYPE_LABELS: Record<SurveyElementType, string> = {
  window: 'Fenetre', door: 'Porte', outlet: 'Prise', switch: 'Interrupteur', 'wall-light': 'Applique',
  radiator: 'Radiateur', object: 'Objet', 'wall-color': 'Couleur du mur',
};

export const TYPE_COLORS: Record<SurveyElementType, string> = {
  window: '#0ea5e9', door: '#a16207', outlet: '#2563eb', switch: '#7c3aed', 'wall-light': '#eab308',
  radiator: '#dc2626', object: '#64748b', 'wall-color': '#16a34a',
};

export const REFERENCE_COLOR = '#facc15';

/** Ou en est une photo : reference (moins de 4 points), elements, ou validee. */
export function photoStep(photo: SurveyPhoto): 'reference' | 'elements' | 'ready' {
  if (photo.validated) return 'ready';
  return photo.reference.length < 4 ? 'reference' : 'elements';
}

/** Indice du premier point a moins de `tol` de `p`, sinon -1. */
export function hitPoint(points: Pt[], p: Pt, tol: number): number {
  return points.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) <= tol);
}

/** Moitie centrale (en pixels) du rectangle de deux coins normalises : zone ou l'on echantillonne la couleur d'un objet. */
export function innerRect(a: Pt, b: Pt, w: number, h: number): { x0: number; y0: number; x1: number; y1: number } {
  const x0 = Math.min(a.x, b.x) * w, x1 = Math.max(a.x, b.x) * w, y0 = Math.min(a.y, b.y) * h, y1 = Math.max(a.y, b.y) * h;
  const dx = (x1 - x0) / 4, dy = (y1 - y0) / 4;
  return { x0: x0 + dx, y0: y0 + dy, x1: x1 - dx, y1: y1 - dy };
}

/** Profondeur saisie (cm) : vide ou illisible = valeur par defaut ; bornee a 1..150 comme a la lecture du releve. */
export function readDepth(raw: string): number | undefined {
  const v = raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(v) ? Math.min(150, Math.max(1, v)) : undefined;
}

/** Cote au metre saisie (cm) : vide, illisible ou negative = pas de cote. */
export function readMeasure(raw: string): number | undefined {
  const v = raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : undefined;
}

export const SHOOTING_TIPS = [
  'Chaque mur de face, si possible entier, a distance, sans grand-angle 0.5x.',
  'Un mur trop long ou cache par un meuble : plusieurs photos qui se recouvrent, chacune avec 4 points connus.',
  'Deux vues en diagonale de la piece (sol, plafond, meubles : plan 4b).',
  'Cotes au metre : hauteur sous plafond, une longueur interieure par mur (d\'une face interieure a l\'autre).',
  'Epaisseur d\'un mur : dans l\'embrasure d\'une porte ou d\'une fenetre.',
];
