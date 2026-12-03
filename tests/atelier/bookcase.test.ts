import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { TEMPLATES } from '$lib/atelier/templates';
import { AtelierError } from '$lib/atelier/validate';
import { DEFAULT_PROFILE, pieceCutSize, type AtelierBlock, type ParamValue } from '$lib/atelier/types';

const bookcase = (params: Record<string, ParamValue> = {}): AtelierBlock => ({ version: 1, template: { id: 'bookcase', params } });
const build = (params: Record<string, ParamValue> = {}) => buildFurniture(bookcase(params), DEFAULT_PROFILE);
const sizes = (b: ReturnType<typeof build>) => b.pieces.map(p => { const s = pieceCutSize(p); return `${s.length}x${s.width}x${s.thickness}`; }).sort();
const hw = (b: ReturnType<typeof build>, ref: string) => b.hardware.filter(h => h.ref === ref).reduce((s, h) => s + h.qty, 0);

describe('gabarit bibliotheque', () => {
  it('default bookcase pieces', () => {
    expect(sizes(build())).toEqual([
      '2000x300x18', '2000x300x18', '2000x800x3',
      '762x290x18', '762x290x18', '762x290x18', '762x290x18',
      '764x300x18', '764x300x18', '764x70x18',
    ]);
  });

  it('default bookcase size', () => {
    expect(build().size).toEqual({ width: 800, height: 2000, depth: 303 });
  });

  it('default bookcase hardware', () => {
    const b = build();
    expect(hw(b, 'shelf-pin-5')).toBe(16);
    expect(hw(b, 'screw-3.5x16')).toBe(28);
    expect(hw(b, 'screw-chipboard-4x40')).toBe(12);
  });

  it('three columns', () => {
    const s = sizes(build({ columns: 3, width: 1200 }));
    expect(s.filter(x => x === '1894x300x18')).toHaveLength(2);
    expect(s.filter(x => x === '374x290x18')).toHaveLength(12);
  });

  it('steps are ordered prepare < structure < close < fit and numbered 1..n', () => {
    const steps = build().steps;
    const rank = { prepare: 0, structure: 1, close: 2, fit: 3 } as const;
    expect(steps.map(s => s.order)).toEqual(steps.map((_, i) => i + 1));
    for (let i = 1; i < steps.length; i++) expect(rank[steps[i].phase]).toBeGreaterThanOrEqual(rank[steps[i - 1].phase]);
    expect(new Set(steps.map(s => s.phase))).toEqual(new Set(['prepare', 'structure', 'close', 'fit']));
  });

  it('rejects too many columns', () => {
    expect(() => build({ columns: 6, width: 400 })).toThrow(AtelierError);
    expect(() => build({ columns: 6, width: 400 })).toThrow(/columns/);
  });

  it('rejects too many shelves', () => {
    expect(() => build({ shelvesPerColumn: 10, height: 400 })).toThrow(AtelierError);
  });

  it('rejects out-of-range params', () => {
    expect(() => build({ width: 100 })).toThrow(/width/);
    expect(() => build({ columns: 2.5 })).toThrow(/columns/);
  });

  it('no piece has a zero or negative dimension on bound combinations', () => {
    const t = TEMPLATES.bookcase;
    const bounds = (key: string) => { const p = t.params.find(p => p.key === key)!; return [p.min!, p.max!]; };
    let built = 0;
    for (const width of bounds('width')) for (const height of bounds('height')) for (const columns of bounds('columns'))
      for (const shelvesPerColumn of bounds('shelvesPerColumn')) for (const plinth of [0, 150]) {
        try {
          const b = build({ width, height, columns, shelvesPerColumn, plinth });
          built++;
          for (const p of b.pieces) for (const d of [p.box.dx, p.box.dy, p.box.dz]) expect(Number.isSafeInteger(d) && d > 0, p.name).toBe(true);
        } catch (e) { expect(e).toBeInstanceOf(AtelierError); }
      }
    expect(built).toBeGreaterThan(5);
  });

  it('fixed shelves are screwed, not pinned', () => {
    const b = build({ movableShelves: false });
    expect(hw(b, 'shelf-pin-5')).toBe(0);
    expect(hw(b, 'screw-chipboard-4x40')).toBe(12 + 4 * 2 * 2);
    expect(sizes(b).filter(x => x === '764x300x18')).toHaveLength(6);
  });

  it('no back, no back screws', () => {
    const b = build({ back: 'none' });
    expect(hw(b, 'screw-3.5x16')).toBe(0);
    expect(b.size.depth).toBe(300);
  });
});

describe('plinthe : 0 ou au moins 40 mm', () => {
  it('plinth between 1 and 39 mm is rejected', () => {
    expect(() => build({ plinth: 20 })).toThrow(/template\.params\.plinth/);
  });
  it('plinth 0 and 40 are accepted', () => {
    expect(() => build({ plinth: 0 })).not.toThrow();
    expect(() => build({ plinth: 40 })).not.toThrow();
  });
});


describe('dos decoupe sur les montants', () => {
  const backs = (b: ReturnType<typeof build>) => b.pieces.filter(p => p.moduleId === 'back');
  it('2400 x 2200 bookcase with 3 columns splits the back on dividers', async () => {
    const { cutList, planCuts } = await import('$lib/atelier/cutting');
    const { allStock } = await import('$lib/atelier/catalog');
    const { columnLayout } = await import('$lib/atelier/modules/carcass');
    const b = build({ width: 2400, height: 2200, columns: 3 });
    const parts = backs(b);
    expect(parts.length).toBeGreaterThan(1);
    const plan = planCuts(cutList(b), DEFAULT_PROFILE);
    expect(plan.oversize.flatMap(l => l.pieceIds).filter(id => id.startsWith('back:'))).toEqual([]);
    const formats = allStock().filter(f => f.materialId === 'hardboard-3');
    for (const p of parts) {
      const s = pieceCutSize(p);
      expect(formats.some(f => s.length <= f.length && s.width <= f.width), p.id).toBe(true);
    }
    const mids = columnLayout(2400, 18, 3).slice(0, -1).map(c => c.x + c.width + 9);
    const seams = parts.map(p => p.box.x).filter(x => x > 0).sort((a, c) => a - c);
    for (const x of seams) expect(mids).toContain(x);
    expect(parts.reduce((s, p) => s + p.box.dx, 0)).toBe(2400);
    expect(b.steps.map(s => s.text).join(' ')).toMatch(/joints du dos tombent sur les montants/);
  });

  it('1 column 2400 x 2200 keeps the back oversize', async () => {
    const { cutList, planCuts } = await import('$lib/atelier/cutting');
    const b = build({ width: 2400, height: 2200, columns: 1 });
    expect(backs(b)).toHaveLength(1);
    expect(planCuts(cutList(b), DEFAULT_PROFILE).oversize.flatMap(l => l.pieceIds)).toContain('back:back');
  });

  it('a back that fits a format stays in one piece', () => {
    expect(backs(build({ columns: 3, width: 1200 })).map(p => p.id)).toEqual(['back:back']);
  });
});
