import { describe, expect, it } from 'vitest';
import { allHardware, allMaterials, allStock, getHardware, getMaterial, stockFor } from '$lib/atelier/catalog';

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const isUrl = (s: string) => /^https:\/\/[^\s]+$/.test(s);

describe('catalogues atelier', () => {
  it('every hardware and stock entry has source and date', () => {
    for (const entry of [...allHardware(), ...allStock()]) {
      expect(isUrl(entry.source), `${entry.id} source`).toBe(true);
      expect(isDate(entry.date), `${entry.id} date`).toBe(true);
      expect(typeof entry.verified, `${entry.id} verified`).toBe('boolean');
    }
  });

  it('every stock entry has positive integer mm dims', () => {
    for (const s of allStock()) {
      for (const v of [s.length, s.width, s.thickness]) expect(Number.isSafeInteger(v) && v > 0, s.id).toBe(true);
      expect(s.length >= s.width, s.id).toBe(true);
    }
  });

  it("stockFor('chipboard-melamine-18') is not empty", () => {
    expect(stockFor('chipboard-melamine-18').length).toBeGreaterThan(0);
  });

  it('material ids referenced by stock exist and thickness matches', () => {
    for (const s of allStock()) expect(getMaterial(s.materialId).thickness, s.id).toBe(s.thickness);
  });

  it('every material used by the bookcase has stock', () => {
    for (const id of ['chipboard-melamine-18', 'plywood-18', 'mdf-18', 'hardboard-3', 'plywood-5']) {
      expect(stockFor(id).length, id).toBeGreaterThan(0);
    }
  });

  it('hardware used by joinery exists', () => {
    for (const id of ['screw-chipboard-4x40', 'confirmat-7x50', 'dowel-8x40', 'pocket-screw-32', 'shelf-pin-5', 'screw-3.5x16', 'wood-glue']) {
      expect(getHardware(id).id).toBe(id);
    }
    expect(allMaterials().length).toBeGreaterThanOrEqual(5);
  });

  it('unknown ids throw', () => {
    expect(() => getMaterial('nope')).toThrow(/nope/);
    expect(() => getHardware('nope')).toThrow(/nope/);
  });
});

describe('catalogue du plan 2 : exterieur, regles sourcees', async () => {
  const { DEFAULTS, getHingeRule, getPalletRule, getRule } = await import('$lib/atelier/catalog');
  it('defaults point at existing entries and exterior materials are outdoor', () => {
    for (const id of Object.values(DEFAULTS)) expect(() => getHardware(id), id).not.toThrow();
    expect(getMaterial('plywood-ext-18').outdoor).toBe(true);
    expect(getMaterial('pallet-wood').outdoor).toBe(true);
    expect(getMaterial('steel').kind).toBe('metal');
    expect(stockFor('worktop-38').length).toBeGreaterThan(0);
  });
  it('every entry names its store', () => {
    for (const e of [...allHardware(), ...allStock()]) expect(e.store, e.id).toMatch(/^[a-z-]+$/);
  });
  it('getRule returns sourced numbers and throws on unknown keys', () => {
    const r = getRule('shelfBracketMaxSpacing');
    expect(r.value).toBe(600);
    expect(isUrl(r.source)).toBe(true);
    expect(getRule('shelfBracketEdge').verified).toBe(false);
    expect(() => getRule('nope')).toThrow();
  });
  it('hinge rule thresholds are increasing', () => {
    const t = getHingeRule().thresholds;
    expect(t[0]).toEqual({ maxHeight: 750, hinges: 2 });
    for (let i = 1; i < t.length; i++) expect(t[i].maxHeight > t[i - 1].maxHeight && t[i].hinges > t[i - 1].hinges).toBe(true);
  });
  it('pallet rule gives the EPAL footprint', () => {
    expect(getPalletRule()).toMatchObject({ length: 1200, width: 800, height: 144 });
  });
});

describe('catalogue du lit-abri (collecte Weldom du 2026-11-25)', async () => {
  const { DEFAULTS } = await import('$lib/atelier/catalog');
  it('treated batten has a square section and needs no finish', () => {
    expect(getMaterial('batten-treated-c3-36x36')).toMatchObject({ kind: 'batten', thickness: 36, width: 36, treated: true, outdoor: true });
    expect(getMaterial('pe-tarp').kind).toBe('synthetic');
    expect(getMaterial('pp-plastic').kind).toBe('synthetic');
  });
  it('daybed defaults exist in the hardware catalogue', () => {
    const ids = allHardware().map(h => h.id);
    for (const id of [DEFAULTS.frameBracket, DEFAULTS.frameScrew, DEFAULTS.pad, DEFAULTS.tarpWasher, DEFAULTS.bungee]) expect(ids, id).toContain(id);
    expect(DEFAULTS.frameBracket).toBe('bracket-galva-40x40x20-358746');
    expect(allHardware().filter(h => h.category === 'tarp')).toHaveLength(14);
  });
  it('treated batten stock is sold by lots of 6', () => {
    expect(allStock().find(s => s.id === 'stock-batten-treated-c3-36x36-2000-9154355'))
      .toMatchObject({ kind: 'linear', length: 2000, packQty: 6, packPrice: 22.15, price: 3.69 });
  });
});
