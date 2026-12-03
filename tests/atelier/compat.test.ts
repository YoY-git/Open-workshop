import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// Ordre voulu : build (et ses modules) avant les gabarits, comme dans l'application (imports circulaires).
import { buildFurniture } from '$lib/atelier/build';
import { TEMPLATES, resolveParams } from '$lib/atelier/templates';
import { LIBRARY } from '$lib/atelier/library/entries';
import { libraryItem } from '$lib/atelier/library';
import { atelierHash, MODEL_FORMAT } from '$lib/atelier/hash';
import { planAtelierSync, projectProfile } from '$lib/atelier/sync';
import type { AtelierBlock, TemplateId } from '$lib/atelier/types';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from '../fixtures/project';

/**
 * Garde-fou de compatibilite : les projets des utilisateurs vivent dans leur navigateur, une mise a jour du site doit
 * savoir les rouvrir. `projet-atelier-v1.json` est un plan fige (un meuble par gabarit, une entree de chaque element
 * de la bibliotheque, tels qu'ils etaient enregistres le 2026-12-03). Ne pas le regenerer pour faire passer ce test :
 * si un changement le casse, c'est que les plans existants de vos utilisateurs le seraient aussi (voir docs/publier.md).
 * Ajouter un nouveau gabarit ou une nouvelle entree : `ATELIER_COMPAT_ADD=1 npx vitest run tests/atelier/compat.test.ts`
 * ajoute seulement ce qui manque, sans toucher a l'existant.
 */
const FIXTURE = 'tests/atelier/fixtures/projet-atelier-v1.json';
/** Version de la fabrique des modeles avec laquelle le plan fige a ete enregistre (ses `modelHash`). */
const FIXTURE_FORMAT = 1;
/**
 * Version actuelle attendue : la monter regenere une fois les modeles 3D de tous les utilisateurs a l'ouverture. C'est
 * voulu quand la fabrique des modeles change (docs/publier.md) ; mettre ce nombre a jour en connaissance de cause.
 * 2 (2026-12-03) : GLB plus legers (pieces planes sans normales, finesse des courbes selon la taille).
 */
const EXPECTED_MODEL_FORMAT = 2;
type Item = { id: string; atelier?: AtelierBlock } & Record<string, unknown>;

function candidates(): Item[] {
  const items: Item[] = [];
  let x = 50;
  for (const id of Object.keys(TEMPLATES) as TemplateId[]) {
    const block: AtelierBlock = { version: 1, name: `gabarit ${id}`, template: { id, params: resolveParams(TEMPLATES[id], {}) } };
    items.push({ id: `compat-gabarit-${id}`, catalogId: 'atelier', position: { x, y: 100 }, rotation: 0,
      scale: { x: 1, y: 1, z: 1 }, atelier: block });
    x += 60;
  }
  for (const entry of LIBRARY) items.push(libraryItem(entry, `compat-lib-${entry.id}`, { x: 100, y: 200 }) as unknown as Item);
  for (const item of items) item.atelier!.modelHash = atelierHash(item.atelier!, { format: FIXTURE_FORMAT });
  return items;
}

describe('compatibilite des plans enregistres', () => {
  if (process.env.ATELIER_COMPAT_ADD) {
    it('ajoute au plan fige les gabarits et entrees qui manquent', () => {
      const project = existsSync(FIXTURE) ? JSON.parse(readFileSync(FIXTURE, 'utf-8')) : { ...roomProject(), id: 'compat-v1', name: 'Plan de compatibilite' };
      const furniture: Item[] = project.floors[0].furniture;
      const known = new Set(furniture.map(item => item.id));
      for (const item of candidates()) if (!known.has(item.id)) furniture.push(item);
      writeFileSync(FIXTURE, `${JSON.stringify(project, null, 1)}\n`);
    });
    return;
  }

  const raw = JSON.parse(readFileSync(FIXTURE, 'utf-8'));
  const atelierItems = (raw.floors[0].furniture as Item[]).filter(item => item.atelier);

  it('le plan fige s ouvre comme un import', () => {
    const project = readProject(raw);
    expect(project.floors[0].furniture).toHaveLength(raw.floors[0].furniture.length);
  });

  it('chaque meuble atelier se construit sans erreur', () => {
    const project = readProject(raw);
    expect(planAtelierSync(project).errors).toEqual([]);
    const profile = projectProfile(project);
    for (const item of atelierItems) {
      const size = buildFurniture(item.atelier!, profile).size;
      expect(size.width * size.height * size.depth, item.id).toBeGreaterThan(0);
    }
  });

  it("l empreinte des blocs ne change pas (sinon tous les modeles 3D des utilisateurs seraient regeneres)", () => {
    const changed = atelierItems.filter(item => atelierHash(item.atelier!, { format: FIXTURE_FORMAT }) !== item.atelier!.modelHash).map(item => item.id);
    expect(changed).toEqual([]);
  });

  it('la version de la fabrique des modeles ne change que volontairement (regeneration de tous les modeles)', () => {
    expect(MODEL_FORMAT).toBe(EXPECTED_MODEL_FORMAT);
  });

  it('le plan fige couvre chaque gabarit et chaque entree de la bibliotheque', () => {
    const ids = new Set(atelierItems.map(item => item.id));
    const missing = candidates().map(item => item.id).filter(id => !ids.has(id));
    expect(missing, 'lancer ATELIER_COMPAT_ADD=1 npx vitest run tests/atelier/compat.test.ts').toEqual([]);
  });
});
