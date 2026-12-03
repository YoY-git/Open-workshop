import { MODULE_KINDS, TEMPLATE_IDS, type AtelierBlock } from './types';

export class AtelierError extends Error {
  constructor(public readonly path: string, reason: string) {
    super(`Meuble atelier invalide : ${path} ${reason}.`);
    this.name = 'AtelierError';
  }
}

/** Nombre maximal de modules d'un meuble (garde-fou contre un bloc qui gelerait l'onglet). */
export const MAX_MODULES = 50;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function params(value: unknown, path: string) {
  if (!isRecord(value)) throw new AtelierError(path, 'doit etre un objet');
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === 'number' ? !Number.isFinite(v) : typeof v !== 'string' && typeof v !== 'boolean') {
      throw new AtelierError(`${path}.${key}`, 'doit etre un nombre, un texte ou un booleen');
    }
  }
}

/** Valide la structure d'un bloc atelier (les bornes des parametres sont controlees par les gabarits). */
export function validateAtelierBlock(value: unknown): AtelierBlock {
  if (!isRecord(value)) throw new AtelierError('atelier', 'doit etre un objet');
  if (value.version !== 1) throw new AtelierError('atelier.version', 'doit valoir 1');
  if (value.template === undefined && value.modules === undefined) throw new AtelierError('atelier', 'doit avoir un gabarit ou des modules');
  if (value.template !== undefined) {
    const t = value.template;
    if (!isRecord(t)) throw new AtelierError('template', 'doit etre un objet');
    if (!(TEMPLATE_IDS as readonly unknown[]).includes(t.id)) throw new AtelierError('template.id', `est inconnu (${String(t.id)})`);
    params(t.params, 'template.params');
  }
  if (value.modules !== undefined) {
    if (!Array.isArray(value.modules)) throw new AtelierError('modules', 'doit etre une liste');
    if (value.modules.length < 1 || value.modules.length > MAX_MODULES) throw new AtelierError('modules', `doit compter de 1 a ${MAX_MODULES} modules`);
    const ids = new Set<string>();
    value.modules.forEach((m, i) => {
      const path = `modules[${i}]`;
      if (!isRecord(m)) throw new AtelierError(path, 'doit etre un objet');
      if (typeof m.id !== 'string' || !m.id.trim() || ids.has(m.id)) throw new AtelierError(`${path}.id`, 'doit etre un identifiant unique');
      ids.add(m.id);
      if (!(MODULE_KINDS as readonly unknown[]).includes(m.kind)) throw new AtelierError(`${path}.kind`, `est inconnu (${String(m.kind)})`);
      if (!Array.isArray(m.at) || m.at.length !== 3 || !m.at.every(Number.isSafeInteger)) {
        throw new AtelierError(`${path}.at`, 'doit etre trois entiers en millimetres');
      }
      params(m.params, `${path}.params`);
    });
  }
  for (const key of ['modelHash', 'name'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'string') throw new AtelierError(key, 'doit etre un texte');
  }
  return value as unknown as AtelierBlock;
}
