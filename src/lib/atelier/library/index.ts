import type { FurnitureItem, Point } from '$lib/models/types';
import { getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { furnitureElevation } from '$lib/utils/furnitureElevation';
import { TEMPLATES } from '../templates';
import type { AtelierBlock, TemplateId } from '../types';
import { LIBRARY, entrySize, getEntry, type LibraryEntry } from './entries';

/**
 * Champs libres qu'Atelier Appart ajoute aux meubles du plan (comme `atelier`) : l'entree de bibliotheque d'origine,
 * le masquage, et la marque "on pose dessus" d'un meuble hors bibliotheque (dessus haut du bar).
 */
export interface LibraryFields {
  atelier?: AtelierBlock;
  atelierLib?: string;
  atelierHidden?: boolean;
  atelierSurface?: boolean;
}
type Item = FurnitureItem & LibraryFields;

/** Un meuble masque n'est ni dessine ni cliquable ; il reste dans le projet. */
export const isFurnitureShown = (item: FurnitureItem) => !(item as Item).atelierHidden;

/** Meuble du plan tire d'une entree de bibliotheque (bloc atelier copie : chaque exemplaire a le sien). */
export function libraryItem(entry: LibraryEntry, id: string, position: Point): Item {
  const base = { id, position: { ...position }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, atelierLib: entry.id,
    details: { note: `${entry.status === 'mesure' ? 'MESURE' : 'ESTIME sur photo'} : ${entry.name}${entry.note ? ` (${entry.note})` : ''}` } };
  if ('catalogId' in entry.shape) {
    const { catalogId, width, depth, height, color } = entry.shape;
    return { ...base, catalogId, width, depth, height, ...(color ? { color } : {}) };
  }
  return { ...base, catalogId: 'atelier', atelier: structuredClone(entry.shape.atelier) };
}

/** Catalogue : meubles sur lesquels on pose (plateau, dessus). */
const SURFACE_CATALOG = new Set(['table', 'dining_table', 'coffee_table', 'side_table', 'desk', 'counter', 'nightstand',
  'dresser', 'tv_stand', 'patio_table', 'fridge', 'sink_k', 'bookshelf', 'storage']);
/** Catalogue : petits objets qui se posent. */
const POSABLE_CATALOG = new Set(['table_lamp', 'potted_plant']);

const isSurface = (i: Item) => !!(getEntry(i.atelierLib)?.surface || i.atelierSurface || SURFACE_CATALOG.has(i.catalogId));
const isPosable = (i: Item) => {
  const entry = getEntry(i.atelierLib);
  return entry ? !!entry.posable : POSABLE_CATALOG.has(i.catalogId);
};

/** Le point est-il dans l'empreinte (rectangle tourne) du meuble ? */
function covers(i: Item, p: Point): boolean {
  const a = -(i.rotation * Math.PI) / 180, dx = p.x - i.position.x, dy = p.y - i.position.y;
  const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
  const { width, depth } = getFurnitureSize(i);
  return Math.abs(rx) <= width / 2 && Math.abs(ry) <= depth / 2;
}

/**
 * Hauteur de pose d'un petit objet lache sur le plan : le dessus de la plus haute surface visible sous son centre,
 * ou le sol (elevation omise). Renvoie les changements a appliquer, ou null s'il n'y a rien a changer (objet non
 * posable, ou deja a la bonne hauteur). Un objet releve recoit aussi la hauteur dans son bloc (mm), sinon la
 * regeneration de son modele la remettrait a l'ancienne valeur.
 */
export function settleOnSurface(item: Item, furniture: Item[]): Partial<Item> | null {
  if (!isPosable(item)) return null;
  let top: number | undefined;
  for (const s of furniture) {
    if (s.id === item.id || !isFurnitureShown(s) || !isSurface(s) || !covers(s, item.position)) continue;
    const t = Math.round((furnitureElevation(s) + getFurnitureSize(s).height) * 10) / 10;
    if (top === undefined || t > top) top = t;
  }
  const current = item.elevation;
  const block = item.atelier?.template?.id === 'survey-object' ? item.atelier : undefined;
  const mm = Math.round((top ?? 0) * 10);
  if (current === top || (top === undefined && (current === undefined || current === 0))) {
    if (!block || block.template!.params.elevation === mm) return null;
  }
  const updates: Partial<Item> = { elevation: top };
  if (block) updates.atelier = { ...block, template: { ...block.template!, params: { ...block.template!.params, elevation: mm } } };
  return updates;
}

/** Parametres (mm) qu'etirent les poignees du plan, par gabarit : largeur (x) et profondeur (y) du meuble. */
const RESIZE_KEYS: Partial<Record<TemplateId, { x: string; y: string }>> = {
  bookcase: { x: 'width', y: 'depth' },
  'wall-shelves': { x: 'length', y: 'depth' },
  'kitchen-bar': { x: 'width', y: 'depth' },
  'survey-object': { x: 'width', y: 'depth' },
};

/**
 * Fin d'un etirement aux poignees d'un meuble atelier : l'ecart de taille est reporte sur les parametres du gabarit
 * (arrondi au pas, borne), l'echelle revient a 1 et les cotes en cm suivent ; la synchro regenere le modele.
 * Un axe sans parametre (gabarit non etirable) revient simplement a sa taille. Null si rien a faire.
 */
export function atelierResize(item: Item): Partial<Item> | null {
  const template = item.atelier?.template;
  const keys = template && RESIZE_KEYS[template.id];
  const sx = Math.abs(item.scale?.x ?? 1), sy = Math.abs(item.scale?.y ?? 1);
  if (!template || (sx === 1 && sy === 1)) return null;
  const def = TEMPLATES[template.id];
  const params = { ...template.params };
  const out: Partial<Item> = { scale: { x: 1, y: 1, z: item.scale?.z ?? 1 } };
  const stretch = (axis: 'x' | 'y', base: number | undefined, factor: number) => {
    const key = keys?.[axis];
    const pd = key ? def.params.find(p => p.key === key) : undefined;
    if (!pd || base === undefined || factor === 1) return;
    const current = typeof params[pd.key] === 'number' ? (params[pd.key] as number) : (pd.default as number);
    const step = pd.step ?? 10;
    let next = current + Math.round(((base * factor - base) * 10) / step) * step;
    next = Math.min(pd.max ?? next, Math.max(pd.min ?? next, next));
    params[pd.key] = next;
    out[axis === 'x' ? 'width' : 'depth'] = base + (next - current) / 10;
  };
  stretch('x', item.width, sx);
  stretch('y', item.depth, sy);
  out.atelier = { ...item.atelier!, template: { ...template, params } };
  return out;
}

/**
 * Meuble tel qu'il serait pose en `position` (apercu qui suit la souris pendant qu'on le porte) : cotes en cm meme
 * pour un bloc atelier pas encore genere, couleur d'un objet releve, hauteur de la surface visee.
 */
export function previewItem(entry: LibraryEntry, position: Point, furniture: Item[]): Item {
  const item = libraryItem(entry, '__apercu__', position);
  if (item.atelier) {
    const size = entrySize(entry);
    Object.assign(item, { width: size.width, depth: size.depth, height: size.height ?? 30 });
    const color = item.atelier.template?.params.color;
    if (typeof color === 'string') item.color = color;
  }
  return { ...item, ...(settleOnSurface(item, furniture) ?? {}) };
}

/** Point de pose du bouton + : centre de l'orbite en 3D (s'il est connu), sinon centre de la vue du plan. */
export function placementPoint(mode: string, orbit: Point | null, planCenter: Point): Point {
  return mode === '3d' && orbit ? orbit : planCenter;
}

export { LIBRARY, getEntry };
