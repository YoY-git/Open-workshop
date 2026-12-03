import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList } from '$lib/atelier/cutting';
import { DOOR_EDGE_GAP, DOOR_GAP } from '$lib/atelier/modules/door';
import { DEFAULT_PROFILE, type AtelierBlock, type ParamValue } from '$lib/atelier/types';

const block = (params: Record<string, ParamValue> = {}): AtelierBlock => ({ version: 1, template: { id: 'balcony-cabinet', params } });
const build = (params: Record<string, ParamValue> = {}, profile = DEFAULT_PROFILE) => buildFurniture(block(params), profile);

describe('meuble de balcon sur palette', () => {
  it('default balcony cabinet: footprint = pallet, height = 900', () => {
    const b = build();
    expect(b.size).toEqual({ width: 1200, depth: 800, height: 900 });
    const left = b.pieces.find(p => p.id === 'carcass:side-left')!;
    expect(left.box.x).toBe(20);
    const right = b.pieces.find(p => p.id === 'carcass:side-right')!;
    expect(right.box.x + right.box.dx).toBe(1180);
    const back = b.pieces.find(p => p.id === 'back:back')!;
    expect(back.box.z).toBe(0);
    expect(left.box.z + left.box.dz).toBe(762);
    for (const d of b.pieces.filter(p => p.id.endsWith(':door'))) expect(d.box.z + d.box.dz).toBe(780);
  });

  it('pallet pieces are reclaimed, doors and carcass are cut; cut list has no pallet board', () => {
    const b = build();
    expect(b.pieces.filter(p => p.moduleId === 'pallet').every(p => p.supply === 'reclaimed')).toBe(true);
    expect(b.pieces.filter(p => p.id.endsWith(':door')).every(p => (p.supply ?? 'cut') === 'cut')).toBe(true);
    const ids = cutList(b).flatMap(l => l.pieceIds);
    expect(ids.some(id => id.startsWith('pallet:'))).toBe(false);
    expect(ids.some(id => id.startsWith('foot'))).toBe(false);
  });

  it('outdoor cabinet uses stainless screws and adds a finish step and its purchase', () => {
    const b = build();
    expect(b.hardware.some(h => h.ref === 'screw-chipboard-4x40')).toBe(false);
    expect(b.hardware.some(h => h.ref === 'screw-a2-4x40-pz-15-91182223')).toBe(true);
    expect(b.steps.some(s => /Appliquer .*toutes les faces/.test(s.text))).toBe(true);
    const finish = b.hardware.find(h => h.ref === 'finish-syntilor-thp-lasure-1l-9162693');
    expect(finish?.qty).toBeGreaterThanOrEqual(1);
  });

  it('indoor plywood in an outdoor cabinet warns', () => {
    expect(build({ material: 'plywood-18' }).warnings.join(' ')).toMatch(/interieur/);
    expect(build().warnings.join(' ')).not.toMatch(/Materiau interieur/);
  });

  it('two doors of equal width cover the carcass front', () => {
    const doors = build().pieces.filter(p => p.id.endsWith(':door')).sort((a, b) => a.box.x - b.box.x);
    expect(doors).toHaveLength(2);
    const total = doors.reduce((s, d) => s + d.box.dx, 0) + 2 * DOOR_EDGE_GAP + DOOR_GAP;
    expect(1160 - total).toBeGreaterThanOrEqual(0);
    expect(1160 - total).toBeLessThan(doors.length);
    expect(doors[0].box.dx).toBe(doors[1].box.dx);
    expect(doors[0].box.x).toBe(20 + DOOR_EDGE_GAP);
  });

  it('feet are bought and sit under the carcass; no feet option removes them', () => {
    expect(build().pieces.filter(p => p.supply === 'bought')).toHaveLength(4);
    const noFeet = build({ feet: 'none' });
    expect(noFeet.pieces.filter(p => p.supply === 'bought')).toHaveLength(0);
    expect(noFeet.size.height).toBe(900);
  });

  it('height too small for pallet + feet + inner height -> error on template.params.height', () => {
    expect(() => build({ height: 450 })).toThrow(/template\.params\.height/);
  });
});

describe('revue finale : meuble de balcon', () => {
  it('at most 2 doors: a middle door would have nothing to hinge on', () => {
    expect(() => build({ doors: 3 })).toThrow(/template\.params\.doors/);
  });

  it('outdoor furniture is screwed in A2 whatever the profile joinery (no confirmat, dowels or glue bought)', () => {
    for (const joinery of ['confirmat', 'dowels', 'pocket'] as const) {
      const b = build({}, { ...DEFAULT_PROFILE, joinery, tools: ['drill', 'dowel-jig', 'pocket-jig'] });
      const refs = b.hardware.map(h => h.ref);
      expect(refs, joinery).not.toContain('confirmat-7x50');
      expect(refs, joinery).not.toContain('dowel-8x40');
      expect(refs, joinery).not.toContain('wood-glue');
      expect(refs, joinery).not.toContain('pocket-screw-32');
      expect(refs, joinery).toContain('screw-a2-4x40-pz-15-91182223');
    }
  });

  it('the 15 mm outdoor back is screwed with A2 4 x 40, not 3.5 x 16', () => {
    const back = build().hardware.filter(h => h.purpose === 'fixation du dos');
    expect(back.map(h => h.ref)).toEqual(['screw-a2-4x40-pz-15-91182223']);
  });
});

describe('cout du meuble de balcon', () => {
  it('both doors have the same width, so they share one store strip', () => {
    const doors = build().pieces.filter(p => p.id.endsWith(':door'));
    expect(doors).toHaveLength(2);
    expect(new Set(doors.map(d => d.box.dx)).size).toBe(1);
  });

  it('default cabinet: 2 sheets of 18 mm outdoor plywood, and the 15 mm back on a store cutout, not a full sheet', async () => {
    const { cutList, planCuts } = await import('$lib/atelier/cutting');
    const plan = planCuts(cutList(build()), DEFAULT_PROFILE);
    expect(plan.sheets.filter(s => s.stock.materialId === 'plywood-ext-18')).toHaveLength(2);
    const back = plan.sheets.filter(s => s.stock.materialId === 'plywood-ext-15');
    expect(back).toHaveLength(1);
    expect(back[0].stock.length * back[0].stock.width).toBeLessThan(2500 * 1220);
  });
});

describe('lasure des pieces d exterieur', async () => {
  const { outdoorFinish } = await import('$lib/atelier/build');
  const piece = (material: string) => ({ id: `p-${material}`, name: 'p', moduleId: 'm', material, grain: 'length' as const, thicknessAxis: 'x' as const,
    box: { x: 0, y: 0, z: 0, dx: 36, dy: 500, dz: 36 } });
  it('treated battens alone need no finish', () => {
    expect(outdoorFinish([piece('batten-treated-c3-36x36')])).toBeNull();
  });
  it('untreated exterior plywood still gets the finish', () => {
    expect(outdoorFinish([piece('plywood-ext-18')])?.line.ref).toBe('finish-syntilor-thp-lasure-1l-9162693');
  });
});
