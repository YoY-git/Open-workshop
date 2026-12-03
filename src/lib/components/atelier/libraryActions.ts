import { get } from 'svelte/store';
import type { FurnitureItem, Point } from '$lib/models/types';
import { atelierResize, getEntry, libraryItem, previewItem, settleOnSurface, type LibraryFields } from '$lib/atelier/library';
import { activeFloor, commitItemDetails, currentProject, duplicateFurniture, removeElement, rotateFurniture,
  selectedElementId, selectedElementIds, selectedTool, updateFurniture } from '$lib/stores/project';

/** Actions de l'onglet "Mes meubles" et des gestes du plan sur les meubles de la bibliotheque (stores de l'editeur). */

/**
 * Entree portee a la souris depuis "Mes meubles" (pendant un glisser, le navigateur cache les donnees du transfert :
 * le plan et la 3D lisent celle-ci pour dessiner l'apercu).
 */
let carried: string | null = null;
export const startCarry = (entryId: string) => { carried = entryId; };
export const endCarry = () => { carried = null; };
export const carriedEntry = () => getEntry(carried ?? undefined);

/** Apercu du meuble porte, pose en `position` du plan (cm) sur l'etage actif ; null si rien n'est porte. */
export function carriedPreview(position: Point): (FurnitureItem & LibraryFields) | null {
  const entry = carriedEntry();
  return entry ? previewItem(entry, position, get(activeFloor)?.furniture ?? []) : null;
}

/** Centre de l'orbite de la vue 3D (cm du plan), tenu par la vue 3D ; null hors 3D. */
let orbit: Point | null = null;
export const setOrbitCenter = (p: Point | null) => { orbit = p; };
export const orbitCenter = () => orbit;

const findItem = (id: string) => get(activeFloor)?.furniture.find(f => f.id === id) as (FurnitureItem & LibraryFields) | undefined;

function select(id: string) {
  selectedTool.set('select');
  selectedElementIds.set(new Set());
  selectedElementId.set(id);
}

/** Pose un exemplaire de l'entree (en une etape d'annulation), deja pose sur la surface sous lui ; renvoie son id. */
export function placeLibraryEntry(entryId: string, position: Point): string | null {
  const entry = getEntry(entryId), project = get(currentProject);
  if (!entry || !project) return null;
  const next = structuredClone(project);
  const floor = next.floors.find(f => f.id === next.activeFloorId);
  if (!floor) return null;
  const id = `lib-${entry.id}-${crypto.randomUUID().slice(0, 6)}`;
  const item = libraryItem(entry, id, { x: Math.round(position.x), y: Math.round(position.y) });
  Object.assign(item, settleOnSurface(item, floor.furniture) ?? {});
  floor.furniture.push(item as FurnitureItem);
  commitItemDetails(project, next, `Mes meubles : ${entry.name} pose`);
  select(id);
  return id;
}

export function setHidden(id: string, hidden: boolean) {
  updateFurniture(id, { atelierHidden: hidden ? true : undefined } as Partial<FurnitureItem>);
}

export function showAll(ids: string[]) {
  for (const id of ids) setHidden(id, false);
}

export const rotateQuarter = (id: string) => rotateFurniture(id, 90);

export function duplicate(id: string) {
  const copy = duplicateFurniture(id);
  if (copy) { settle(copy); select(copy); }
}

/** "Ranger" : retire l'exemplaire du plan ; son entree reste dans la bibliotheque (en reserve). */
export const putAway = (id: string) => removeElement(id);

export { select as selectFurniture };

/** Petit objet : prend la hauteur de la surface sous lui (ou redescend au sol). */
export function settle(id: string) {
  const item = findItem(id), floor = get(activeFloor);
  if (!item || !floor) return;
  const updates = settleOnSurface(item, floor.furniture);
  if (updates) updateFurniture(id, updates as Partial<FurnitureItem>);
}

/**
 * Fin d'un geste du plan sur un meuble (appelee avant la fermeture de son etape d'annulation) : un deplacement pose
 * l'objet sur la surface sous lui ; un etirement aux poignees d'un meuble atelier devient un changement de parametres.
 */
export function finishFurnitureGesture(id: string, handle: string | null) {
  if (!handle) { settle(id); return; }
  if (!handle.startsWith('resize')) return;
  const item = findItem(id);
  const updates = item && atelierResize(item);
  if (updates) updateFurniture(id, updates as Partial<FurnitureItem>);
}
