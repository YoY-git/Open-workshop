import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts } from '$lib/atelier/cutting';
import { MODULES } from '$lib/atelier/modules';
import { shoppingList } from '$lib/atelier/shopping';
import { DEFAULT_PROFILE, type AtelierBlock, type ModuleSpec } from '$lib/atelier/types';

const ctx = { profile: DEFAULT_PROFILE };
const bbox = (pieces: { box: { x: number; y: number; z: number; dx: number; dy: number; dz: number } }[]) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const { box: b } of pieces) {
    [b.x, b.y, b.z].forEach((v, i) => { min[i] = Math.min(min[i], v); });
    [b.x + b.dx, b.y + b.dy, b.z + b.dz].forEach((v, i) => { max[i] = Math.max(max[i], v); });
  }
  return { dx: max[0] - min[0], dy: max[1] - min[1], dz: max[2] - min[2] };
};

describe('palette entiere', () => {
  const pallet = (params: Record<string, number | string> = {}) =>
    MODULES.pallet.build({ id: 'p', kind: 'pallet', at: [0, 0, 0], params: { length: 1200, width: 800, height: 144, material: 'pallet-wood', ...params } }, ctx);

  it('pallet EUR has the EPAL footprint and is not cut', () => {
    const out = pallet();
    expect(bbox(out.pieces)).toEqual({ dx: 1200, dy: 144, dz: 800 });
    expect(out.pieces.every(p => p.supply === 'reclaimed')).toBe(true);
    expect(out.pieces.filter(p => p.ref === 'pallet-eur')).toHaveLength(1);
    expect(out.pieces).toHaveLength(5 + 3 + 9 + 3);
  });

  it('measured pallet keeps sections and follows the given size', () => {
    expect(bbox(pallet({ length: 1000, width: 1200, height: 150 }).pieces)).toEqual({ dx: 1000, dy: 150, dz: 1200 });
  });

  it('pallet too low for its boards is an error', () => {
    expect(() => pallet({ height: 90 })).toThrow(/height/);
  });

  it('a block with only a pallet has an empty cut list and buys one pallet', () => {
    const block: AtelierBlock = { version: 1, modules: [{ id: 'p', kind: 'pallet', at: [0, 0, 0], params: { length: 1200, width: 800, height: 144, material: 'pallet-wood' } }] };
    const build = buildFurniture(block, DEFAULT_PROFILE);
    expect(cutList(build)).toEqual([]);
    const buy = shoppingList(build, planCuts(cutList(build), DEFAULT_PROFILE), DEFAULT_PROFILE);
    expect(buy).toContainEqual(expect.objectContaining({ ref: 'pallet-eur', qty: 1, store: 'recup' }));
  });
});

describe('caisson a traverses hautes', () => {
  it('carcass with rails top has two rails and no top panel', () => {
    const out = MODULES.carcass.build({ id: 'c', kind: 'carcass', at: [0, 0, 0], params: { width: 1000, height: 600, depth: 500, columns: 1, plinth: 0, material: 'plywood-ext-18', top: 'rails' } }, ctx);
    const names = out.pieces.map(p => p.id);
    expect(names).not.toContain('c:top');
    const rails = out.pieces.filter(p => p.id.startsWith('c:rail-'));
    expect(rails).toHaveLength(2);
    for (const r of rails) expect(r.box).toMatchObject({ dx: 1000 - 36, dy: 18, dz: 100, y: 600 - 18 });
  });
});

describe('pieds achetes', () => {
  it('feet are bought pieces counted in shopping', () => {
    const foot = (i: number): ModuleSpec => ({ id: `f${i}`, kind: 'foot', at: [i * 100, 0, 0], params: { height: 120 } });
    const build = buildFurniture({ version: 1, modules: [0, 1, 2, 3].map(foot) }, DEFAULT_PROFILE);
    expect(build.pieces.every(p => p.supply === 'bought' && p.ref === 'foot-cime-alu-chrome-120-140-69155002')).toBe(true);
    expect(cutList(build)).toEqual([]);
    const buy = shoppingList(build, planCuts([], DEFAULT_PROFILE), DEFAULT_PROFILE);
    expect(buy).toContainEqual(expect.objectContaining({ ref: 'foot-cime-alu-chrome-120-140-69155002', qty: 4, units: 4 }));
  });
});

describe('portes sur charnieres invisibles', async () => {
  const { doorLayout, hingesFor, hingePositions } = await import('$lib/atelier/modules/door');
  const door = (params: Record<string, number | string> = {}): ModuleSpec =>
    ({ id: 'd', kind: 'door', at: [0, 0, 500], params: { width: 500, height: 700, material: 'plywood-ext-18', side: 'left', ...params } });

  it('hinges per door height follow the Blum thresholds', () => {
    expect(hingesFor(700)).toBe(2);
    expect(hingesFor(760)).toBe(3);
    expect(hingesFor(1500)).toBe(3);
    expect(() => hingesFor(2600)).toThrow();
  });
  it('hinge positions: 100 mm from both ends, others evenly spread', () => {
    expect(hingePositions(700)).toEqual([100, 600]);
    expect(hingePositions(1100)).toEqual([100, 550, 1000]);
  });
  it('doorLayout: equal doors, 2 mm at the left edge, 3 mm between doors, the remainder (< count mm) at the right edge', () => {
    expect(doorLayout(1100, 2)).toEqual([546, 546]);
    expect(doorLayout(1102, 2)).toEqual([547, 547]);
    expect(doorLayout(600, 1)).toEqual([596]);
  });
  it('a 700 mm door has 2 hinges and 8 screws', () => {
    const out = MODULES.door.build(door(), ctx);
    expect(out.pieces).toHaveLength(1);
    expect(out.pieces[0].box).toMatchObject({ dx: 500, dy: 700, dz: 18, z: 500 });
    expect(out.hardware).toEqual(expect.arrayContaining([
      expect.objectContaining({ ref: 'hinge-35-full-95-lot6-70871024', qty: 2 }),
      expect.objectContaining({ ref: 'screw-3.5x16', qty: 8 }),
    ]));
  });
  it('door without hinge-bit warns', () => {
    const build = buildFurniture({ version: 1, modules: [door()] }, DEFAULT_PROFILE);
    expect(build.warnings.join(' ')).toMatch(/Meche a charniere 35 mm/);
    const ok = buildFurniture({ version: 1, modules: [door()] }, { ...DEFAULT_PROFILE, tools: ['drill', 'hinge-bit'] });
    expect(ok.warnings.join(' ')).not.toMatch(/Meche a charniere/);
  });
  it('door thicker than the hinge allows is an error', () => {
    expect(() => MODULES.door.build(door({ material: 'worktop-38' }), ctx)).toThrow(/material/);
  });
});

describe('ossature en tasseaux (lit-abri)', () => {
  const frame = (params: Record<string, number | string> = {}) =>
    MODULES['batten-frame'].build({ id: 'frame', kind: 'batten-frame', at: [0, 0, 0], params: { length: 1200, width: 800, height: 306, material: 'batten-treated-c3-36x36', ...params } }, ctx);
  const get = (out: ReturnType<typeof frame>, role: string) => out.pieces.find(p => p.id === `frame:${role}`)!;

  it('4 posts from the pads to the top of the frame', async () => {
    const { pieceCutSize } = await import('$lib/atelier/types');
    const out = frame();
    for (const role of ['post-back-left', 'post-back-right', 'post-front-left', 'post-front-right']) {
      expect(pieceCutSize(get(out, role)), role).toEqual({ length: 301, width: 36, thickness: 36 });
      expect(get(out, role).box.y, role).toBe(5);
    }
  });

  it('side rails span between posts along z, back and front rails along x', async () => {
    const { pieceCutSize } = await import('$lib/atelier/types');
    const out = frame();
    for (const role of ['rail-top-left', 'rail-top-right', 'rail-low-left', 'rail-low-right']) expect(pieceCutSize(get(out, role)).length, role).toBe(728);
    for (const role of ['rail-top-back', 'rail-low-back']) expect(pieceCutSize(get(out, role)).length, role).toBe(1128);
    expect(get(out, 'rail-low-back').box.y).toBe(50);
    // Devant libre jusqu'au sol : pas de traverse basse avant (choix de conception du 2026-11-26).
    expect(out.pieces.some(p => p.id === 'frame:rail-low-front')).toBe(false);
    expect(get(out, 'rail-top-back').box.y + get(out, 'rail-top-back').box.dy).toBe(306);
    expect(get(out, 'rail-top-back').box.z).toBe(0);
    expect(out.pieces.filter(p => (p.supply ?? 'cut') === 'cut')).toHaveLength(10);
    expect(bbox(out.pieces)).toEqual({ dx: 1200, dy: 306, dz: 800 });
  });

  it('pads are bought plastic pieces under each post', () => {
    const pads = frame().pieces.filter(p => p.id.startsWith('frame:pad-'));
    expect(pads).toHaveLength(4);
    for (const p of pads) expect(p).toMatchObject({ supply: 'bought', ref: 'pad-pp-nail-d37-91852123', material: 'pp-plastic', box: { y: 0, dy: 5 } });
  });

  it('one bracket per rail end, screwed through every hole; no joints', () => {
    const out = frame();
    expect(out.joints).toHaveLength(0);
    expect(out.hardware.find(h => h.ref === 'bracket-galva-40x40x20-358746')?.qty).toBe(12);
    expect(out.hardware.find(h => h.ref === 'screw-a2-4x30-pz-box200-91182199')?.qty).toBe(72);
  });

  it('refuses a frame too low for two rows of rails and a non-batten material', async () => {
    const { minFrameHeight, LOW_RAIL_Y, PAD_H } = await import('$lib/atelier/modules/battenFrame');
    // Equerre haute sous la traverse haute : le jour entre traverses laisse passer son bras (40 mm) ;
    // equerre basse sous la traverse basse : son bras tient entre le patin et la traverse.
    expect(minFrameHeight(36)).toBe(162);
    expect(LOW_RAIL_Y - PAD_H).toBeGreaterThanOrEqual(40);
    expect(() => frame({ height: 161 })).toThrow(/params\.height/);
    expect(() => frame({ height: 162 })).not.toThrow();
    expect(() => frame({ material: 'plywood-ext-18' })).toThrow(/params\.material/);
  });

  it('pallet fixed on the rails by brackets under each end of its bottom boards', () => {
    const fixed = MODULES.pallet.build({ id: 'p', kind: 'pallet', at: [0, 0, 0], params: { length: 1200, width: 800, height: 144, material: 'pallet-wood', fixings: 'brackets' } }, ctx);
    expect(fixed.hardware).toEqual([
      expect.objectContaining({ ref: 'bracket-galva-40x40x20-358746', qty: 6 }),
      expect.objectContaining({ ref: 'screw-a2-4x30-pz-box200-91182199', qty: 36 }),
    ]);
    expect(fixed.steps.some(s => s.phase === 'fit' && /sous chaque bout/.test(s.text))).toBe(true);
    expect(() => MODULES.pallet.build({ id: 'p', kind: 'pallet', at: [0, 0, 0], params: { length: 1200, width: 800, height: 144, material: 'pallet-wood', fixings: 'screws' } }, ctx)).toThrow(/params\.fixings/);
    const loose = MODULES.pallet.build({ id: 'p', kind: 'pallet', at: [0, 0, 0], params: { length: 1200, width: 800, height: 144, material: 'pallet-wood' } }, ctx);
    expect(loose.hardware).toEqual([]);
  });
});

describe('bache du lit-abri', async () => {
  const { tarpFor, tarpFixings } = await import('$lib/atelier/modules/tarp');
  const tarp = (params: Record<string, number | string> = {}) =>
    MODULES.tarp.build({ id: 'tarp', kind: 'tarp', at: [0, 0, 0], params: { length: 1200, width: 800, height: 450, ref: 'tarp-pe-140-3x2-brown-84584097', ...params } }, ctx);
  const box = (out: ReturnType<typeof tarp>, role: string) => out.pieces.find(p => p.id === `tarp:${role}`)!.box;

  it('picks the cheapest tarp of at least 140 g that covers, in either direction', () => {
    expect(tarpFor(2100, 1700)?.id).toBe('tarp-pe-140-3x2-brown-84584097');
    expect(tarpFor(1700, 2100)?.id).toBe('tarp-pe-140-3x2-brown-84584097');
    expect(tarpFor(3100, 2800)?.id).toBe('tarp-pe-160-5x4-82747006');
    expect(tarpFor(9000, 9000)).toBeNull();
    expect(tarpFixings(1200, 800)).toBe(11);
  });

  it('draws the top, two sides, the back and the rolled curtain around the pallet', () => {
    const out = tarp();
    expect(box(out, 'top')).toEqual({ x: 0, y: 450, z: 0, dx: 1204, dy: 2, dz: 802 });
    expect(box(out, 'left')).toEqual({ x: 0, y: 0, z: 0, dx: 2, dy: 450, dz: 802 });
    expect(box(out, 'right').x).toBe(1202);
    expect(box(out, 'back')).toEqual({ x: 0, y: 0, z: 0, dx: 1204, dy: 450, dz: 2 });
    expect(box(out, 'curtain')).toEqual({ x: 0, y: 390, z: 802, dx: 1204, dy: 60, dz: 60 });
    expect(out.pieces.every(p => p.supply === 'bought' && p.material === 'pe-tarp')).toBe(true);
    expect(out.pieces.filter(p => p.ref).map(p => p.id)).toEqual(['tarp:top']);
  });

  it('screws with washers every 30 cm and two bungees for the curtain', () => {
    const hw = tarp().hardware;
    expect(hw.find(h => h.ref === 'screw-a2-4x30-pz-box200-91182199')?.qty).toBe(11);
    expect(hw.find(h => h.ref === 'washer-inox-large-4-s60-1097805')?.qty).toBe(11);
    expect(hw.find(h => h.ref === 'bungee-steel-hook-d8-600-5617339')?.qty).toBe(2);
  });
});
