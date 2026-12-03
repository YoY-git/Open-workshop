import { mockStorage } from '../fixtures/indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { savedMessage } from '$lib/services/agentBridge';
import { localStore } from '$lib/services/datastore';
import { createDefaultProject } from '$lib/stores/project';

vi.mock('$app/environment', () => ({ dev: true, browser: false, building: false, version: 'test' }));
vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

beforeEach(() => { mockStorage(); });

describe('miroir de la sauvegarde', () => {
  it('reprend le JSON que la sauvegarde vient d ecrire, au meme contenu qu une serialisation', async () => {
    const project = createDefaultProject('Salon');
    expect(localStore.savedJson(project)).toBeUndefined();
    expect(savedMessage('tab1', project)).toEqual({ tab: 'tab1', project });
    await localStore.save(project);
    expect(localStore.savedJson(project)).toBe(JSON.stringify(project));
    const message = savedMessage('tab1', project);
    expect(typeof message).toBe('string');
    expect(message).toBe(JSON.stringify({ tab: 'tab1', project }));
  });

  it('ne sert pas le JSON d un autre objet projet', async () => {
    const project = createDefaultProject('Salon');
    await localStore.save(project);
    const next = { ...project, name: 'Salon modifie' };
    expect(localStore.savedJson(next)).toBeUndefined();
    expect(savedMessage('tab1', next)).toEqual({ tab: 'tab1', project: next });
  });
});
