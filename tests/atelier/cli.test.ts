import { describe, expect, it } from 'vitest';
import { renderFicheMarkdown } from '$lib/atelier/cli';
import { roomProject } from '../fixtures/project';

function project(items: Record<string, unknown>[]) {
  const p: any = roomProject();
  p.floors[0].furniture = items.map((it, i) => ({ id: `f-${i}`, catalogId: 'atelier', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...it }));
  return p;
}
const bookcase = { version: 1, template: { id: 'bookcase', params: {} } };

describe('fiche en ligne de commande', () => {
  it('markdown lists 762 x 290 x 18 qty 4 for default bookcase', () => {
    const { markdown, errors } = renderFicheMarkdown(project([{ atelier: bookcase }]));
    expect(errors).toEqual([]);
    expect(markdown).toMatch(/\|\s*C\s*\|[^\n]*\|\s*762\s*\|\s*290\s*\|\s*18\s*\|\s*4\s*\|/);
    expect(markdown).toContain('80 x 30,3 x 200 cm');
    expect(markdown).toMatch(/16 x Taquets/);
    expect(markdown).toMatch(/Total estime : 109,74/);
  });

  it('invalid block -> errors not empty', () => {
    const { errors, markdown } = renderFicheMarkdown(project([{ atelier: { version: 1, template: { id: 'nope', params: {} } } }, { atelier: bookcase }]));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/f-0/);
    expect(markdown).toContain('762');
  });

  it('itemId selects one item and an unknown id is an error', () => {
    const p = project([{ atelier: bookcase }, { atelier: { version: 1, template: { id: 'bookcase', params: { width: 1200, columns: 3 } } } }]);
    const one = renderFicheMarkdown(p, 'f-1');
    expect(one.markdown).toContain('120 x 30,3 x 200 cm');
    expect(one.markdown).not.toContain('80 x 30,3 x 200 cm');
    expect(renderFicheMarkdown(p, 'nope').errors).toEqual([expect.stringMatching(/nope/)]);
  });

  it('a plan without atelier furniture says so', () => {
    expect(renderFicheMarkdown(project([])).markdown).toMatch(/Aucun meuble atelier/);
  });

  it('markdown lists the pallet as reclaimed and not in the cut table', () => {
    const { markdown, errors } = renderFicheMarkdown(project([{ atelier: { version: 1, template: { id: 'balcony-cabinet', params: {} } } }]));
    expect(errors).toEqual([]);
    const section = (title: string) => markdown.split(`### ${title}`)[1].split('\n### ')[0];
    expect(section('Pieces de reemploi et articles')).toMatch(/1 x Palette EUR[^\n]*a recuperer/);
    expect(section('Pieces de reemploi et articles')).toMatch(/4 x [^\n]*(Pied|pied)[^\n]*weldom/);
    expect(section('Debit (mm)')).not.toMatch(/palette|Bois de palette/i);
  });

  it('markdown flags an unverified rule', () => {
    const bar = renderFicheMarkdown(project([{ atelier: { version: 1, template: { id: 'kitchen-bar', params: { overhang: 300, overhangSide: 'right' } } } }])).markdown;
    expect(bar).toMatch(/### Regles utilisees/);
    expect(bar).toMatch(/Debord sans support[^\n]*250 mm[^\n]*valeur prudente, a verifier/);
    expect(bar).toMatch(/Hauteur de plan de travail[^\n]*900 mm/);
    const shelves = renderFicheMarkdown(project([{ atelier: { version: 1, template: { id: 'wall-shelves', params: {} } } }])).markdown;
    expect(shelves).toMatch(/Entraxe maximal des equerres[^\n]*600 mm(?![^\n]*a verifier)/);
    expect(renderFicheMarkdown(project([{ atelier: bookcase }])).markdown).not.toMatch(/Regles utilisees/);
  });
});

describe('pieces-articles vendues par lot', () => {
  it('lists pads by the piece, not as lots', async () => {
    const { articleLines } = await import('$lib/atelier/fiche');
    const { buildFurniture } = await import('$lib/atelier/build');
    const { DEFAULT_PROFILE } = await import('$lib/atelier/types');
    const pads = articleLines(buildFurniture({ version: 1, template: { id: 'pallet-daybed', params: {} } }, DEFAULT_PROFILE)).find(a => a.ref === 'pad-pp-nail-d37-91852123');
    expect(pads?.qty).toBe(4);
    expect(pads?.label).not.toMatch(/lot de/);
  });
});
