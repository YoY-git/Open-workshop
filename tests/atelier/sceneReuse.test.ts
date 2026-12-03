import { readFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { roomProject } from '../fixtures/project';
import { webToNative } from '$lib/utils/projectPackageBridge';
import { acquireCustomModel } from '$lib/services/customModelResources';
import { disposeModel, releaseWithModel } from '$lib/utils/furnitureModelResources';
import { furnitureReuseKey } from '$lib/utils/furnitureModelLoader';

/** Saccades de la 3D (2026-12-01) : modeles decodes partages entre objets projet, meubles inchanges reutilises. */
const bytes = readFileSync('tests/fixtures/local-model-textured-box.glb');
const sha256 = createHash('sha256').update(bytes).digest('hex');
function project() {
  const value = roomProject(), { plan, mapping } = webToNative(value, undefined);
  value.customModels = [{ id: 'box', name: 'Box', assetName: 'box.glb', sourceFilename: 'box.glb', sha256,
    byteLength: bytes.length, width: 100, depth: 75, height: 50 }];
  value.projectPackage = { version: 1, native: plan, mapping, assets: { 'assets/box.glb': bytes.toString('base64') } };
  return value;
}
const item = () => ({ id: 'placed', catalogId: 'custom-fallback', customModelId: 'box', width: 100, depth: 75, height: 50,
  position: { x: 250, y: 300 }, rotation: 90, scale: { x: 1, y: 1, z: 1 }, color: '#aa0000' });
let close: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto); close = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 32, height: 24, close }));
});
afterEach(() => vi.unstubAllGlobals());

describe('reutilisation des modeles 3D', () => {
  it('ne redecode pas un modele tenu quand le projet est remplace par une copie modifiee', async () => {
    const first = project();
    const lease = acquireCustomModel(first, 'box');
    const a = (await lease.model)!;
    const next = structuredClone(first);
    next.floors[0].furniture = [];
    const again = acquireCustomModel(next, 'box');
    const b = (await again.model)!;
    expect(createImageBitmap).toHaveBeenCalledTimes(1);
    releaseWithModel(a, lease.release); releaseWithModel(b, again.release);
    disposeModel(a); disposeModel(b);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('redecode quand la source du modele change sous le meme id de projet', async () => {
    const first = project();
    const lease = acquireCustomModel(first, 'box');
    const a = (await lease.model)!;
    const next = structuredClone(first);
    next.customModels![0].name = 'Box renommee';
    const again = acquireCustomModel(next, 'box');
    const b = (await again.model)!;
    expect(createImageBitmap).toHaveBeenCalledTimes(2);
    releaseWithModel(a, lease.release); releaseWithModel(b, again.release);
    disposeModel(a); disposeModel(b);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('garde la meme cle de reutilisation quand seule la pose du meuble change', () => {
    const value = project();
    const base = furnitureReuseKey(item(), value);
    const moved = furnitureReuseKey({ ...item(), position: { x: 10, y: 20 }, rotation: 180, scale: { x: 2, y: 1, z: 1 } }, value);
    expect(moved.key).toBe(base.key);
    expect(moved.source).toBe(base.source);
    expect(furnitureReuseKey({ ...item(), color: '#00aa00' }, value).key).not.toBe(base.key);
    expect(furnitureReuseKey(item(), value, { factor: -1, units: -1 } as never).key).not.toBe(base.key);
    const renamed = structuredClone(value); renamed.customModels![0].name = 'Autre';
    expect(furnitureReuseKey(item(), renamed).key).not.toBe(base.key);
  });
});
