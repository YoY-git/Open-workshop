import { describe, expect, it } from 'vitest';
import { AtelierError, validateAtelierBlock } from '$lib/atelier/validate';

describe('validateAtelierBlock', () => {
  it('accepts a template block', () => {
    const block = { version: 1, template: { id: 'bookcase', params: { width: 800, movableShelves: true, back: 'applied' } } };
    expect(validateAtelierBlock(block)).toEqual(block);
  });

  it('accepts a modules block', () => {
    const block = { version: 1, modules: [{ id: 'm1', kind: 'carcass', at: [0, 70, 0], params: { width: 800 } }] };
    expect(validateAtelierBlock(block)).toEqual(block);
  });

  it('rejects version 2', () => {
    expect(() => validateAtelierBlock({ version: 2, template: { id: 'bookcase', params: {} } })).toThrow(AtelierError);
  });

  it('rejects unknown template id', () => {
    expect(() => validateAtelierBlock({ version: 1, template: { id: 'nope', params: {} } })).toThrow(/template\.id/);
  });

  it('rejects non-integer mm', () => {
    expect(() => validateAtelierBlock({ version: 1, modules: [{ id: 'm1', kind: 'carcass', at: [0, 1.5, 0], params: {} }] }))
      .toThrow(/modules\[0\]\.at/);
  });

  it('rejects block with neither template nor modules', () => {
    expect(() => validateAtelierBlock({ version: 1 })).toThrow(AtelierError);
  });
});

describe('revue finale : blocs de modules sans bornes', () => {
  const mod = (i: number) => ({ id: `m${i}`, kind: 'shelf', at: [0, 0, 0], params: {} });
  it('rejects an empty modules list', () => {
    expect(() => validateAtelierBlock({ version: 1, modules: [] })).toThrow(AtelierError);
  });
  it('rejects more than 50 modules', () => {
    expect(() => validateAtelierBlock({ version: 1, modules: Array.from({ length: 51 }, (_, i) => mod(i)) })).toThrow(/50/);
  });
  it('carcass with a huge column count fails fast instead of building millions of pieces', async () => {
    const { columnLayout } = await import('$lib/atelier/modules/carcass');
    const t = Date.now();
    expect(() => columnLayout(1_000_000_000, 18, 5_000_000)).toThrow(AtelierError);
    expect(Date.now() - t).toBeLessThan(100);
  });
});
