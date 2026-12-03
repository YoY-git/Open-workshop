import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildFurniture } from '$lib/atelier/build';
import { cutList, planCuts } from '$lib/atelier/cutting';
import { articleLines } from '$lib/atelier/fiche';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { shoppingList } from '$lib/atelier/shopping';
import { TEMPLATES } from '$lib/atelier/templates';
import { DEFAULT_PROFILE, type AtelierBlock, type ParamValue } from '$lib/atelier/types';
import { MODELS } from '$lib/atelier/models';
import { LIBRARY } from '$lib/atelier/library/entries';
import { AtelierError } from '$lib/atelier/validate';

const block = (params: Record<string, ParamValue> = {}): AtelierBlock => ({ version: 1, template: { id: 'survey-object', params } });

describe('objet releve', () => {
  it('is a single box that is neither cut nor bought', () => {
    const build = buildFurniture(block(), DEFAULT_PROFILE);
    expect(build.pieces).toHaveLength(1);
    expect(build.size).toEqual({ width: 800, height: 600, depth: 100 });
    expect(cutList(build)).toEqual([]);
    const plan = planCuts(cutList(build), DEFAULT_PROFILE);
    expect(shoppingList(build, plan, DEFAULT_PROFILE)).toEqual([]);
    expect(articleLines(build)).toEqual([]);
    expect(build.hardware).toEqual([]);
  });

  it('is mounted at its elevation', () => {
    expect(TEMPLATES['survey-object'].mount!({})).toEqual({ elevation: 150 });
    expect(TEMPLATES['survey-object'].mount!({ elevation: 900 })).toEqual({ elevation: 900 });
  });

  it('refuses a colour that is not #rrggbb', () => {
    expect(() => buildFurniture(block({ color: 'rouge' }), DEFAULT_PROFILE)).toThrow(AtelierError);
  });

  it('paints the box with its colour', () => {
    const group = buildFurnitureGroup(buildFurniture(block({ color: '#aabbcc' }), DEFAULT_PROFILE));
    const mesh = group.getObjectByName('body:body') as THREE.Mesh;
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('aabbcc');
  });
});

describe('modeles detailles des objets releves', () => {
  const dims = { width: 400, height: 1050, depth: 350 };
  const SHAPES = Object.keys(MODELS);

  it('gardent les anciennes formes et en ajoutent pour chaque meuble des photos', () => {
    expect(SHAPES).toEqual(expect.arrayContaining(['stool', 'guitar', 'speaker-stand', 'rack', 'draped-table', 'lava-lamp',
      'sofa', 'rattan-armchair', 'electric-guitar', 'avocado-tree', 'pendant-globe', 'fish-pitcher', 'kettle', 'pedal-bin']));
    const choices = TEMPLATES['survey-object'].params.find(p => p.key === 'shape')!.choices!.map(c => c.value);
    expect(choices).toEqual(['box', ...SHAPES]);
  });

  it.each(SHAPES)('%s remplit exactement son enveloppe, n\'est ni debite ni achete', (shape) => {
    const build = buildFurniture(block({ ...dims, shape }), DEFAULT_PROFILE);
    expect(build.pieces.length).toBeGreaterThanOrEqual(1);
    expect(build.size.width).toBeCloseTo(dims.width, 3);
    expect(build.size.height).toBeCloseTo(dims.height, 3);
    expect(build.size.depth).toBeCloseTo(dims.depth, 3);
    for (const p of build.pieces) {
      expect(p.form).toBeDefined();
      expect(p.box.x).toBeGreaterThanOrEqual(-1e-6);
      expect(p.box.y).toBeGreaterThanOrEqual(-1e-6);
      expect(p.box.z).toBeGreaterThanOrEqual(-1e-6);
      expect(p.box.x + p.box.dx).toBeLessThanOrEqual(dims.width + 1e-6);
      expect(p.box.y + p.box.dy).toBeLessThanOrEqual(dims.height + 1e-6);
      expect(p.box.z + p.box.dz).toBeLessThanOrEqual(dims.depth + 1e-6);
    }
    expect(cutList(build)).toEqual([]);
    expect(build.hardware).toEqual([]);
  });

  it('sont identiques d\'une generation a l\'autre (hasard deterministe des plantes)', () => {
    const a = buildFurniture(block({ ...dims, shape: 'dracaena' }), DEFAULT_PROFILE);
    const b = buildFurniture(block({ ...dims, shape: 'dracaena' }), DEFAULT_PROFILE);
    expect(a).toEqual(b);
  });

  it('prennent la couleur principale et la couleur secondaire', () => {
    const build = buildFurniture(block({ ...dims, shape: 'guitar', color: '#d9a75b', accent: '#222222' }), DEFAULT_PROFILE);
    const colors = new Set(build.pieces.map(p => p.color));
    expect(colors.has('#d9a75b')).toBe(true);
    expect(colors.has('#222222')).toBe(true);
    expect(colors.size).toBeGreaterThan(4);
  });

  it('le tabouret a une assise en haut et quatre pieds au sol', () => {
    const build = buildFurniture(block({ ...dims, shape: 'stool' }), DEFAULT_PROFILE);
    const seat = build.pieces.find(p => p.id === 'model:assise')!;
    expect(seat.box.y + seat.box.dy).toBeCloseTo(dims.height, 3);
    expect(build.pieces.filter(p => /pied-/.test(p.id))).toHaveLength(4);
  });

  it('la nappe tombe sans toucher le sol, les pieds y vont', () => {
    const build = buildFurniture(block({ ...dims, shape: 'draped-table', color: '#e8b10f', accent: '#6b4a2b' }), DEFAULT_PROFILE);
    const cloth = build.pieces.filter(p => p.color === '#e8b10f'), legs = build.pieces.filter(p => p.color === '#6b4a2b');
    expect(Math.min(...cloth.map(p => p.box.y))).toBeGreaterThan(0);
    expect(legs).toHaveLength(4);
    expect(legs.every(p => Math.abs(p.box.y) < 1e-6)).toBe(true);
  });

  it('la lampe a lave et la suspension ont du verre translucide', () => {
    for (const shape of ['lava-lamp', 'pendant-globe']) {
      const build = buildFurniture(block({ width: 250, height: 1030, depth: 250, shape }), DEFAULT_PROFILE);
      expect(build.pieces.some(p => p.finish === 'tinted' || p.finish === 'glass')).toBe(true);
    }
  });

  it('s\'etirent avec leurs cotes (poignees du plan)', () => {
    const narrow = buildFurniture(block({ width: 1860, height: 740, depth: 900, shape: 'sofa' }), DEFAULT_PROFILE);
    const wide = buildFurniture(block({ width: 2400, height: 740, depth: 900, shape: 'sofa' }), DEFAULT_PROFILE);
    expect(wide.size.width).toBeCloseTo(2400, 3);
    expect(narrow.size.width).toBeCloseTo(1860, 3);
  });

  it('une forme inconnue est refusee, une couleur mal ecrite aussi', () => {
    expect(() => buildFurniture(block({ shape: 'piano' }), DEFAULT_PROFILE)).toThrow(AtelierError);
    expect(() => buildFurniture(block({ shape: 'kettle', accent: 'noir' }), DEFAULT_PROFILE)).toThrow(AtelierError);
  });

  it('la boite reste la forme par defaut', () => {
    expect(buildFurniture(block(), DEFAULT_PROFILE).pieces).toHaveLength(1);
  });

  it('chaque meuble de la bibliotheque se construit et se dessine', () => {
    for (const entry of LIBRARY) {
      if (!('atelier' in entry.shape)) continue;
      const build = buildFurniture(entry.shape.atelier, DEFAULT_PROFILE);
      const group = buildFurnitureGroup(build);
      expect(group.children).toHaveLength(build.pieces.length);
    }
  });
});
