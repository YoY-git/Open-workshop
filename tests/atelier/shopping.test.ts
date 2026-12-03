import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts } from '$lib/atelier/cutting';
import { shoppingList } from '$lib/atelier/shopping';
import { DEFAULT_PROFILE, type AtelierBlock, type AtelierProfile } from '$lib/atelier/types';

const block: AtelierBlock = { version: 1, template: { id: 'bookcase', params: {} } };

function listFor(profile: AtelierProfile) {
  const build = buildFurniture(block, profile);
  const plan = planCuts(cutList(build), profile);
  return { plan, list: shoppingList(build, plan, profile) };
}

describe("liste d'achats", () => {
  it('shopping list sums hardware across lines and lists sheets per format', () => {
    const { plan, list } = listFor(DEFAULT_PROFILE);
    const sheets = list.filter(l => l.kind === 'stock');
    expect(sheets.reduce((n, l) => n + l.qty, 0)).toBe(plan.sheets.length);
    expect(new Set(sheets.map(l => l.ref)).size).toBe(sheets.length);
    // 16 taquets (4 tablettes mobiles) -> 1 lot Weldom de 20.
    const pins = list.find(l => l.ref === 'shelf-pin-5-weldom');
    expect(pins).toMatchObject({ kind: 'hardware', units: 16, qty: 1, unitPrice: 3.19, store: 'weldom' });
    // 28 vis de dos -> 2 lots Weldom de 25.
    expect(list.find(l => l.ref === 'screw-3.5x16-weldom')).toMatchObject({ units: 28, qty: 2 });
    // 12 vis d'assemblage (6 liaisons x 2) regroupees sur une seule ligne.
    expect(list.filter(l => l.ref.startsWith('screw-chipboard-4x40'))).toHaveLength(1);
    expect(list.find(l => l.ref.startsWith('screw-chipboard-4x40'))?.units).toBe(12);
  });

  it('unverified hardware stays unverified', () => {
    const { list } = listFor(DEFAULT_PROFILE);
    expect(list.find(l => l.ref === 'shelf-pin-5-weldom')?.verified).toBe(false);
  });

  it('falls back to the base reference when the preferred store has no variant', () => {
    const { list } = listFor({ ...DEFAULT_PROFILE, store: 'castorama' });
    expect(list.find(l => l.ref === 'shelf-pin-5')).toMatchObject({ units: 16, qty: 1, verified: true, store: 'castorama' });
    const confirmat = listFor({ ...DEFAULT_PROFILE, joinery: 'confirmat' }).list.find(l => l.ref.startsWith('confirmat'));
    expect(confirmat?.ref).toBe('confirmat-7x50');
  });
});

describe('achats de barres vendues par lot', () => {
  const lotStock = { id: 'batten-lot-test', materialId: 'batten-test', length: 2000, width: 36, thickness: 36, kind: 'linear' as const,
    store: 'weldom', source: 'https://example.test', date: '2026-11-26', verified: true, price: 3.69, packQty: 6, packPrice: 22.15 };
  const empty = { pieces: [], hardware: [] } as unknown as Parameters<typeof shoppingList>[0];
  const planOf = (stock: typeof lotStock | Omit<typeof lotStock, 'packQty' | 'packPrice'>, n: number) =>
    ({ sheets: [], linear: Array.from({ length: n }, () => ({ stock, cuts: [] })), oversize: [], wasteRatio: 0, warnings: [] }) as unknown as Parameters<typeof shoppingList>[1];

  it('4 bars of a 6-bar lot buy one lot at the lot price', () => {
    const line = shoppingList(empty, planOf(lotStock, 4)).find(l => l.ref === 'batten-lot-test');
    expect(line).toMatchObject({ kind: 'stock', qty: 1, units: 4, unitPrice: 22.15 });
    expect(line?.label).toMatch(/\(lot de 6\)$/);
  });
  it('7 bars buy two lots', () => {
    expect(shoppingList(empty, planOf(lotStock, 7))[0]).toMatchObject({ qty: 2, units: 7 });
  });
  it('a stock sold by the bar keeps one line per bar count and no units', () => {
    const { packQty: _q, packPrice: _p, ...single } = lotStock;
    const line = shoppingList(empty, planOf(single, 3))[0];
    expect(line.qty).toBe(3);
    expect(line.units).toBeUndefined();
  });
});
