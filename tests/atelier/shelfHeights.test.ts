import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { TEMPLATES, resolveParams } from '$lib/atelier/templates';
import { DEFAULT_PROFILE, type ParamValue } from '$lib/atelier/types';

const build = (id: 'wall-shelves' | 'bookcase', params: Record<string, ParamValue>) =>
  buildFurniture({ version: 1, template: { id, params } }, DEFAULT_PROFILE);
const shelfTops = (b: ReturnType<typeof build>, name: string, from = 0) =>
  b.pieces.filter(p => p.name === name).map(p => from + p.box.y + p.box.dy).sort((a, c) => a - c);

describe('parametre liste (hauteurs en mm)', () => {
  it('normalise : entiers tries, separes par des virgules ; vide = reparti', () => {
    const def = TEMPLATES['wall-shelves'];
    expect(resolveParams(def, { heights: ' 1800; 1000 ,1400 ' }).heights).toBe('1000,1400,1800');
    expect(resolveParams(def, {}).heights).toBe('');
  });

  it('refuse une valeur non entiere ou hors bornes', () => {
    const def = TEMPLATES['wall-shelves'];
    expect(() => resolveParams(def, { heights: '1000, abc' })).toThrow(/heights/);
    expect(() => resolveParams(def, { heights: '10' })).toThrow(/entre/);
  });
});

describe('etageres murales a hauteurs libres', () => {
  it('chaque tablette a la hauteur demandee (dessus, depuis le sol)', () => {
    const params = { heights: '900,1350,1950' };
    const mount = TEMPLATES['wall-shelves'].mount!(params)!.elevation;
    expect(shelfTops(build('wall-shelves', params), 'Tablette murale', mount)).toEqual([900, 1350, 1950]);
  });

  it('la pose suit la tablette basse et le percage cite chaque hauteur', () => {
    const b = build('wall-shelves', { heights: '900,1350' });
    expect(b.steps.find(s => s.phase === 'prepare')!.text).toMatch(/a \d+, \d+ mm du sol/);
    expect(TEMPLATES['wall-shelves'].mount!({ heights: '900,1350' })!.elevation)
      .toBeLessThan(TEMPLATES['wall-shelves'].mount!({ heights: '1000,1350' })!.elevation);
  });

  it('refuse deux tablettes trop proches pour le bras mural de l\'equerre', () => {
    expect(() => build('wall-shelves', { heights: '1000,1100' })).toThrow(/heights/);
  });

  it('sans hauteurs, la repartition reguliere est inchangee', () => {
    const mount = TEMPLATES['wall-shelves'].mount!({})!.elevation;
    expect(shelfTops(build('wall-shelves', {}), 'Tablette murale', mount)).toEqual([1000, 1350, 1700]);
  });
});

describe('bibliotheque a hauteurs libres', () => {
  it('chaque tablette a la hauteur demandee dans toutes les colonnes', () => {
    const b = build('bookcase', { columns: 2, shelfHeights: '400,1100,1500' });
    const tops = shelfTops(b, b.pieces.find(p => p.id.includes('shelf-1-1'))!.name);
    expect(tops).toEqual([400, 400, 1100, 1100, 1500, 1500]);
  });

  it('refuse une tablette contre le bas, le haut ou sa voisine', () => {
    expect(() => build('bookcase', { shelfHeights: '120' })).toThrow(/shelfHeights/);
    expect(() => build('bookcase', { shelfHeights: '1990' })).toThrow(/shelfHeights/);
    expect(() => build('bookcase', { shelfHeights: '800,830' })).toThrow(/shelfHeights/);
  });

  it('sans hauteurs, la repartition reguliere est inchangee', () => {
    const b = build('bookcase', {});
    expect(b.pieces.filter(p => p.id.includes(':shelf-') || p.id.startsWith('shelf-')).length).toBeGreaterThan(0);
    expect(shelfTops(b, b.pieces.find(p => p.id.includes('shelf-1-1'))!.name)).toHaveLength(4);
  });
});
