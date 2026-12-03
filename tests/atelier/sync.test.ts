import { describe, expect, it } from 'vitest';
import { atelierHash } from '$lib/atelier/hash';
import { planAtelierSync, projectProfile } from '$lib/atelier/sync';
import { DEFAULT_PROFILE, type AtelierBlock } from '$lib/atelier/types';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from '../fixtures/project';

const block = (params: Record<string, number | string | boolean> = {}): AtelierBlock => ({ version: 1, template: { id: 'bookcase', params } });
const model = (id: string, name: string) => ({ id, name, assetName: `${id}.glb`, sourceFilename: `${id}.glb`, sha256: id, byteLength: 1, width: 80, depth: 30, height: 200 });

function project(items: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  const p: any = roomProject();
  p.floors[0].furniture = items.map((it, i) => ({ id: `f-${i}`, catalogId: 'atelier', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...it }));
  return Object.assign(p, extra);
}

describe('hachage atelier', () => {
  it('is stable across key order and ignores modelHash and name', () => {
    const a = atelierHash({ version: 1, template: { id: 'bookcase', params: { width: 900, depth: 300 } } });
    const b = atelierHash({ version: 1, name: 'Biblio', modelHash: 'x', template: { params: { depth: 300, width: 900 }, id: 'bookcase' } });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{14}$/);
    expect(atelierHash(block({ width: 901 }))).not.toBe(atelierHash(block({ width: 900 })));
  });
});

describe('planification de la synchronisation', () => {
  it('new atelier item without model needs regeneration', () => {
    const p = project([{ atelier: block() }]);
    expect(planAtelierSync(p)).toEqual({ regenerate: [{ floorId: p.floors[0].id, itemId: 'f-0', hash: atelierHash(block()) }], orphanModelIds: [], errors: [] });
  });

  it('idempotent', () => {
    const hash = atelierHash(block());
    const p = project([{ catalogId: 'custom-model', customModelId: 'model-a', atelier: { ...block(), modelHash: hash } }], { customModels: [model('model-a', 'atelier:bookcase')] });
    expect(planAtelierSync(p)).toEqual({ regenerate: [], orphanModelIds: [], errors: [] });
  });

  it('missing model definition triggers regeneration', () => {
    const hash = atelierHash(block());
    const p = project([{ catalogId: 'custom-model', customModelId: 'model-gone', atelier: { ...block(), modelHash: hash } }]);
    expect(planAtelierSync(p).regenerate).toHaveLength(1);
  });

  it('param change triggers regeneration', () => {
    const hash = atelierHash(block({ width: 800 }));
    const p = project([{ customModelId: 'model-a', atelier: { ...block({ width: 900 }), modelHash: hash } }], { customModels: [model('model-a', 'atelier:bookcase')] });
    expect(planAtelierSync(p).regenerate.map(r => r.hash)).toEqual([atelierHash(block({ width: 900 }))]);
  });

  it('profile change does not trigger regeneration', () => {
    const hash = atelierHash(block());
    const p = project([{ customModelId: 'model-a', atelier: { ...block(), modelHash: hash } }],
      { customModels: [model('model-a', 'atelier:bookcase')], atelierProfile: { ...DEFAULT_PROFILE, joinery: 'confirmat', store: 'castorama' } });
    expect(planAtelierSync(p).regenerate).toHaveLength(0);
  });

  it('profile change does not change the hash, template change does', () => {
    expect((atelierHash as (b: AtelierBlock, p?: unknown) => string)(block(), { ...DEFAULT_PROFILE, kerf: 3 })).toBe(atelierHash(block()));
    expect(atelierHash(block({ depth: 310 }))).not.toBe(atelierHash(block()));
  });

  it('invalid block reported, others still planned', () => {
    const p = project([{ atelier: { version: 1, template: { id: 'nope', params: {} } } }, { atelier: block() }]);
    const plan = planAtelierSync(p);
    expect(plan.errors).toEqual([{ itemId: 'f-0', message: expect.stringMatching(/template/) }]);
    expect(plan.regenerate.map(r => r.itemId)).toEqual(['f-1']);
  });

  it('extreme params are an error, not a crash', () => {
    const plan = planAtelierSync(project([{ atelier: block({ columns: 6, width: 300 }) }]));
    expect(plan.errors).toHaveLength(1);
    expect(plan.regenerate).toEqual([]);
  });

  it('unused atelier model is orphan, user model is not', () => {
    const p = project([], { customModels: [model('model-a', 'atelier:bookcase'), model('model-b', 'Ma lampe')] });
    expect(planAtelierSync(p).orphanModelIds).toEqual(['model-a']);
  });
});

describe("profil d'atelier du projet", () => {
  it('defaults, merges known keys and survives readProject', () => {
    expect(projectProfile(roomProject())).toEqual(DEFAULT_PROFILE);
    const p = project([], { atelierProfile: { joinery: 'dowels', kerf: 'large', tools: ['drill', 'dowel-jig'] } });
    expect(projectProfile(p)).toEqual({ ...DEFAULT_PROFILE, joinery: 'dowels', tools: ['drill', 'dowel-jig'] });
    expect(projectProfile(readProject(p))).toEqual(projectProfile(p));
  });
});

describe('affectation du modele regenere', () => {
  it('points the item at the model, sets its size in cm and its hash, without touching the input', async () => {
    const { assignAtelierModel } = await import('$lib/atelier/sync');
    const p = project([{ atelier: block() }]);
    const hash = atelierHash(block());
    const next = assignAtelierModel(p, { floorId: p.floors[0].id, itemId: 'f-0', hash }, 'model-z', { width: 800, height: 2000, depth: 303 });
    expect(next.floors[0].furniture[0]).toMatchObject({ catalogId: 'custom-model', customModelId: 'model-z', width: 80, height: 200, depth: 30.3, atelier: { modelHash: hash } });
    expect((p.floors[0].furniture[0] as any).customModelId).toBeUndefined();
    expect(planAtelierSync({ ...next, customModels: [model('model-z', 'atelier:bookcase')] } as any).regenerate).toEqual([]);
  });
});

describe('profondeur qui change : le dos reste contre le mur', () => {
  const grow = async (rotation: number) => {
    const { assignAtelierModel } = await import('$lib/atelier/sync');
    const p = project([{ atelier: block(), rotation, width: 80, height: 200, depth: 30 }]);
    return assignAtelierModel(p, { floorId: p.floors[0].id, itemId: 'f-0', hash: 'h' }, 'model-z', { width: 800, height: 2000, depth: 400 }).floors[0].furniture[0];
  };
  it('depth growth keeps the back in place (rotation 0)', async () => {
    expect((await grow(0)).position).toEqual({ x: 100, y: 105 });
  });
  it('depth growth keeps the back in place (rotation 90)', async () => {
    const pos = (await grow(90)).position;
    expect(pos.x).toBeCloseTo(95, 9); expect(pos.y).toBeCloseTo(100, 9);
  });
  it('first assignment (no previous depth) does not move the item', async () => {
    const { assignAtelierModel } = await import('$lib/atelier/sync');
    const p = project([{ atelier: block() }]);
    const next = assignAtelierModel(p, { floorId: p.floors[0].id, itemId: 'f-0', hash: 'h' }, 'm', { width: 800, height: 2000, depth: 400 });
    expect(next.floors[0].furniture[0].position).toEqual(p.floors[0].furniture[0].position);
  });
});

describe('profil : nouveaux outils', () => {
  it('projectProfile keeps hinge-bit and hammer-drill', () => {
    const p = project([], { atelierProfile: { ...DEFAULT_PROFILE, tools: ['drill', 'hinge-bit', 'hammer-drill'] } });
    expect(projectProfile(p).tools).toEqual(['drill', 'hinge-bit', 'hammer-drill']);
  });
});

describe('hauteur de pose des meubles muraux', () => {
  it('assignAtelierModel writes elevation in cm for a mounted build, and leaves it alone otherwise', async () => {
    const { assignAtelierModel } = await import('$lib/atelier/sync');
    const p = project([{ atelier: block(), elevation: 12 }]);
    const ref = { floorId: p.floors[0].id, itemId: 'f-0', hash: 'h' };
    expect((assignAtelierModel(p, ref, 'm', { width: 800, height: 1000, depth: 200 }, { elevation: 832 }).floors[0].furniture[0] as any).elevation).toBe(83.2);
    expect((assignAtelierModel(p, ref, 'm', { width: 800, height: 1000, depth: 200 }).floors[0].furniture[0] as any).elevation).toBe(12);
  });
});
