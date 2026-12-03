import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts } from '$lib/atelier/cutting';
import { bracketsFor } from '$lib/atelier/modules/wallShelf';
import { DEFAULT_PROFILE, type AtelierBlock, type ParamValue } from '$lib/atelier/types';

const block = (params: Record<string, ParamValue> = {}): AtelierBlock => ({ version: 1, template: { id: 'kitchen-bar', params } });
const build = (params: Record<string, ParamValue> = {}) => buildFurniture(block(params), DEFAULT_PROFILE);
const worktop = (b: ReturnType<typeof build>) => b.pieces.find(p => p.id === 'worktop:worktop')!;
const bought = (b: ReturnType<typeof build>, prefix: string) => b.pieces.filter(p => p.ref?.startsWith(prefix));

describe('meuble de cuisine avec plateau en bar', () => {
  it('overhang 251-267 -> no console fits under the worktop: bar legs', () => {
    expect(bought(build({ overhang: 251, height: 1100 }), 'foot-worktop-leg').length).toBeGreaterThanOrEqual(2);
    expect(bought(build({ overhang: 267, height: 1100 }), 'bracket-')).toHaveLength(0);
  });

  it('overhang 250 -> no support', () => {
    const b = build({ overhang: 250 });
    expect(bought(b, 'bracket-').length + bought(b, 'foot-').length).toBe(0);
    expect(b.steps.map(s => s.text).join(' ')).toMatch(/sans support/);
  });

  it('overhang 268 -> reinforced brackets 268 x 400, count by spacing along the free edge', () => {
    const b = build({ overhang: 268 });
    expect(bought(b, 'bracket-dolmen-reinforced-268x400')).toHaveLength(bracketsFor(580 + 18 + 20));
  });

  it('overhang 400 -> brackets 323 x 500', () => {
    expect(bought(build({ overhang: 400 }), 'bracket-dolmen-reinforced-323x500').length).toBeGreaterThan(0);
  });

  it('overhang 451 -> bar legs and a warning', () => {
    const b = build({ overhang: 451, height: 1100 });
    expect(bought(b, 'foot-worktop-leg-steel-700-1100').length).toBeGreaterThanOrEqual(2);
    expect(bought(b, 'bracket-')).toHaveLength(0);
    expect(b.warnings.join(' ')).toMatch(/pieds/);
  });

  it('bar legs with a worktop underside outside 700-1100 -> error on overhang', () => {
    expect(() => build({ overhang: 451, height: 1150 })).toThrow(/template\.params\.overhang/);
  });

  it('worktop footprint = carcass + overhang on the chosen side (+ 20 mm nose at the front)', () => {
    const back = worktop(build({ overhang: 30, overhangSide: 'back' }));
    expect(back.box).toMatchObject({ dx: 1200, dz: 30 + 580 + 18 + 20, dy: 38 });
    const right = worktop(build({ overhang: 300, overhangSide: 'right' }));
    expect(right.box).toMatchObject({ dx: 1500, dz: 580 + 18 + 20 });
    const front = worktop(build({ overhang: 50, overhangSide: 'front' }));
    expect(front.box).toMatchObject({ dx: 1200, dz: 580 + 18 + 50 });
  });

  it('total height = worktop top; worktop is in the cut list', () => {
    const b = build({ height: 1100 });
    expect(b.size.height).toBe(1100);
    expect(cutList(b).some(l => l.material === 'worktop-38')).toBe(true);
  });

  it('height below the counter height -> error on template.params.height', () => {
    expect(() => build({ height: 850 })).toThrow(/template\.params\.height/);
  });

  it('back or front overhang making the worktop deeper than every worktop format -> error on overhang', () => {
    expect(() => build({ overhang: 300, overhangSide: 'back' })).toThrow(/template\.params\.overhang.*650 mm.*gauche ou a droite/);
    expect(() => build({ overhang: 60, overhangSide: 'front' })).toThrow(/template\.params\.overhang/);
    expect(() => build({ overhang: 32, overhangSide: 'back' })).not.toThrow();
  });

  it('default kitchen bar fits a worktop format of the store (no oversize)', () => {
    const b = build();
    expect(planCuts(cutList(b), DEFAULT_PROFILE).oversize).toEqual([]);
  });
});


describe('revue a l ecran : soutien du bar sous le plateau', () => {
  it('Dolmen consoles are mounted as sold: depth arm (268) under the worktop, height arm (400) against the carcass', () => {
    const b = build({ overhang: 300, overhangSide: 'right' });
    const h = b.pieces.find(p => p.id === 'worktop:bracket-1')!, v = b.pieces.find(p => p.id === 'worktop:bracket-1-face')!;
    expect(h.box.dx).toBe(268);
    expect(v.box.dy + 4).toBe(400);
  });

  it('no support sticks out of the worktop footprint, for every overhang (right side)', () => {
    for (let overhang = 251; overhang <= 600; overhang += 1) {
      const b = build({ overhang, overhangSide: 'right', height: 1100 });
      const w = worktop(b);
      for (const s of b.pieces.filter(p => p.supply === 'bought')) {
        expect(s.box.x + s.box.dx, `overhang ${overhang} ${s.id}`).toBeLessThanOrEqual(w.box.x + w.box.dx);
        expect(s.box.z + s.box.dz, `overhang ${overhang} ${s.id}`).toBeLessThanOrEqual(w.box.z + w.box.dz);
      }
      expect(b.size.width, `overhang ${overhang}`).toBe(1200 + overhang);
    }
  });

  it('brackets leave at most 100 mm of free worktop beyond their arm, legs otherwise', () => {
    for (let overhang = 251; overhang <= 600; overhang += 1) {
      const b = build({ overhang, overhangSide: 'right', height: 1100 });
      const arm = b.pieces.find(p => p.id === 'worktop:bracket-1');
      if (arm) expect(overhang - arm.box.dx, `overhang ${overhang}`).toBeLessThanOrEqual(100);
      else expect(bought(b, 'foot-worktop-leg').length, `overhang ${overhang}`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('revue finale : equerres du bar', () => {
  it('shallow cabinet with a back bar on brackets gets a solid 18 mm back to screw them into', () => {
    const b = build({ depth: 300, overhangSide: 'back', overhang: 300, doors: 2 });
    expect(bought(b, 'bracket-').length).toBeGreaterThan(0);
    expect(b.pieces.find(p => p.id === 'back:back')!.material).toBe('chipboard-melamine-18');
    expect(build({ depth: 300, overhangSide: 'back', overhang: 20 }).pieces.find(p => p.id === 'back:back')!.material).toBe('hardboard-3');
  });

  it('front bar needing brackets is refused (they would land on the doors or the open front)', () => {
    expect(() => build({ depth: 300, overhangSide: 'front', overhang: 300, doors: 2 })).toThrow(/template\.params\.overhangSide/);
    expect(() => build({ depth: 300, overhangSide: 'front', overhang: 300, doors: 0 })).toThrow(/template\.params\.overhangSide/);
  });

  it('bracket screws do not go through an 18 mm panel (3.5 x 16)', () => {
    const b = build({ overhang: 300, overhangSide: 'right' });
    const lines = b.hardware.filter(h => /equerres renforcees/.test(h.purpose));
    expect(lines.map(h => h.ref)).toEqual(['screw-3.5x16']);
  });

  it('at most 2 doors on one carcass: a third door would have nothing to hinge on', () => {
    expect(() => build({ doors: 3 })).toThrow(/template\.params\.doors/);
  });
});
