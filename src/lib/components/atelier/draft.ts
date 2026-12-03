import { writable } from 'svelte/store';
import { resolveParams, TEMPLATES } from '$lib/atelier/templates';
import { TEMPLATE_IDS, type ParamValue, type TemplateId } from '$lib/atelier/types';
import { validateAtelierBlock } from '$lib/atelier/validate';

export const templateDefaults = (id: TemplateId) =>
  Object.fromEntries(TEMPLATES[id].params.map(p => [p.key, p.default])) as Record<string, ParamValue>;

/** Identifiant de gabarit connu, sinon la bibliotheque (un brouillon ou un bloc ne doit jamais planter le panneau). */
export const knownTemplateId = (id: unknown): TemplateId =>
  (TEMPLATE_IDS as readonly unknown[]).includes(id) ? id as TemplateId : 'bookcase';

/** Gabarit et parametres d'un bloc atelier editable dans le panneau, ou null (bloc invalide, sans gabarit, gabarit inconnu).
 *  Les valeurs hors bornes sont gardees telles quelles pour que l'erreur s'affiche au lieu d'etre masquee. */
export function editableTemplate(atelier: unknown): { templateId: TemplateId; values: Record<string, ParamValue> } | null {
  let block;
  try { block = validateAtelierBlock(atelier); } catch { return null; }
  if (!block.template) return null;
  const { id, params } = block.template;
  try { return { templateId: id, values: resolveParams(TEMPLATES[id], params) }; }
  catch { return { templateId: id, values: { ...templateDefaults(id), ...params } }; }
}

/** JSON a cles triees. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

/** Cle du formulaire charge : change quand le meuble selectionne change OU quand son gabarit est modifie (par Claude). */
export function draftKey(itemId: string, atelier: unknown): string {
  const t = atelier && typeof atelier === 'object' ? (atelier as { template?: unknown }).template : undefined;
  return `${itemId}|${stable(t)}`;
}

/** Brouillon du panneau Atelier : survit au demontage de la barre laterale (bascule 2D / 3D). */
export const atelierDraft = writable<{ templateId: TemplateId; values: Record<string, ParamValue>; explode: number; loadedFor: string | null }>({
  templateId: 'bookcase', values: templateDefaults('bookcase'), explode: 0, loadedFor: null,
});
