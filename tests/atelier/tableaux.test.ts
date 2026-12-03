import { describe, expect, it } from 'vitest';
import { MODELS } from '$lib/atelier/models';
import { aabb, fitToEnvelope, type Solid } from '$lib/atelier/models/kit';

const colors = { main: '#c4502b', accent: '#3a2418' };
const center = (solids: Solid[], id: string) => {
  const s = solids.find(x => x.id === id);
  expect(s, id).toBeDefined();
  return aabb([s!]);
};

describe('credence de la cuisine', () => {
  it('pose des carreaux verticaux mats sur un fond de joint, en nombre selon la largeur et la hauteur', () => {
    const solids = MODELS['tile-panel'].build(1000, 600, 10, { main: '#1f4a3a', accent: '#cfc9bd' });
    const tiles = solids.filter(s => s.id.startsWith('carreau-'));
    expect(tiles.length).toBe(13 * 2);
    expect(tiles.every(t => (t.finish ?? 'matte') === 'matte')).toBe(true);
    const joint = center(solids, 'joint');
    for (const t of tiles) expect(aabb([t]).max[2]).toBeGreaterThan(joint.max[2]);
    const one = aabb([tiles[0]]);
    expect(one.max[1] - one.min[1]).toBeGreaterThan(2 * (one.max[0] - one.min[0]));
  });
});

describe('tableaux des photos', () => {
  it('le portrait peint est une toile dont le visage barbu ressort devant le fond', () => {
    const solids = fitToEnvelope(MODELS['painted-portrait'].build(280, 240, 30, colors), [280, 240, 30]);
    const canvas = center(solids, 'toile'), hair = center(solids, 'cheveux'), beard = center(solids, 'barbe');
    expect(hair.min[1]).toBeGreaterThan(beard.min[1]);
    expect(beard.max[2]).toBeGreaterThan(canvas.max[2]);
  });

  it('le dessin botanique a un cadre, un passe-partout, des tiges et des fleurs devant le papier', () => {
    const solids = MODELS['botanical-print'].build(420, 360, 25, { main: '#4b3d47', accent: '#ece6d6' });
    const ids = solids.map(s => s.id);
    expect(ids).toEqual(expect.arrayContaining(['cadre', 'passe-partout', 'papier']));
    expect(ids.filter(id => id.startsWith('tige-')).length).toBeGreaterThanOrEqual(3);
    expect(ids.filter(id => id.startsWith('fleur-')).length).toBeGreaterThanOrEqual(10);
    const paper = center(solids, 'papier');
    for (const s of solids.filter(x => x.id.startsWith('fleur-'))) expect(aabb([s]).max[2]).toBeGreaterThan(paper.max[2]);
  });

  it('la gravure de la cuisine a son filet et un motif a ecailles sur un bol', () => {
    const ids = MODELS['framed-art'].build(500, 720, 30, { main: '#b07a46', accent: '#efe9dc' }).map(s => s.id);
    expect(ids).toEqual(expect.arrayContaining(['cadre', 'passe-partout', 'gravure', 'filet', 'bol', 'motif']));
    expect(ids.filter(id => id.startsWith('ecaille-')).length).toBeGreaterThanOrEqual(12);
  });
});
