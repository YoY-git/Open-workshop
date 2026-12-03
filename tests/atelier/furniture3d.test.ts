import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { furnitureKeyAction, historyKeyAction, pickedFurnitureId } from '$lib/atelier/viewer/furniture3d';

const meshIn = (id?: string) => {
  const group = new THREE.Group();
  if (id) group.userData.furnitureId = id;
  const inner = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  inner.add(mesh); group.add(inner);
  return mesh;
};
const hits = (...objects: THREE.Object3D[]) => objects.map(object => ({ object }));

describe('meuble vise en 3D', () => {
  it('remonte jusqu\'au groupe du meuble', () => {
    expect(pickedFurnitureId(hits(meshIn('canape')))).toBe('canape');
  });

  it('un mur devant le meuble arrete la visee', () => {
    expect(pickedFurnitureId(hits(meshIn(), meshIn('canape')))).toBeNull();
  });

  it('ignore ce que la vue saute (mur estompe, etiquette)', () => {
    const wall = meshIn();
    expect(pickedFurnitureId(hits(wall, meshIn('canape')), o => o === wall)).toBe('canape');
  });

  it('rien sous la souris : null', () => {
    expect(pickedFurnitureId([])).toBeNull();
  });
});

describe('raccourcis clavier du meuble selectionne en 3D', () => {
  const key = (k: string, mods: Partial<KeyboardEvent> = {}) => furnitureKeyAction({ key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });

  it('R et Maj+R tournent d\'un quart de tour, Q et E de 15 degres', () => {
    expect(key('r')).toEqual({ rotate: 90 });
    expect(key('R', { shiftKey: true })).toEqual({ rotate: -90 });
    expect(key('e')).toEqual({ rotate: 15 });
    expect(key('q')).toEqual({ rotate: -15 });
  });

  it('H masque, Suppr retire, Ctrl+D duplique', () => {
    expect(key('h')).toEqual({ hide: true });
    expect(key('Delete')).toEqual({ remove: true });
    expect(key('Backspace')).toEqual({ remove: true });
    expect(key('d', { ctrlKey: true })).toEqual({ duplicate: true });
    expect(key('d', { metaKey: true })).toEqual({ duplicate: true });
  });

  it('les autres touches ne font rien (la camera garde ses touches)', () => {
    expect(key('w')).toBeNull();
    expect(key('d')).toBeNull();
    expect(key('r', { ctrlKey: true })).toBeNull();
  });
});

describe('annuler et retablir depuis la 3D', () => {
  const key = (k: string, mods: Partial<KeyboardEvent> = {}) => historyKeyAction({ key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });

  it('Ctrl+Z annule, Ctrl+Y et Ctrl+Maj+Z retablissent', () => {
    expect(key('z', { ctrlKey: true })).toBe('undo');
    expect(key('z', { metaKey: true })).toBe('undo');
    expect(key('y', { ctrlKey: true })).toBe('redo');
    expect(key('Z', { ctrlKey: true, shiftKey: true })).toBe('redo');
  });

  it('Z seul ou Alt ne font rien', () => {
    expect(key('z')).toBeNull();
    expect(key('z', { ctrlKey: true, altKey: true })).toBeNull();
  });
});
