import { describe, expect, it } from 'vitest';
import type { FurnitureItem } from '$lib/models/types';
import { TEMPLATES, resolveParams } from '$lib/atelier/templates';
import { FAMILIES, LIBRARY, entrySize, getEntry, type LibraryEntry } from '$lib/atelier/library/entries';
import { atelierResize, isFurnitureShown, libraryItem, settleOnSurface, type LibraryFields } from '$lib/atelier/library';

type Item = FurnitureItem & LibraryFields;
const item = (over: Partial<Item>): Item => ({ id: 'x', catalogId: 'potted_plant', position: { x: 0, y: 0 }, rotation: 0,
  scale: { x: 1, y: 1, z: 1 }, ...over });

describe('inventaire de la bibliotheque', () => {
  it('a des ids uniques, des familles connues et des blocs atelier valides', () => {
    const ids = LIBRARY.map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of LIBRARY) {
      expect(FAMILIES.map(f => f.id)).toContain(e.family);
      if ('atelier' in e.shape) {
        const t = e.shape.atelier.template!;
        expect(() => resolveParams(TEMPLATES[t.id], t.params)).not.toThrow();
      }
    }
  });

  it('contient le canape mesure et les deux rangements a construire', () => {
    expect(getEntry('canape')?.status).toBe('mesure');
    expect(entrySize(getEntry('canape')!)).toEqual({ width: 186, depth: 90, height: 74 });
    const built = LIBRARY.filter(e => e.family === 'a-construire').map(e => 'atelier' in e.shape && e.shape.atelier.template?.id);
    expect(built).toEqual(expect.arrayContaining(['bookcase', 'wall-shelves']));
  });
});

describe('exemplaire pose depuis la bibliotheque', () => {
  it('copie les cotes d\'un meuble du catalogue et le relie a son entree', () => {
    const entry: LibraryEntry = { id: 'cat', name: 'Canape du catalogue', family: 'assises', status: 'estime',
      shape: { catalogId: 'sofa', width: 186, depth: 90, height: 74, color: '#2b2b2b' } };
    const it0 = libraryItem(entry, 'c1', { x: 10, y: 20 });
    expect(it0).toMatchObject({ id: 'c1', catalogId: 'sofa', width: 186, depth: 90, height: 74, color: '#2b2b2b', atelierLib: 'cat',
      position: { x: 10, y: 20 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });
  });

  it('le canape est un modele detaille dont le bloc porte ses cotes mesurees', () => {
    const it0 = libraryItem(getEntry('canape')!, 'c1', { x: 10, y: 20 });
    expect(it0).toMatchObject({ catalogId: 'atelier', atelierLib: 'canape' });
    expect(it0.atelier?.template?.params).toMatchObject({ shape: 'sofa', width: 1860, depth: 900, height: 740 });
  });

  it('chaque meuble des photos a son modele detaille ; la suspension pend du plafond, le tableau est accroche', () => {
    for (const e of LIBRARY.filter(x => x.family !== 'a-construire')) {
      expect('atelier' in e.shape && e.shape.atelier.template?.id, e.id).toBe('survey-object');
      const shape = 'atelier' in e.shape ? e.shape.atelier.template?.params.shape : undefined;
      expect(shape, e.id).not.toBe('box');
    }
    const elevation = (id: string) => { const e = getEntry(id)!; return 'atelier' in e.shape ? e.shape.atelier.template?.params.elevation : undefined; };
    expect(elevation('suspension-verte')).toBe(2000);
    expect(elevation('tableau-cuisine')).toBe(1500);
  });

  it('les trois tableaux des photos ont chacun leur modele : gravure, dessin botanique, portrait peint pose', () => {
    const shape = (id: string) => { const e = getEntry(id); return e && 'atelier' in e.shape ? e.shape.atelier.template?.params.shape : undefined; };
    expect(shape('tableau-cuisine')).toBe('framed-art');
    expect(shape('tableau-botanique')).toBe('botanical-print');
    expect(shape('portrait-peint')).toBe('painted-portrait');
    expect(getEntry('portrait-peint')?.posable).toBe(true);
    expect(getEntry('tableau-botanique')?.family).toBe('deco');
  });

  it('pose un bloc atelier copie (pas partage) pour un objet releve', () => {
    const entry = LIBRARY.find(e => 'atelier' in e.shape && e.shape.atelier.template?.id === 'survey-object')!;
    const a = libraryItem(entry, 'a', { x: 0, y: 0 }), b = libraryItem(entry, 'b', { x: 0, y: 0 });
    expect(a.catalogId).toBe('atelier');
    expect(a.atelier).not.toBe(b.atelier);
    expect(a.atelier).toEqual(b.atelier);
  });
});

describe('masquage', () => {
  it('un meuble est visible sauf s\'il porte atelierHidden', () => {
    expect(isFurnitureShown(item({}))).toBe(true);
    expect(isFurnitureShown(item({ atelierHidden: true }))).toBe(false);
  });
});

describe('pose sur une surface', () => {
  const table = item({ id: 'table', catalogId: 'coffee_table', position: { x: 100, y: 100 }, width: 110, depth: 65, height: 45 });
  // Bar : plan de travail (counter, dessus a 91) et dessus haut marque surface (bas a 110, epais 4 -> 114).
  const bar = item({ id: 'bar', catalogId: 'counter', position: { x: 300, y: 100 }, rotation: 90, width: 191, depth: 71, height: 91 });
  const barHaut = item({ id: 'haut', catalogId: 'custom-model', position: { x: 284, y: 100 }, rotation: 90, width: 191,
    depth: 40, height: 4, elevation: 110, atelierSurface: true });
  const all = [table, bar, barHaut];

  it('un objet posable lache sur la table prend la hauteur du plateau', () => {
    expect(settleOnSurface(item({ id: 'p', position: { x: 120, y: 90 } }), all)).toEqual({ elevation: 45 });
  });

  it('sur le bar, il prend la plus haute surface sous son centre', () => {
    expect(settleOnSurface(item({ id: 'p', position: { x: 284, y: 150 } }), all)).toEqual({ elevation: 114 });
    expect(settleOnSurface(item({ id: 'p', position: { x: 320, y: 150 } }), all)).toEqual({ elevation: 91 });
  });

  it('respecte la rotation de la surface', () => {
    // Bar tourne de 90 : 191 le long de y, 71 le long de x ; x = 300 + 40 est hors du bar.
    expect(settleOnSurface(item({ id: 'p', position: { x: 340, y: 100 }, elevation: 91 }), all)).toEqual({ elevation: undefined });
  });

  it('hors de toute surface, un objet surélevé redescend au sol ; deja au sol, rien ne change', () => {
    expect(settleOnSurface(item({ id: 'p', position: { x: 0, y: 0 }, elevation: 45 }), all)).toEqual({ elevation: undefined });
    expect(settleOnSurface(item({ id: 'p', position: { x: 0, y: 0 } }), all)).toBeNull();
    expect(settleOnSurface(item({ id: 'p', position: { x: 120, y: 90 }, elevation: 45 }), all)).toBeNull();
  });

  it('ignore les meubles non posables, les surfaces masquees et lui-meme', () => {
    expect(settleOnSurface(item({ id: 'chaise', catalogId: 'dining_chair', position: { x: 100, y: 100 } }), all)).toBeNull();
    expect(settleOnSurface(item({ id: 'p', position: { x: 120, y: 90 } }), [{ ...table, atelierHidden: true }])).toBeNull();
    expect(settleOnSurface({ ...table, id: 'table' }, [table])).toBeNull();
  });

  it('un objet releve posable recoit aussi la hauteur dans son bloc (en mm)', () => {
    const entry = LIBRARY.find(e => e.posable && 'atelier' in e.shape)!;
    const obj = { ...libraryItem(entry, 'o', { x: 120, y: 90 }) };
    const up = settleOnSurface(obj, all)!;
    expect(up.elevation).toBe(45);
    expect(up.atelier?.template?.params.elevation).toBe(450);
  });
});

describe('poignees sur un meuble atelier', () => {
  const shelves = (over: Partial<Item>): Item => item({ id: 's', catalogId: 'custom-model', width: 80, depth: 20, height: 70,
    atelier: { version: 1, template: { id: 'wall-shelves', params: { length: 800, depth: 200 } } }, ...over });

  it('convertit l\'etirement en parametres et remet l\'echelle a 1', () => {
    const up = atelierResize(shelves({ scale: { x: 1.5, y: 1.25, z: 1 } }))!;
    expect(up.atelier!.template!.params).toMatchObject({ length: 1200, depth: 250 });
    expect(up).toMatchObject({ scale: { x: 1, y: 1, z: 1 }, width: 120, depth: 25 });
  });

  it('borne aux limites du gabarit et arrondit au pas', () => {
    const up = atelierResize(shelves({ scale: { x: 4, y: 3, z: 1 } }))!;
    expect(up.atelier!.template!.params).toMatchObject({ length: 2400, depth: 350 });
    expect(up).toMatchObject({ width: 240, depth: 35 });
    const fine = atelierResize(shelves({ scale: { x: 1.0123, y: 1, z: 1 } }))!;
    expect(fine.atelier!.template!.params.length).toBe(810);
  });

  it('ne touche ni un meuble sans gabarit ni un meuble non etire', () => {
    expect(atelierResize(item({ scale: { x: 2, y: 1, z: 1 } }))).toBeNull();
    expect(atelierResize(shelves({}))).toBeNull();
  });
});

// Garde-fou de type : une entree se construit sans champ superflu.
const _typed: LibraryEntry = { id: 't', name: 'T', family: 'deco', status: 'estime', shape: { catalogId: 'wall_art', width: 1, depth: 1, height: 1 } };
void _typed;

describe('champs de bibliotheque dans le projet', async () => {
  const { readProject } = await import('$lib/utils/projectValidation');
  const { applyAgentOps } = await import('$lib/utils/agentOps');
  const { roomProject } = await import('../fixtures/project');
  const fixture = () => {
    const p: any = roomProject();
    p.floors[0].furniture = [{ ...libraryItem(getEntry('canape')!, 'c', { x: 50, y: 50 }), atelierHidden: true }];
    return p;
  };

  it('readProject garde atelierLib et atelierHidden', () => {
    expect(readProject(fixture()).floors[0].furniture[0]).toMatchObject({ atelierLib: 'canape', atelierHidden: true });
  });

  it('le pont peut marquer une surface', () => {
    const { project } = applyAgentOps(fixture(), [{ op: 'update', id: 'c', set: { atelierSurface: true } }]);
    expect(project.floors[0].furniture[0]).toMatchObject({ atelierSurface: true });
  });
});

describe('point de pose du bouton +', async () => {
  const { placementPoint } = await import('$lib/atelier/library');
  it('en 3D, au centre de l\'orbite ; en 2D ou sans orbite, au centre du plan', () => {
    expect(placementPoint('3d', { x: 300, y: 120 }, { x: 0, y: 0 })).toEqual({ x: 300, y: 120 });
    expect(placementPoint('2d', { x: 300, y: 120 }, { x: 5, y: 6 })).toEqual({ x: 5, y: 6 });
    expect(placementPoint('3d', null, { x: 5, y: 6 })).toEqual({ x: 5, y: 6 });
  });
});

describe('apercu du meuble porte a la souris', async () => {
  const { previewItem } = await import('$lib/atelier/library');
  const table = item({ id: 'table', catalogId: 'coffee_table', position: { x: 100, y: 100 }, width: 110, depth: 65, height: 45 });

  it('un meuble du catalogue garde ses cotes et se pose sur la surface visee', () => {
    const entry: LibraryEntry = { id: 'plante-du-catalogue', name: 'Plante', family: 'plantes', status: 'estime',
      shape: { catalogId: 'potted_plant', width: 25, depth: 25, height: 40 } };
    const p = previewItem(entry, { x: 110, y: 95 }, [table]);
    expect(p).toMatchObject({ catalogId: 'potted_plant', width: 25, depth: 25, height: 40, elevation: 45, position: { x: 110, y: 95 } });
  });

  it('un petit objet releve se pose aussi sur la surface visee, hauteur reportee dans son bloc', () => {
    const p = previewItem(getEntry('plante-pot')!, { x: 110, y: 95 }, [table]);
    expect(p).toMatchObject({ catalogId: 'atelier', width: 25, depth: 25, height: 40, elevation: 45 });
    expect(p.atelier?.template?.params.elevation).toBe(450);
  });

  it('un objet releve prend les cotes (cm) et la couleur de son bloc', () => {
    const p = previewItem(getEntry('vase-poisson')!, { x: 0, y: 0 }, [table]);
    expect(p).toMatchObject({ width: 15, depth: 15, height: 25, color: '#d0201b' });
    expect(p.elevation).toBeUndefined();
  });

  it('un rangement a construire prend les cotes par defaut de son gabarit', () => {
    expect(previewItem(getEntry('bibliotheque-a-construire')!, { x: 0, y: 0 }, [])).toMatchObject({ width: 80, depth: 30, height: 200 });
  });
});
