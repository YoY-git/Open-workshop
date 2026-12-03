import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { getRule } from '$lib/atelier/catalog';
import { cutList } from '$lib/atelier/cutting';
import { bracketsFor } from '$lib/atelier/modules/wallShelf';
import { DEFAULT_PROFILE, type AtelierBlock, type ParamValue } from '$lib/atelier/types';

const block = (params: Record<string, ParamValue> = {}): AtelierBlock => ({ version: 1, template: { id: 'wall-shelves', params } });
const build = (params: Record<string, ParamValue> = {}, profile = DEFAULT_PROFILE) => buildFurniture(block(params), profile);
const units = (b: ReturnType<typeof build>, ref: string) => b.hardware.filter(h => h.ref === ref).reduce((s, h) => s + h.qty, 0);

describe('etageres murales sur equerres', () => {
  const edge = getRule('shelfBracketEdge').value, spacing = getRule('shelfBracketMaxSpacing').value;

  it('bracketsFor follows the edge distance and max spacing rules', () => {
    expect(bracketsFor(2 * edge)).toBe(2);
    expect(bracketsFor(2 * edge + spacing)).toBe(2);
    expect(bracketsFor(2 * edge + spacing + 1)).toBe(3);
  });

  it('brackets are bought pieces, not in the cut list; 3 levels of 800 -> 3 x 800 x 200', () => {
    const b = build();
    const lines = cutList(b);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ length: 800, width: 200, qty: 3 });
    const brackets = b.pieces.filter(p => p.ref === 'bracket-normo-200x150-85002095');
    expect(brackets).toHaveLength(3 * bracketsFor(800));
    expect(b.pieces.filter(p => p.supply === 'bought').every(p => p.material === 'steel')).toBe(true);
  });

  it('bracket size follows the shelf depth', () => {
    expect(build({ depth: 300 }).pieces.some(p => p.ref === 'bracket-normo-250x200-85002096')).toBe(true);
    expect(build({ depth: 350 }).pieces.some(p => p.ref === 'bracket-normo-300x250-85002097')).toBe(true);
  });

  it('concrete wall picks concrete anchors, their screws, and requires a hammer drill', () => {
    const b = build({ wall: 'concrete' });
    const n = 3 * bracketsFor(800);
    expect(units(b, 'anchor-nylon-8x40-fischer-18-5590950')).toBe(2 * n);
    expect(units(b, 'screw-a2-5x50-pz-12-91182257')).toBe(2 * n);
    expect(b.warnings.join(' ')).toMatch(/percussion/);
    expect(build({ wall: 'concrete' }, { ...DEFAULT_PROFILE, tools: ['drill', 'hammer-drill'] }).warnings.join(' ')).not.toMatch(/percussion/);
  });

  it('plaster wall uses plasterboard anchors (screws included) and no hammer drill', () => {
    const b = build({ wall: 'plaster' });
    expect(units(b, 'anchor-plasterboard-hf-10x37-lot10-91255934')).toBe(2 * 3 * bracketsFor(800));
    expect(units(b, 'screw-a2-5x50-pz-12-91182257')).toBe(0);
    expect(b.warnings.join(' ')).not.toMatch(/percussion/);
  });

  it('mount elevation = firstHeight - shelf thickness - bracket vertical arm', () => {
    expect(build({ firstHeight: 1000 }).mount).toEqual({ elevation: 1000 - 18 - 150 });
  });

  it('drilling step gives heights from the floor and axes from the left edge', () => {
    const text = build().steps.map(s => s.text).join('\n');
    expect(text).toMatch(/a 100, 700 mm du bord gauche/);
    expect(text).toMatch(/haut des equerres a 982, 1332, 1682 mm du sol/);
  });
});

describe('revue a l ecran : equerres sous la tablette', () => {
  it('brackets never stick out of the shelf, and carry it to within 50 mm of its edge (depth 150..350)', () => {
    for (let depth = 150; depth <= 350; depth += 5) {
      const b = build({ depth });
      const shelf = b.pieces.find(p => p.supply !== 'bought')!;
      const arms = b.pieces.filter(p => p.ref?.startsWith('bracket-'));
      expect(arms.length, `depth ${depth}`).toBeGreaterThan(0);
      for (const a of arms) {
        expect(a.box.z + a.box.dz, `depth ${depth}`).toBeLessThanOrEqual(shelf.box.z + shelf.box.dz);
        expect(a.box.z + a.box.dz, `depth ${depth}`).toBeGreaterThanOrEqual(shelf.box.z + shelf.box.dz - 50);
      }
      expect(b.size.depth, `depth ${depth}`).toBe(depth);
    }
  });
});

describe('revue finale : ecart des tablettes', () => {
  it('spacing shorter than the bracket wall arm + shelf thickness is refused (the arm would cross the shelf below)', () => {
    expect(() => build({ depth: 350, spacing: 200, levels: 3 })).toThrow(/template\.params\.spacing/);
    expect(() => build({ depth: 350, spacing: 200, levels: 1 })).not.toThrow();
    expect(() => build({ depth: 200, spacing: 200, levels: 3 })).not.toThrow();
  });
});
