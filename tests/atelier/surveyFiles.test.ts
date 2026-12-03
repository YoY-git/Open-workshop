import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listSurveyPieces, surveyPath } from '$lib/server/surveyFiles';

describe('dossier releves', () => {
  const root = join(tmpdir(), 'releves-root');

  it('resolves the draft and the photos of a piece', () => {
    expect(surveyPath(root, 'salon')!.replace(/\\/g, '/')).toMatch(/salon\/brouillon\.json$/);
    expect(surveyPath(root, 'salon', 'vues/mur-nord.jpg')!.replace(/\\/g, '/')).toMatch(/salon\/vues\/mur-nord\.jpg$/);
  });

  it('refuses anything outside a piece folder', () => {
    for (const [piece, file] of [['../x', undefined], ['Salon', undefined], ['salon', 'vues/../a.jpg'], ['salon', 'vues/a.gif'], ['salon', 'a.jpg'], ['salon', 'vues/sous/a.jpg']] as const) {
      expect(surveyPath(root, piece, file)).toBeNull();
    }
  });

  it('lists only folders that have a draft', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'releves-'));
    mkdirSync(join(dir, 'a')); writeFileSync(join(dir, 'a', 'brouillon.json'), '{}');
    mkdirSync(join(dir, 'b'));
    expect(await listSurveyPieces(dir)).toEqual(['a']);
  });
});
