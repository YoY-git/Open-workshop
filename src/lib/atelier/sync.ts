import type { Project } from '$lib/models/types';
import { buildFurniture } from './build';
import { atelierHash } from './hash';
import { TOOL_LABELS } from './joinery';
import { DEFAULT_PROFILE, type AtelierBlock, type AtelierProfile } from './types';

/** Prefixe du nom des definitions de modeles generees par l'atelier. */
export const ATELIER_MODEL_PREFIX = 'atelier:';

const TOOLS = Object.keys(TOOL_LABELS);
const JOINERY = ['screws', 'confirmat', 'dowels', 'pocket'];
const isInt = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;

/** Profil d'atelier du projet (cle racine `atelierProfile`) : chaque cle invalide ou absente prend sa valeur par defaut. */
export function projectProfile(project: Project): AtelierProfile {
  const raw = (project as Project & { atelierProfile?: unknown }).atelierProfile;
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_PROFILE;
  return {
    cutting: r.cutting === 'store' || r.cutting === 'home' ? r.cutting : d.cutting,
    tools: Array.isArray(r.tools) && r.tools.every(t => TOOLS.includes(t as string)) ? [...(r.tools as AtelierProfile['tools'])] : [...d.tools],
    joinery: JOINERY.includes(r.joinery as string) ? (r.joinery as AtelierProfile['joinery']) : d.joinery,
    kerf: isInt(r.kerf, 0, 10) ? (r.kerf as number) : d.kerf,
    minStripWidth: isInt(r.minStripWidth, 0, 1000) ? (r.minStripWidth as number) : d.minStripWidth,
    store: typeof r.store === 'string' && r.store.trim() ? r.store : d.store,
  };
}

export interface AtelierSyncPlan {
  regenerate: { floorId: string; itemId: string; hash: string }[];
  orphanModelIds: string[];
  errors: { itemId: string; message: string }[];
}

type AtelierItem = { id: string; customModelId?: string; atelier?: unknown };

/** Ce qu'il faut regenerer ou supprimer pour que les modeles 3D suivent les blocs atelier ; jamais d'exception. */
export function planAtelierSync(project: Project): AtelierSyncPlan {
  const profile = projectProfile(project);
  const plan: AtelierSyncPlan = { regenerate: [], orphanModelIds: [], errors: [] };
  const defined = new Set((project.customModels ?? []).map(m => m.id));
  const used = new Set<string>();
  for (const floor of project.floors) {
    for (const item of floor.furniture as AtelierItem[]) {
      if (item.customModelId) used.add(item.customModelId);
      if (item.atelier === undefined) continue;
      try {
        const block = item.atelier as AtelierBlock;
        const hash = atelierHash(block);
        // Un meuble dont le modele est a jour a deja ete construit sans erreur : on ne le reconstruit pas a chaque
        // modification du plan (75 meubles detailles = saccades a chaque geste).
        if (block.modelHash === hash && item.customModelId && defined.has(item.customModelId)) continue;
        buildFurniture(block, profile);
        plan.regenerate.push({ floorId: floor.id, itemId: item.id, hash });
      } catch (error) {
        plan.errors.push({ itemId: item.id, message: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  plan.orphanModelIds = (project.customModels ?? []).filter(m => m.name.startsWith(ATELIER_MODEL_PREFIX) && !used.has(m.id)).map(m => m.id);
  return plan;
}

/** Copie du projet ou le meuble pointe vers son modele regenere : dimensions en cm, empreinte a jour. */
export function assignAtelierModel(project: Project, ref: AtelierSyncPlan['regenerate'][number], modelId: string,
  size: { width: number; height: number; depth: number }, mount?: { elevation: number }): Project {
  const next = structuredClone(project);
  assignAtelierModelTo(next, ref, modelId, size, mount);
  return next;
}

/** Comme assignAtelierModel, mais modifie `next` en place (copie de travail de l'appelant, pour un lot de meubles). */
export function assignAtelierModelTo(next: Project, ref: AtelierSyncPlan['regenerate'][number], modelId: string,
  size: { width: number; height: number; depth: number }, mount?: { elevation: number }) {
  const item = next.floors.find(f => f.id === ref.floorId)?.furniture.find(i => i.id === ref.itemId) as
    (Project['floors'][number]['furniture'][number] & { atelier?: AtelierBlock }) | undefined;
  if (!item?.atelier) throw new Error(`Meuble atelier introuvable : ${ref.itemId}`);
  // Le dos reste en place quand la profondeur change : le centre avance de la moitie de l'ecart vers la face avant
  // (+y du plan a rotation 0, tourne de `rotation` degres horaires).
  const oldDepth = (item as { depth?: number }).depth;
  if (typeof oldDepth === 'number' && Number.isFinite(oldDepth) && oldDepth > 0 && oldDepth !== size.depth / 10) {
    const shift = (size.depth / 10 - oldDepth) / 2, a = (item.rotation ?? 0) * Math.PI / 180;
    item.position = { x: item.position.x - shift * Math.sin(a), y: item.position.y + shift * Math.cos(a) };
  }
  Object.assign(item, { catalogId: 'custom-model', customModelId: modelId, width: size.width / 10, height: size.height / 10, depth: size.depth / 10 });
  if (mount) (item as { elevation?: number }).elevation = mount.elevation / 10;
  item.atelier = { ...item.atelier, modelHash: ref.hash };
}
