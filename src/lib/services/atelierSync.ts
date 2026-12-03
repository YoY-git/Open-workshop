import { get, writable } from 'svelte/store';
import { buildFurniture } from '$lib/atelier/build';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { exportGlb } from '$lib/atelier/glb';
import { ATELIER_MODEL_PREFIX, assignAtelierModelTo, planAtelierSync, projectProfile, type AtelierSyncPlan } from '$lib/atelier/sync';
import type { AtelierBlock, FurnitureBuild } from '$lib/atelier/types';
import type { Project } from '$lib/models/types';
import { afterUndoGroup, applyDerivedProject, currentProject } from '$lib/stores/project';
import { getSnapshots } from '$lib/stores/versionHistory';
import { readProject } from '$lib/utils/projectValidation';
import { attachCustomModelTo, prepareCustomModel, type PreparedCustomModel } from './customModelImport';
import { removeCustomModelsFrom } from './customModels';
import { checkPhotoStorage } from './itemPhotos';

/** Erreurs des meubles atelier du projet ouvert (bloc invalide, parametres impossibles, export rate). */
export const atelierErrors = writable<AtelierSyncPlan['errors']>([]);

/** Delai entre un changement du projet et la synchronisation (les gestes modifient le projet a chaque image). */
const DEBOUNCE_MS = 150;

const itemBlock = (project: Project, ref: AtelierSyncPlan['regenerate'][number]) =>
  (project.floors.find(f => f.id === ref.floorId)?.furniture.find(i => i.id === ref.itemId) as { atelier?: AtelierBlock } | undefined)?.atelier;

/**
 * Tient les modeles 3D des meubles atelier a jour : a chaque changement du projet ouvert, regenere le GLB des meubles
 * dont le bloc a change, supprime les modeles atelier orphelins, et applique le tout comme etat derive (sans etape
 * d'annulation). Une regeneration en cours ignore les changements jusqu'a sa fin, puis replanifie une fois.
 */
export function startAtelierSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let again = false;
  let stopped = false;

  const schedule = () => {
    if (stopped) return;
    if (running) { again = true; return; }
    clearTimeout(timer);
    timer = setTimeout(() => void run(), DEBOUNCE_MS);
  };

  async function run() {
    const project = get(currentProject);
    if (!project) { atelierErrors.set([]); return; }
    const plan = planAtelierSync(project);
    atelierErrors.set(plan.errors);
    if (!plan.regenerate.length && !plan.orphanModelIds.length) return;
    running = true;
    const prepared = new Map<string, { model: PreparedCustomModel; build: FurnitureBuild }>();
    const failures: AtelierSyncPlan['errors'] = [];
    try {
      const profile = projectProfile(project);
      for (const ref of plan.regenerate) {
        if (prepared.has(ref.hash)) continue;
        try {
          const block = itemBlock(project, ref)!;
          const build = buildFurniture(block, profile);
          const bytes = await exportGlb(buildFurnitureGroup(build));
          const model = await prepareCustomModel(new File([bytes], `atelier-${ref.hash}.glb`, { type: 'model/gltf-binary' }));
          prepared.set(ref.hash, { model, build });
        } catch (error) {
          failures.push({ itemId: ref.itemId, message: `Modele 3D non genere : ${error instanceof Error ? error.message : String(error)}` });
        }
      }
      const history = await getSnapshots(project.id).catch(() => []);
      const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
      await afterUndoGroup(() => {
        const current = get(currentProject);
        if (!current || current.id !== project.id) return;
        // Replanifie sur le projet le plus recent : n'applique que les modeles prepares pour son etat actuel.
        const latest = planAtelierSync(current);
        // Une seule copie de travail et un seul controle du stockage pour tout le lot : par meuble, la copie et
        // l'estimation (projet + 10 versions serialises) coutaient ~1 s sur un salon de 16 Mo, soit plusieurs
        // minutes de gel quand tous les modeles se regenerent a l'ouverture (changement de MODEL_FORMAT).
        const next = readProject(current);
        for (const ref of latest.regenerate) {
          const ready = prepared.get(ref.hash);
          if (!ready) { if (!failures.some(f => f.itemId === ref.itemId)) again = true; continue; }
          const block = itemBlock(next, ref)!;
          try {
            const name = ATELIER_MODEL_PREFIX + (block.name ?? block.template?.id ?? 'meuble');
            const attached = attachCustomModelTo(next, ready.model, { name });
            assignAtelierModelTo(next, ref, attached.model.id, ready.build.size, ready.build.mount);
          } catch (error) {
            failures.push({ itemId: ref.itemId, message: `Modele 3D non ajoute : ${error instanceof Error ? error.message : String(error)}` });
          }
        }
        removeCustomModelsFrom(next, planAtelierSync(next).orphanModelIds);
        try {
          checkPhotoStorage(current, next, history, estimate);
        } catch (error) {
          failures.push({ itemId: '*', message: `Modeles 3D non ajoutes : ${error instanceof Error ? error.message : String(error)}` });
          return;
        }
        applyDerivedProject(current, next);
      });
    } catch (error) {
      failures.push({ itemId: '*', message: `Synchronisation atelier : ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      for (const { model } of prepared.values()) model.dispose();
      running = false;
      if (failures.length) atelierErrors.update(errors => [...errors, ...failures]);
      if (again) { again = false; schedule(); }
    }
  }

  const stop = currentProject.subscribe(() => schedule());
  return () => { stopped = true; clearTimeout(timer); stop(); };
}
