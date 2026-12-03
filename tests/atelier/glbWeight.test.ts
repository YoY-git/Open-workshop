import './filereader';
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { exportGlb } from '$lib/atelier/glb';
import { projectProfile } from '$lib/atelier/sync';
import type { AtelierBlock } from '$lib/atelier/types';
import type { Project } from '$lib/models/types';

/**
 * Poids des modeles d'un plan (outil, pas un test) : ne tourne que si ATELIER_PLAN est defini.
 *   ATELIER_PLAN=plans/<id>.json npx vitest run tests/atelier/glbWeight.test.ts
 * Pour chaque meuble atelier : taille du GLB embarque dans le plan et taille d'un export avec le code actuel.
 * ATELIER_PLAN_OUT=<fichier.json> ecrit le detail.
 */
const planPath = process.env.ATELIER_PLAN;

describe.skipIf(!planPath)('poids des modeles d un plan', () => {
  it('compare les GLB embarques a un export avec le code actuel', async () => {
    const project = JSON.parse(readFileSync(planPath!, 'utf8')) as Project;
    const models = new Map((project.customModels ?? []).map(m => [m.id, m]));
    const profile = projectProfile(project);
    const rows: { item: string; shape: string; embedded: number; exported: number; ms: number }[] = [];
    for (const floor of project.floors) {
      for (const item of floor.furniture as (typeof floor.furniture[number] & { atelier?: AtelierBlock; customModelId?: string })[]) {
        if (!item.atelier) continue;
        const model = item.customModelId ? models.get(item.customModelId) : undefined;
        const embedded = model?.byteLength ?? 0;
        const t0 = performance.now();
        const bytes = await exportGlb(buildFurnitureGroup(buildFurniture(item.atelier, profile)));
        rows.push({ item: item.id, shape: String(item.atelier.template?.params?.shape ?? item.atelier.template?.id ?? '?'),
          embedded, exported: bytes.length, ms: Math.round(performance.now() - t0) });
      }
    }
    rows.sort((a, b) => b.exported - a.exported);
    const total = (k: 'embedded' | 'exported') => rows.reduce((s, r) => s + r[k], 0);
    console.log(rows.slice(0, 20).map(r => `${r.item.padEnd(34)} ${r.shape.padEnd(18)} ${String(r.embedded).padStart(9)} ${String(r.exported).padStart(9)} ${r.ms} ms`).join('\n'));
    console.log(`meubles ${rows.length} | embarques ${total('embedded')} o | export actuel ${total('exported')} o | base64 ~${Math.round(total('exported') * 4 / 3)} o`);
    if (process.env.ATELIER_PLAN_OUT) writeFileSync(process.env.ATELIER_PLAN_OUT, JSON.stringify(rows, null, 1));
    expect(rows.length).toBeGreaterThan(0);
  }, 120_000);
});
