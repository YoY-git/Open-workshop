import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyDerivedProject, beginUndoGroup, currentProject, endUndoGroup, loadProject, moveFurniture, redo, undo, undoHistoryStore, updateFurniture,
} from '$lib/stores/project';
import { roomProject } from '../fixtures/project';
import { webToNative } from '$lib/utils/projectPackageBridge';

vi.mock('$app/environment', () => ({ dev: true, browser: false, building: false, version: 'test' }));
vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

/** Historique d'annulation leger (2026-12-01) : les modeles embarques `assets/model-<sha256>.glb` n'y sont pas recopies. */
const open = () => get(currentProject)!;
const KEY_A = `assets/model-${'a'.repeat(64)}.glb`;
const KEY_B = `assets/model-${'b'.repeat(64)}.glb`;
const bigA = 'QUJD'.repeat(50_000);
const bigB = 'WFla'.repeat(60_000);

function projectWithModel() {
  const p = roomProject();
  p.floors[0].furniture.push({ id: 'meuble', catalogId: 'chair', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } } as never);
  const { plan, mapping } = webToNative(p, undefined);
  p.projectPackage = { version: 1, native: plan, mapping, assets: { [KEY_A]: bigA, 'assets/petit.txt': 'YWJj' } };
  return p;
}

beforeEach(() => { loadProject(projectWithModel()); });

describe('historique sans copie des modeles embarques', () => {
  it('annuler puis refaire un deplacement garde les modeles embarques intacts', () => {
    updateFurniture('meuble', { position: { x: 150, y: 120 } });
    expect(get(undoHistoryStore).entries).toHaveLength(1);
    undo();
    expect(open().floors[0].furniture.find(f => f.id === 'meuble')!.position).toEqual({ x: 100, y: 100 });
    expect(open().projectPackage!.assets[KEY_A]).toBe(bigA);
    expect(open().projectPackage!.assets['assets/petit.txt']).toBe('YWJj');
    redo();
    expect(open().floors[0].furniture.find(f => f.id === 'meuble')!.position).toEqual({ x: 150, y: 120 });
    expect(open().projectPackage!.assets[KEY_A]).toBe(bigA);
  });

  it('un modele ajoute ensuite (etat derive) disparait a l annulation et revient au retablissement', () => {
    beginUndoGroup();
    moveFurniture('meuble', { x: 120, y: 100 });
    moveFurniture('meuble', { x: 140, y: 100 });
    endUndoGroup('Glisser');
    const next = structuredClone(open());
    next.projectPackage!.assets[KEY_B] = bigB;
    expect(applyDerivedProject(open(), next)).toBe(true);
    undo();
    expect(open().projectPackage!.assets[KEY_B]).toBeUndefined();
    expect(open().projectPackage!.assets[KEY_A]).toBe(bigA);
    redo();
    expect(open().projectPackage!.assets[KEY_B]).toBe(bigB);
  });

  it('un geste sans changement reel ne cree pas d etape', () => {
    beginUndoGroup();
    moveFurniture('meuble', { x: 130, y: 100 });
    moveFurniture('meuble', { x: 100, y: 100 });
    endUndoGroup('Glisser');
    expect(get(undoHistoryStore).entries).toHaveLength(0);
  });
});
