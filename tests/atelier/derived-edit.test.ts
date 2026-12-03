import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyDerivedProject, beginUndoGroup, currentProject, endUndoGroup, loadProject, redo, undo, undoHistoryStore, updateProjectName,
} from '$lib/stores/project';
import { roomProject } from '../fixtures/project';

vi.mock('$app/environment', () => ({ dev: true, browser: false, building: false, version: 'test' }));
vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

const open = () => get(currentProject)!;
const history = () => get(undoHistoryStore).entries.map(e => e.description);
const derive = (label: string) => {
  const next = structuredClone(open());
  (next as any).derivedLabel = label;
  return next;
};

beforeEach(() => { loadProject(roomProject()); });

describe('modification derivee (modele atelier regenere)', () => {
  it('updates the project without adding an undo step', () => {
    updateProjectName('Edit by user');
    const steps = history();
    expect(applyDerivedProject(open(), derive('model-1'))).toBe(true);
    expect((open() as any).derivedLabel).toBe('model-1');
    expect(history()).toEqual(steps);
  });

  it('one undo reverts the user edit and its derived model together; redo brings both back', () => {
    const before = open().name;
    updateProjectName('Edit by user');
    applyDerivedProject(open(), derive('model-1'));
    undo();
    expect(open().name).toBe(before);
    expect((open() as any).derivedLabel).toBeUndefined();
    redo();
    expect(open().name).toBe('Edit by user');
    expect((open() as any).derivedLabel).toBe('model-1');
  });

  it('does nothing when the project changed since it was read', () => {
    const read = open();
    updateProjectName('Changed meanwhile');
    expect(applyDerivedProject(read, derive('stale'))).toBe(false);
    expect((open() as any).derivedLabel).toBeUndefined();
  });

  it('refuses to land inside an undo group', () => {
    const next = derive('in-drag');
    beginUndoGroup();
    expect(() => applyDerivedProject(open(), next)).toThrow('undo group');
    endUndoGroup();
  });
});
