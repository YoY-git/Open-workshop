import type * as THREE from 'three';

/**
 * Manipulation des meubles dans la vue 3D (Atelier Appart) : quel meuble est vise, et que font les touches sur le
 * meuble selectionne. Les modeles de meubles portent `userData.furnitureId` (pose par la vue 3D).
 */

/**
 * Id du meuble sous la souris : la premiere intersection retenue doit appartenir a un meuble (un mur devant arrete
 * la visee). `skip` ecarte ce que la vue ne montre pas comme obstacle (mur estompe, etiquette, objet cache).
 */
export function pickedFurnitureId(intersections: { object: THREE.Object3D }[], skip: (o: THREE.Object3D) => boolean = () => false): string | null {
  for (const { object } of intersections) {
    if (skip(object)) continue;
    for (let o: THREE.Object3D | null = object; o; o = o.parent) {
      if (typeof o.userData.furnitureId === 'string') return o.userData.furnitureId;
    }
    return null;
  }
  return null;
}

export type FurnitureKeyAction = { rotate: number } | { hide: true } | { remove: true } | { duplicate: true };

/** Touche sur le meuble selectionne en 3D : R / Maj+R quart de tour, E / Q 15 degres, H masquer, Suppr, Ctrl+D. */
export function furnitureKeyAction(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>): FurnitureKeyAction | null {
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && !e.altKey) return k === 'd' ? { duplicate: true } : null;
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (k === 'r') return { rotate: e.shiftKey ? -90 : 90 };
  if (k === 'e') return { rotate: 15 };
  if (k === 'q') return { rotate: -15 };
  if (k === 'h') return { hide: true };
  if (e.key === 'Delete' || e.key === 'Backspace') return { remove: true };
  return null;
}

/** Ctrl+Z annule, Ctrl+Y ou Ctrl+Maj+Z retablit (le plan 2D a ses propres raccourcis, absents de la 3D). */
export function historyKeyAction(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  return k === 'y' ? 'redo' : null;
}
