import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts } from '$lib/atelier/cutting';
import { cutSheetSvg, pieceMarks } from '$lib/atelier/sheetSvg';
import { DEFAULT_PROFILE } from '$lib/atelier/types';

const lines = cutList(buildFurniture({ version: 1, template: { id: 'bookcase', params: {} } }, DEFAULT_PROFILE));
const plan = planCuts(lines, DEFAULT_PROFILE);
const sheet = plan.sheets[0];

describe('plan de coupe SVG', () => {
  it('one rect per placement', () => {
    const svg = cutSheetSvg(sheet);
    expect(svg.match(/<rect class="piece"/g)).toHaveLength(sheet.placements.length);
    expect(svg.match(/<rect class="sheet"/g)).toHaveLength(1);
  });

  it('svg viewBox matches stock size', () => {
    expect(cutSheetSvg(sheet)).toContain(`viewBox="0 0 ${sheet.stock.length} ${sheet.stock.width}"`);
  });

  it('labels contain piece dimensions and marks', () => {
    const marks = pieceMarks(lines);
    const svg = cutSheetSvg(sheet, marks);
    for (const p of sheet.placements) {
      expect(svg).toContain(`${p.length} x ${p.width}`);
      expect(svg).toContain(`>${marks[p.pieceId]}<`);
    }
  });

  it('draws one dashed line between strips', () => {
    expect(cutSheetSvg(sheet).match(/class="strip"/g) ?? []).toHaveLength(sheet.strips.length - 1);
  });

  it('marks are one letter per cut-list line, shared by identical pieces', () => {
    const marks = pieceMarks(lines);
    expect(new Set(Object.values(marks)).size).toBe(lines.length);
    expect(new Set(lines.find(l => l.qty === 4)!.pieceIds.map(id => marks[id])).size).toBe(1);
    expect(marks[lines[0].pieceIds[0]]).toBe('A');
  });

  it('escapes text', () => {
    const svg = cutSheetSvg(sheet, { [sheet.placements[0].pieceId]: '<A&>' });
    expect(svg).toContain('&lt;A&amp;&gt;');
  });
});
