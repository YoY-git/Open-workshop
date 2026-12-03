import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts, type CutLine, type CutPlan } from '$lib/atelier/cutting';
import { DEFAULT_PROFILE, type AtelierBlock, type AtelierProfile } from '$lib/atelier/types';

const bookcase = (params: Record<string, string | number | boolean> = {}): AtelierBlock => ({ version: 1, template: { id: 'bookcase', params } });
const HOME: AtelierProfile = { ...DEFAULT_PROFILE, cutting: 'home' };

function expectInsideAndDisjoint(plan: CutPlan, kerf: number) {
  for (const sheet of plan.sheets) {
    const ps = sheet.placements;
    for (const p of ps) {
      expect(p.x >= 0 && p.y >= 0, p.pieceId).toBe(true);
      expect(p.x + p.length <= sheet.stock.length, `${p.pieceId} depasse en longueur`).toBe(true);
      expect(p.y + p.width <= sheet.stock.width, `${p.pieceId} depasse en largeur`).toBe(true);
    }
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const apart = a.x + a.length + kerf <= b.x || b.x + b.length + kerf <= a.x || a.y + a.width + kerf <= b.y || b.y + b.width + kerf <= a.y;
      expect(apart, `${a.pieceId} / ${b.pieceId}`).toBe(true);
    }
  }
}

describe('liste de debit', () => {
  it('cutList groups identical pieces', () => {
    const lines = cutList(buildFurniture(bookcase(), DEFAULT_PROFILE));
    const shelves = lines.find(l => l.length === 762 && l.width === 290);
    expect(shelves).toMatchObject({ material: 'chipboard-melamine-18', thickness: 18, qty: 4 });
    expect(shelves?.pieceIds).toHaveLength(4);
    expect(lines.reduce((n, l) => n + l.qty, 0)).toBe(buildFurniture(bookcase(), DEFAULT_PROFILE).pieces.length);
  });
});

describe('calepinage', () => {
  it('places every piece of the default bookcase', () => {
    const lines = cutList(buildFurniture(bookcase(), DEFAULT_PROFILE));
    const plan = planCuts(lines, DEFAULT_PROFILE);
    const placed = plan.sheets.flatMap(s => s.placements.map(p => p.pieceId));
    expect(placed.sort()).toEqual(lines.flatMap(l => l.pieceIds).sort());
    expect(plan.oversize).toEqual([]);
    expect(plan.wasteRatio).toBeGreaterThan(0);
    expect(plan.wasteRatio).toBeLessThan(1);
  });

  it('placements stay inside the sheet and never overlap (kerf included)', () => {
    for (const block of [bookcase(), bookcase({ width: 1200, columns: 3 })]) {
      for (const profile of [DEFAULT_PROFILE, HOME]) {
        expectInsideAndDisjoint(planCuts(cutList(buildFurniture(block, profile)), profile), profile.kerf);
      }
    }
  });

  it('grain length pieces are not rotated', () => {
    // Bande de 600 dont il reste ~400 mm : la piece 590 x 380 n'y entre que tournee.
    const line = (id: string, length: number, width: number, grain: 'length' | 'free'): CutLine =>
      ({ material: 'plywood-18', length, width, thickness: 18, qty: 1, grain, pieceIds: [id] });
    const free = planCuts([line('a', 2036, 600, 'free'), line('b', 590, 380, 'free')], HOME);
    expect(free.sheets.flatMap(s => s.placements).find(p => p.pieceId === 'b')?.rotated).toBe(true);
    const grain = planCuts([line('a', 2036, 600, 'length'), line('b', 590, 380, 'length')], HOME);
    expect(grain.sheets.flatMap(s => s.placements).every(p => !p.rotated)).toBe(true);
  });

  it('store mode never leaves an offcut strip narrower than minStripWidth between cuts', () => {
    const profile = DEFAULT_PROFILE;
    for (const block of [bookcase(), bookcase({ width: 1200, columns: 3 }), bookcase({ depth: 400, shelvesPerColumn: 6 })]) {
      const plan = planCuts(cutList(buildFurniture(block, profile)), profile);
      for (const sheet of plan.sheets) {
        const starts: number[] = [];
        sheet.strips.reduce((y, h) => { starts.push(y); return y + h + profile.kerf; }, 0);
        for (const p of sheet.placements) {
          const k = starts.indexOf(p.y);
          expect(k, `${p.pieceId} hors bande`).toBeGreaterThanOrEqual(0);
          const h = sheet.strips[k];
          expect(p.width === h || h - p.width - profile.kerf >= profile.minStripWidth, `${p.pieceId} laisse ${h - p.width - profile.kerf} mm`).toBe(true);
        }
      }
    }
  });

  it('home mode may share a strip with a narrow offcut', () => {
    // Les tablettes de 290 entrent dans la bande de 300 des cotes : 6 mm de chute, interdit en magasin.
    const plan = planCuts(cutList(buildFurniture(bookcase(), HOME)), HOME);
    const narrow = plan.sheets.some(s => s.placements.some(p => p.width === 290 && s.strips.includes(300) && p.y === 0));
    expect(narrow).toBe(true);
  });

  it('oversize piece is reported', () => {
    const plan = planCuts([{ material: 'chipboard-melamine-18', length: 3000, width: 700, thickness: 18, qty: 1, grain: 'free', pieceIds: ['big'] }], DEFAULT_PROFILE);
    expect(plan.oversize).toHaveLength(1);
    expect(plan.sheets).toEqual([]);
  });

  it('uses the preferred store when one of its formats fits, and says when it cannot', () => {
    const plan = planCuts(cutList(buildFurniture(bookcase(), DEFAULT_PROFILE)), DEFAULT_PROFILE);
    const chipboard = plan.sheets.filter(s => s.stock.materialId === 'chipboard-melamine-18');
    expect(chipboard.length).toBeGreaterThan(0);
    expect(chipboard.every(s => s.stock.store === 'weldom')).toBe(true);
    // Le dos 2000 x 800 n'entre dans aucun format Weldom de fibres dures (1600 x 800 maxi).
    expect(plan.sheets.find(s => s.stock.materialId === 'hardboard-3')?.stock.store).not.toBe('weldom');
    expect(plan.warnings.some(w => /weldom/i.test(w) && /fibres/i.test(w))).toBe(true);
  });

  it('linear stock is cut first-fit decreasing with kerf', () => {
    const bars = planCuts([{ material: 'batten-test', length: 900, width: 40, thickness: 27, qty: 3, grain: 'length', pieceIds: ['t1', 't2', 't3'] }], HOME,
      [{ id: 'batten-test-2400', materialId: 'batten-test', length: 2400, width: 40, thickness: 27, kind: 'linear', store: 'weldom', source: 'https://example.test', date: '2026-11-25', verified: false, price: 5 }]);
    expect(bars.linear).toHaveLength(2);
    expect(bars.linear[0].cuts.map(c => c.offset)).toEqual([0, 904]);
    expect(bars.linear[1].cuts.map(c => c.pieceId)).toEqual(['t3']);
  });

  it('deterministic', () => {
    const lines = cutList(buildFurniture(bookcase({ width: 1200, columns: 3 }), DEFAULT_PROFILE));
    expect(planCuts(lines, DEFAULT_PROFILE)).toEqual(planCuts(lines, DEFAULT_PROFILE));
  });
});

describe('revue finale : avertissements de decoupe en magasin', () => {
  it('store mode warns about a placed piece narrower than minStripWidth (plinth 70)', () => {
    const build = buildFurniture(bookcase(), DEFAULT_PROFILE);
    const plan = planCuts(cutList(build), DEFAULT_PROFILE);
    const plinth = plan.sheets.flatMap(s => s.placements).find(p => Math.min(p.length, p.width) === 70);
    expect(plinth).toBeDefined();
    expect(plan.warnings.some(w => /x 70 mm/.test(w) && /100 mm/.test(w))).toBe(true);
  });

  it('home mode does not warn about narrow pieces', () => {
    const plan = planCuts(cutList(buildFurniture(bookcase(), HOME)), HOME);
    expect(plan.warnings.some(w => /x 70 mm/.test(w))).toBe(false);
  });

  it('warnings are unique even when several sheets share a narrow strip (minStripWidth 400)', () => {
    const profile = { ...DEFAULT_PROFILE, minStripWidth: 400 };
    const plan = planCuts(cutList(buildFurniture(bookcase(), profile)), profile);
    expect(plan.warnings.length).toBeGreaterThan(0);
    expect(new Set(plan.warnings).size).toBe(plan.warnings.length);
  });
});

describe('provenance des pieces', () => {
  it('pieces not supplied by cutting are not in the cut list', () => {
    const build = buildFurniture(bookcase(), DEFAULT_PROFILE);
    const bracket = { ...build.pieces[0], id: 'x:bracket', supply: 'bought' as const, ref: 'bracket-normo-200x150-85002095' };
    const pallet = { ...build.pieces[0], id: 'x:board', supply: 'reclaimed' as const };
    const lines = cutList({ ...build, pieces: [...build.pieces, bracket, pallet] });
    expect(lines.flatMap(l => l.pieceIds)).not.toContain('x:bracket');
    expect(lines.flatMap(l => l.pieceIds)).not.toContain('x:board');
    expect(lines.flatMap(l => l.pieceIds)).toHaveLength(build.pieces.length);
  });
});

describe('format plus petit par panneau', () => {
  const cases = [bookcase(), bookcase({ columns: 3, width: 1600, height: 2200 })];
  const priceOf = (plan: CutPlan) => plan.sheets.reduce((s, l) => s + (l.stock.price ?? 0), 0);

  it('no sheet could move to a cheaper format of the same store', async () => {
    const { allStock } = await import('$lib/atelier/catalog');
    for (const block of cases) {
      const lines = cutList(buildFurniture(block, DEFAULT_PROFILE));
      const plan = planCuts(lines, DEFAULT_PROFILE);
      for (const sheet of plan.sheets) {
        const ids = new Set(sheet.placements.map(p => p.pieceId));
        const own = lines.map(l => ({ ...l, pieceIds: l.pieceIds.filter(id => ids.has(id)) }))
          .filter(l => l.pieceIds.length).map(l => ({ ...l, qty: l.pieceIds.length }));
        const cheaper = allStock().filter(f => f.kind === 'sheet' && f.materialId === sheet.stock.materialId && f.store === sheet.stock.store
          && f.price !== undefined && sheet.stock.price !== undefined && f.price < sheet.stock.price);
        for (const f of cheaper) {
          const alone = planCuts(own, { ...DEFAULT_PROFILE, store: f.store }, [f], { downsize: false });
          expect(alone.sheets.length === 1 && alone.oversize.length === 0, `${sheet.stock.id} -> ${f.id}`).toBe(false);
        }
      }
    }
  });

  it('per-sheet downsizing never raises the total', () => {
    for (const block of cases) {
      const lines = cutList(buildFurniture(block, DEFAULT_PROFILE));
      expect(priceOf(planCuts(lines, DEFAULT_PROFILE))).toBeLessThanOrEqual(priceOf(planCuts(lines, DEFAULT_PROFILE, undefined, { downsize: false })));
    }
  });

});

describe('revue a l ecran : bande refendue', () => {
  it('store mode never shares a strip with a narrower piece, even by less than the kerf (the store rips at the strip width)', async () => {
    const { allStock } = await import('$lib/atelier/catalog');
    const fmt = allStock().find(f => f.materialId === 'chipboard-melamine-18' && f.length === 2500 && f.width === 1250)!;
    const line = (w: number, id: string): CutLine => ({ material: 'chipboard-melamine-18', length: 632, width: w, thickness: 18, qty: 1, grain: 'free', pieceIds: [id] });
    const plan = planCuts([line(577, 'd'), line(576, 'e')], { ...DEFAULT_PROFILE, store: fmt.store }, [fmt], { downsize: false });
    expect(plan.sheets.flatMap(sh => sh.strips).sort()).toEqual([576, 577]);
    expectInsideAndDisjoint(plan, DEFAULT_PROFILE.kerf);
  });
});
