import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts } from '$lib/atelier/cutting';
import { shoppingList } from '$lib/atelier/shopping';
import { DEFAULT_PROFILE, type AtelierBlock, type AtelierProfile, type ParamValue } from '$lib/atelier/types';

const block = (params: Record<string, ParamValue> = {}): AtelierBlock => ({ version: 1, template: { id: 'pallet-daybed', params } });
const all = (params: Record<string, ParamValue> = {}, profile: AtelierProfile = DEFAULT_PROFILE) => {
  const build = buildFurniture(block(params), profile);
  const plan = planCuts(cutList(build), profile);
  return { build, plan, list: shoppingList(build, plan, profile) };
};

describe('lit-abri sur palette', () => {
  it('default daybed: pallet top at 450, tarp around, rolled curtain in front', () => {
    const { build } = all();
    expect(build.size).toEqual({ width: 1204, height: 452, depth: 862 });
    const top = build.pieces.find(p => p.id === 'pallet:top-1')!;
    expect(top.box.y + top.box.dy).toBe(450);
    expect(build.pieces.find(p => p.id === 'frame:post-back-left')!.box).toMatchObject({ x: 2, z: 2 });
  });

  it('cuts the battens on 4 bars and buys one lot of 6', () => {
    const { plan, list } = all();
    expect(plan.linear).toHaveLength(4);
    expect(plan.linear.every(b => b.stock.id === 'stock-batten-treated-c3-36x36-2000-9154355')).toBe(true);
    expect(plan.oversize).toEqual([]);
    expect(list.find(l => l.kind === 'stock')).toMatchObject({ qty: 1, units: 4, unitPrice: 22.15 });
  });

  it('costs about 89 EUR at Weldom, without finish, nothing reclaimed or bought in the cut list', () => {
    const { build, list } = all();
    const total = list.reduce((s, l) => s + l.qty * (l.unitPrice ?? 0), 0);
    expect(total).toBeCloseTo(86.34, 2);
    expect(list.some(l => l.ref === 'screw-a2-4x40-pz-15-91182223')).toBe(false);
    expect(total).toBeLessThan(100);
    expect(build.hardware.some(h => h.ref.startsWith('finish-'))).toBe(false);
    const ids = cutList(build).flatMap(l => l.pieceIds);
    expect(ids.every(id => id.startsWith('frame:post-') || id.startsWith('frame:rail-'))).toBe(true);
    expect(list.find(l => l.ref === 'tarp-pe-140-3x2-brown-84584097')?.qty).toBe(1);
  });

  it('refuses a height too low for a tall pallet and two rows of rails', () => {
    expect(() => all({ palletHeight: 170, height: 320 })).toThrow(/template\.params\.height/);
    expect(() => all({ palletHeight: 144, height: 310 })).not.toThrow();
    expect(() => all({ height: 300 })).toThrow(/template\.params\.height/);
  });

  it('a large high daybed gets a 5 x 4 tarp and posts that still fit a bar', () => {
    const { build, plan } = all({ palletLength: 1300, palletWidth: 1000, height: 900 });
    expect(build.pieces.find(p => p.id === 'tarp:top')?.ref).toBe('tarp-pe-160-5x4-82747006');
    expect(plan.oversize).toEqual([]);
  });

  it('the frame is bracketed whatever the joinery of the profile', () => {
    expect(all({}, { ...DEFAULT_PROFILE, joinery: 'dowels' }).build.hardware).toEqual(all().build.hardware);
  });
});
