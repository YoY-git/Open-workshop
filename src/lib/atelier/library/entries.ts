import { TEMPLATES, resolveParams } from '../templates';
import type { AtelierBlock } from '../types';

/**
 * Bibliotheque "Mes meubles" : un exemple : le mobilier d'un appartement, releve sur photos (2026-11-30).
 * Cotes en cm. `estime` = lu a l'oeil sur des photos grand-angle ; passer a `mesure` une fois la cote prise au metre.
 * Chaque meuble des photos est un objet releve detaille (`survey-object` et son modele, cotes en mm) ; le type
 * `catalogId` reste possible pour un meuble du catalogue openPlan3D.
 */
export type Family = 'assises' | 'tables' | 'rangements' | 'musique' | 'plantes' | 'luminaires' | 'deco' | 'cuisine' | 'balcon' | 'a-construire';

export const FAMILIES: { id: Family; label: string; icon: string }[] = [
  { id: 'assises', label: 'Assises', icon: '🛋️' },
  { id: 'tables', label: 'Tables et dessertes', icon: '🪵' },
  { id: 'rangements', label: 'Rangements', icon: '📚' },
  { id: 'a-construire', label: 'Rangements a construire', icon: '🪚' },
  { id: 'musique', label: 'Musique et hi-fi', icon: '🎸' },
  { id: 'plantes', label: 'Plantes', icon: '🪴' },
  { id: 'luminaires', label: 'Luminaires', icon: '💡' },
  { id: 'deco', label: 'Deco et petits objets', icon: '🏺' },
  { id: 'cuisine', label: 'Cuisine', icon: '🍳' },
  { id: 'balcon', label: 'Balcon', icon: '🪴' },
];

export type EntryShape =
  | { catalogId: string; width: number; depth: number; height: number; color?: string }
  | { atelier: AtelierBlock };

export interface LibraryEntry {
  id: string;
  name: string;
  family: Family;
  status: 'mesure' | 'estime';
  shape: EntryShape;
  /** On peut poser des objets dessus (dessus = hauteur de pose + hauteur). */
  surface?: boolean;
  /** Petit objet : se pose sur la surface sous lui quand on le lache. */
  posable?: boolean;
  note?: string;
}

/**
 * Objet releve (gabarit `survey-object`) : modele detaille `look.shape` (voir `src/lib/atelier/models/`) dans
 * l'enveloppe des cotes, couleur principale `color` et secondaire `look.accent` (pieds, stand, pot, plaid...),
 * hauteur de pose `look.elevation` (mm) pour un objet suspendu ou accroche. Cotes en cm, converties en mm entiers.
 */
const box = (id: string, name: string, family: Family, [width, depth, height]: [number, number, number], color: string,
  extra: Partial<LibraryEntry> = {}, look: { shape?: string; accent?: string; elevation?: number } = {}): LibraryEntry => ({
  id, name, family, status: 'estime', ...extra,
  shape: { atelier: { version: 1, name, template: { id: 'survey-object', params: {
    width: Math.round(width * 10), depth: Math.round(depth * 10), height: Math.round(height * 10), elevation: 0, color, ...look } } } },
});

export const LIBRARY: LibraryEntry[] = [
  box('canape', 'Canape cuir noir', 'assises', [186, 90, 74], '#2b2b2b', { status: 'mesure', surface: true }, { shape: 'sofa', accent: '#857f7a' }),
  box('fauteuil-rotin', 'Fauteuil en rotin', 'assises', [58, 65, 90], '#d2b07a', {}, { shape: 'rattan-armchair', accent: '#ece6da' }),
  box('chaise-noire', 'Chaise noire', 'assises', [42, 45, 85], '#222222', {}, { shape: 'chair' }),
  box('tabouret-noir', 'Tabouret haut noir', 'assises', [35, 35, 65], '#1f1f1f', {}, { shape: 'stool', accent: '#1a1a1a' }),

  box('table-basse', 'Table basse en bois massif', 'tables', [110, 65, 45], '#cdb38f', { surface: true }, { shape: 'coffee-table' }),
  box('table-ronde', 'Table ronde en bois (bureau)', 'tables', [161, 161, 75], '#5a3a22', { surface: true, note: 'diametre 161 mesure' }, { shape: 'round-table' }),
  box('console-noire', 'Console noire (hi-fi)', 'tables', [90, 35, 70], '#1f1f1f', { surface: true }, { shape: 'console' }),
  box('sellette', 'Sellette noire', 'tables', [30, 30, 60], '#2a2a2a', { surface: true }, { shape: 'plant-stand' }),

  box('bibliotheque-blanche', 'Bibliotheque blanche etroite', 'rangements', [40, 28, 202], '#f4f4f4', { surface: true }, { shape: 'bookshelf', accent: '#e6e4de' }),
  box('etagere-epices', 'Etagere a epices en bois', 'rangements', [50, 20, 75], '#3b2a1e', { posable: true, surface: true }, { shape: 'rack' }),

  {
    id: 'etageres-murales', name: 'Etageres murales sur equerres', family: 'a-construire', status: 'estime',
    note: 'Longueur, profondeur et hauteur de chaque tablette reglables (onglet Atelier)',
    shape: { atelier: { version: 1, name: 'Etageres murales', template: { id: 'wall-shelves', params: {} } } },
  },
  {
    id: 'bibliotheque-a-construire', name: 'Bibliotheque a construire', family: 'a-construire', status: 'estime',
    note: 'Largeur, hauteur, profondeur, colonnes et hauteur de chaque tablette reglables (onglet Atelier)',
    shape: { atelier: { version: 1, name: 'Bibliotheque', template: { id: 'bookcase', params: {} } } },
  },

  // Sous la nappe jaune des photos : un piano numerique (2026-12-01), modelise sans le tissu.
  box('piano-numerique', 'Piano numerique', 'musique', [136, 42, 95], '#1c1a19', { surface: true, note: 'cache par un tissu jaune sur les photos ; pupitre leve compris' }, { shape: 'digital-piano', accent: '#b8954a' }),
  box('guitare-folk', 'Guitare folk sur stand', 'musique', [40, 35, 105], '#d9a75b', {}, { shape: 'guitar', accent: '#2a2a2a' }),
  box('guitare-electrique', 'Guitare electrique sur stand', 'musique', [38, 35, 100], '#7a3b1c', {}, { shape: 'electric-guitar', accent: '#2a2a2a' }),
  box('enceinte-monitor', 'Enceinte de monitoring', 'musique', [20, 25, 30], '#222222', { posable: true }, { shape: 'monitor-speaker', accent: '#c0703a' }),
  box('ampli', 'Ampli hi-fi', 'musique', [43, 30, 8], '#111111', { posable: true, surface: true }, { shape: 'amplifier' }),
  box('enceinte-pied', 'Enceinte sur pied', 'musique', [30, 30, 115], '#222222', {}, { shape: 'speaker-stand', accent: '#2a2a2a' }),

  box('dracaena', 'Grande plante (dracaena)', 'plantes', [50, 50, 170], '#3d6b35', {}, { shape: 'dracaena', accent: '#5a5550' }),
  box('avocatier', 'Avocatier', 'plantes', [60, 60, 150], '#4f7d3a', {}, { shape: 'avocado-tree', accent: '#5a3322' }),
  box('plante-pot', 'Petite plante en pot', 'plantes', [25, 25, 40], '#4f8a3a', { posable: true }, { shape: 'potted-plant', accent: '#b5532d' }),

  box('coleus', 'Coleus rouge en pot', 'plantes', [35, 35, 40], '#b8324a', { posable: true }, { shape: 'potted-plant', accent: '#8a5a3a' }),
  box('plante-araignee', 'Plante araignee', 'plantes', [50, 50, 45], '#6f9a45', { posable: true }, { shape: 'spider-plant', accent: '#c9b59a' }),
  box('monstera', 'Monstera en pot', 'plantes', [55, 45, 55], '#2f5a2a', { posable: true }, { shape: 'monstera', accent: '#ece8de' }),
  box('pothos-suspendu', 'Pothos en suspension macrame', 'plantes', [30, 30, 90], '#4f8a3a', {}, { shape: 'hanging-plant', accent: '#3aa59a', elevation: 1100 }),
  box('bouquet-seche', 'Grand bouquet de fleurs sechees', 'plantes', [45, 45, 80], '#b79a72', { posable: true }, { shape: 'dried-bouquet', accent: '#d8cbb3' }),

  box('lampadaire', 'Lampadaire noir', 'luminaires', [30, 30, 180], '#222222', {}, { shape: 'torchiere' }),
  box('lampe-lave', 'Lampe a lave bleue', 'luminaires', [12, 12, 40], '#2f6fd6', { posable: true }, { shape: 'lava-lamp', accent: '#b8bcc4' }),
  // Globe de 30 cm et son cordon jusqu'au plafond (303 cm) : bas du globe a 200 cm, estime sur les photos.
  box('suspension-verte', 'Suspension en verre vert', 'luminaires', [25, 25, 103], '#4d6b3c',
    { note: 'globe de 30 cm, cordon compris jusqu\'au plafond a 303 cm' }, { shape: 'pendant-globe', accent: '#111111', elevation: 2000 }),

  box('suspension-couloir', 'Suspension du couloir', 'luminaires', [25, 25, 103], '#d9cdb0', { note: 'globe clair, cordon jusqu au plafond' }, { shape: 'pendant-globe', accent: '#8a6a3a', elevation: 2000 }),
  box('rosace', 'Rosace de plafond', 'luminaires', [45, 45, 4], '#f1eee8', { note: 'dessus au plafond (303 cm)' }, { shape: 'ceiling-rose', accent: '#f1eee8', elevation: 2990 }),

  box('vase-poisson', 'Pichet poisson rouge', 'deco', [15, 15, 25], '#d0201b', { posable: true }, { shape: 'fish-pitcher' }),
  box('vase-bleu', 'Petit vase bleu', 'deco', [10, 10, 15], '#7fb3c9', { posable: true }, { shape: 'ribbed-vase' }),
  box('tableau-cuisine', 'Tableau encadre (cuisine)', 'deco', [50, 3, 72], '#b07a46', {}, { shape: 'framed-art', accent: '#efe9dc', elevation: 1500 }),
  box('tableau-botanique', 'Dessin botanique encadre', 'deco', [42, 3, 36], '#4b3d47', {}, { shape: 'botanical-print', accent: '#ece6d6', elevation: 1400 }),
  box('coussin-blanc', 'Coussin blanc a dessin', 'deco', [45, 15, 45], '#f2efe8', { posable: true }, { shape: 'cushion', accent: '#1e1e1e' }),
  box('coussin-noir', 'Coussin noir', 'deco', [45, 15, 45], '#1b1b1b', { posable: true }, { shape: 'cushion', accent: '#1b1b1b' }),
  box('ordinateur-argent', 'Ordinateur portable argent', 'deco', [34, 30, 23], '#b8bbbf', { posable: true }, { shape: 'laptop', accent: '#dde6f0' }),
  box('ordinateur-noir', 'Ordinateur portable noir', 'deco', [36, 31, 24], '#232323', { posable: true }, { shape: 'laptop', accent: '#1d2228' }),
  box('assiette-bleue', 'Assiette bleue', 'deco', [26, 26, 2], '#4f8fc0', { posable: true }, { shape: 'plate', accent: '#4f8fc0' }),
  box('tasse', 'Tasse', 'deco', [12, 9, 10], '#e8e2d6', { posable: true }, { shape: 'mug', accent: '#7a4a2a' }),
  box('livres-cuisine', 'Livres de cuisine', 'deco', [35, 22, 28], '#e8c32a', { posable: true }, { shape: 'book-row', accent: '#e98fb8' }),
  box('carton', 'Carton ouvert', 'deco', [58, 56, 52], '#c8a57a', { posable: true, note: 'rabats ouverts compris' }, { shape: 'cardboard-box', accent: '#f4f2ee' }),
  box('parapluie', 'Parapluie canne', 'deco', [12, 8, 88], '#d8dde0', {}, { shape: 'umbrella', accent: '#c9a47a' }),
  box('miroir-pied', 'Miroir pose au sol', 'deco', [40, 3, 150], '#151515', {}, { shape: 'floor-mirror', accent: '#d5dade' }),
  box('portrait-peint', 'Portrait peint (toile posee)', 'deco', [28, 3, 24], '#c4502b', { posable: true }, { shape: 'painted-portrait', accent: '#3a2418' }),

  box('micro-ondes', 'Micro-ondes', 'cuisine', [46, 35, 26], '#222222', { posable: true, surface: true }, { shape: 'microwave', accent: '#b8bcc0' }),
  box('bouilloire', 'Bouilloire rouge', 'cuisine', [20, 15, 25], '#b0202a', { posable: true }, { shape: 'kettle', accent: '#1a1a1a' }),
  box('cafetiere', 'Cafetiere', 'cuisine', [20, 20, 35], '#2a2a2a', { posable: true }, { shape: 'coffee-maker', accent: '#c0c4c8' }),
  box('poubelle', 'Poubelle inox', 'cuisine', [30, 30, 65], '#c8cacc', {}, { shape: 'pedal-bin', accent: '#1a1a1a' }),
  box('frigo', 'Refrigerateur-congelateur', 'cuisine', [55, 58, 145], '#efece2', { surface: true }, { shape: 'fridge-freezer', accent: '#c9b48a' }),
  box('plaque-cuisson', 'Plaque de cuisson induction', 'cuisine', [58, 34, 2], '#141414', { posable: true }, { shape: 'cooktop', accent: '#8a8a8a' }),
  box('friteuse', 'Friteuse a air', 'cuisine', [30, 35, 32], '#1c1c1c', { posable: true }, { shape: 'air-fryer', accent: '#4a4d52' }),
  box('theiere', 'Theiere grise', 'cuisine', [20, 15, 18], '#8e9193', { posable: true }, { shape: 'teapot', accent: '#6f7274' }),
  box('pot-ustensiles', 'Pot a ustensiles', 'cuisine', [12, 12, 30], '#2b2b2b', { posable: true }, { shape: 'utensil-crock', accent: '#b98a55' }),
  box('corbeille-fruits', 'Corbeille de fruits', 'cuisine', [28, 28, 18], '#8a8a8a', { posable: true }, { shape: 'fruit-bowl', accent: '#e8781e' }),
  box('potiron', 'Potiron', 'cuisine', [20, 20, 15], '#e07a26', { posable: true }, { shape: 'pumpkin', accent: '#6e6a3c' }),
  box('bocal', 'Bocal en verre', 'cuisine', [12, 12, 28], '#e3c46a', { posable: true }, { shape: 'glass-jar', accent: '#c9a06a' }),
  box('planche', 'Planche a decouper', 'cuisine', [30, 2, 40], '#f2f0ea', { posable: true }, { shape: 'cutting-board', accent: '#cfc8b8' }),
  box('corbeille-osier', 'Corbeille en osier', 'cuisine', [30, 25, 15], '#b88a4f', { posable: true }, { shape: 'storage-basket', accent: '#efb3c1' }),

  box('table-balcon', 'Table pliante a lattes', 'balcon', [55, 54, 70], '#a39581', { surface: true }, { shape: 'bistro-table', accent: '#1f1f1f' }),
  box('chaise-balcon', 'Chaise pliante a lattes', 'balcon', [40, 40, 79], '#a39581', {}, { shape: 'bistro-chair', accent: '#1f1f1f' }),
  box('chaise-repliee', 'Chaise pliante repliee', 'balcon', [40, 8, 85], '#a39581', {}, { shape: 'folded-chair', accent: '#1f1f1f' }),
  box('etendoir', 'Etendoir a linge', 'balcon', [80, 55, 95], '#f2f2f2', {}, { shape: 'drying-rack', accent: '#2a2d34' }),
  box('balai', 'Balai brosse', 'balcon', [30, 8, 125], '#6b4e3a', {}, { shape: 'broom', accent: '#e8e8e8' }),
  box('balai-franges', 'Balai a franges', 'balcon', [30, 25, 125], '#d6d0c2', {}, { shape: 'mop', accent: '#8fc3d8' }),
  box('seau', 'Seau bleu', 'balcon', [30, 30, 28], '#8ec5dc', {}, { shape: 'bucket', accent: '#8ec5dc' }),
  box('caisse-verte', 'Caisse plastique verte', 'balcon', [40, 30, 15], '#2f8a4a', { surface: true }, { shape: 'crate', accent: '#2f8a4a' }),
  box('bac-noir', 'Grand bac noir', 'balcon', [45, 45, 75], '#1c1c1c', { surface: true }, { shape: 'storage-bin', accent: '#4a4e55' }),
  box('hublot', 'Hublot de plafond', 'balcon', [28, 28, 10], '#f4f1ea', { note: 'dessus au plafond du balcon' }, { shape: 'bulkhead-light', accent: '#d8d8d4', elevation: 2500 }),
  box('aloe', 'Aloe en pot', 'balcon', [45, 45, 45], '#6f9a5a', {}, { shape: 'aloe', accent: '#b5532d' }),
  box('yucca', 'Yucca en pot', 'balcon', [40, 40, 110], '#4f7a3a', {}, { shape: 'dracaena', accent: '#b5532d' }),
  box('pot-terre', 'Pot en terre cuite vide', 'balcon', [22, 22, 20], '#b5602f', { posable: true }, { shape: 'flower-pot', accent: '#9a4f28' }),
  box('pot-vert', 'Pot vert', 'balcon', [22, 22, 20], '#8cc43c', { posable: true }, { shape: 'flower-pot', accent: '#7ab030' }),
  box('tradescantia', 'Tradescantia en pot accroche', 'balcon', [30, 30, 60], '#7a3d7a', {}, { shape: 'hanging-plant', accent: '#1a1a1a', elevation: 1300 }),
];

export const getEntry = (id: string | undefined) => (id ? LIBRARY.find(e => e.id === id) : undefined);

/** Cotes affichees (cm) : celles du catalogue, ou celles du gabarit atelier (parametres en mm, defauts compris). */
export function entrySize(entry: LibraryEntry): { width: number; depth: number; height?: number } {
  if ('catalogId' in entry.shape) return { width: entry.shape.width, depth: entry.shape.depth, height: entry.shape.height };
  const t = entry.shape.atelier.template;
  if (!t) return { width: 0, depth: 0 };
  const p = resolveParams(TEMPLATES[t.id], t.params);
  const cm = (k: string) => (p[k] as number) / 10;
  switch (t.id) {
    case 'survey-object': case 'bookcase': return { width: cm('width'), depth: cm('depth'), height: cm('height') };
    case 'wall-shelves': return { width: cm('length'), depth: cm('depth') };
    case 'kitchen-bar': return { width: cm('width'), depth: cm('depth'), height: cm('height') };
    default: return { width: 0, depth: 0 };
  }
}
