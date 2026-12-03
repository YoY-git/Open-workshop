import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachCustomModel, attachCustomModelTo, prepareCustomModel } from '$lib/services/customModelImport';
import { removeCustomModelsFrom } from '$lib/services/customModels';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from '../fixtures/project';

/**
 * Lot de la synchro atelier (gel de l'onglet a l'ouverture d'un salon de 82 meubles, 2026-12-03) : une seule copie de
 * travail, un seul controle du stockage. Le lot doit donner le meme projet que les appels unitaires.
 */
const bytes = readFileSync('tests/fixtures/local-model-textured-box.glb');
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 32, height: 24, close: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

describe('ajout et retrait de modeles par lot', () => {
  it('attachCustomModelTo donne le meme projet que attachCustomModel, et reutilise un modele identique', async () => {
    const prepared = await prepareCustomModel(new File([bytes], 'Box.glb'));
    try {
      const project = roomProject();
      const single = attachCustomModel(project, prepared, { name: 'atelier:boite' }, []);
      const next = readProject(project);
      const first = attachCustomModelTo(next, prepared, { name: 'atelier:boite' });
      expect(first.reused).toBe(false);
      // Le paquet cree a la volee tire des identifiants aleatoires : comparer ce que l'ajout ecrit.
      for (const key of ['customModels', 'attachmentNames', 'floors'] as const) expect(next[key]).toEqual(single.project[key]);
      expect(next.projectPackage?.assets).toEqual(single.project.projectPackage?.assets);
      expect(attachCustomModelTo(next, prepared, { name: 'atelier:boite' }).reused).toBe(true);
      expect(next.customModels).toHaveLength(1);
    } finally { prepared.dispose(); }
  });

  it('removeCustomModelsFrom retire les definitions et leurs sources, refuse un modele place', async () => {
    const prepared = await prepareCustomModel(new File([bytes], 'Box.glb'));
    try {
      const next = readProject(roomProject());
      const { model } = attachCustomModelTo(next, prepared, { name: 'atelier:boite' });
      const asset = `assets/${model.assetName}`;
      expect(next.projectPackage?.assets[asset]).toBeDefined();
      const placed = structuredClone(next);
      placed.floors[0].furniture.push({ id: 'f', catalogId: 'custom-model', customModelId: model.id, position: { x: 100, y: 100 },
        rotation: 0, scale: 1, width: 10, height: 10, depth: 10 } as never);
      expect(() => removeCustomModelsFrom(placed, [model.id])).toThrow();
      removeCustomModelsFrom(next, [model.id]);
      expect(next.customModels).toBeUndefined();
      expect(next.projectPackage?.assets[asset]).toBeUndefined();
      expect(() => readProject(next)).not.toThrow();
    } finally { prepared.dispose(); }
  });
});
