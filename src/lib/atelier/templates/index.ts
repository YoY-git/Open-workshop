import type { AtelierProfile, ModuleSpec, ParamValue, TemplateId } from '../types';
import { AtelierError } from '../validate';
import { bookcase } from './bookcase';
import { balconyCabinet } from './balconyCabinet';
import { wallShelves } from './wallShelves';
import { kitchenBar } from './kitchenBar';
import { palletDaybed } from './palletDaybed';
import { surveyObject } from './surveyObject';

export interface ParamDef {
  key: string;
  label: string;
  /** `list` : entiers en mm separes par des virgules (vide = pas de liste), chacun entre `min` et `max`. */
  type: 'number' | 'choice' | 'bool' | 'color' | 'list';
  unit?: 'mm';
  min?: number;
  max?: number;
  step?: number;
  default: ParamValue;
  choices?: { value: string; label: string }[];
}

export interface TemplateDef {
  id: TemplateId;
  name: string;
  params: ParamDef[];
  expand(params: Record<string, ParamValue>, profile: AtelierProfile): ModuleSpec[];
  /** Meuble fixe au mur : hauteur de pose (mm) du point le plus bas. */
  mount?(params: Record<string, ParamValue>): { elevation: number } | null;
  /** Regles qui bornent les parametres (lues au chargement, donc hors du suivi du calcul) : citees par la fiche. */
  rules?: string[];
}

export const TEMPLATES: Record<TemplateId, TemplateDef> = { bookcase, 'balcony-cabinet': balconyCabinet, 'wall-shelves': wallShelves, 'kitchen-bar': kitchenBar, 'pallet-daybed': palletDaybed, 'survey-object': surveyObject };

/** Valeurs d'un parametre `list` deja resolu (chaine vide -> aucune). */
export const listValues = (v: ParamValue): number[] => (typeof v === 'string' && v ? v.split(',').map(Number) : []);

/** Applique les valeurs par defaut et controle les bornes (entiers en mm, choix connus). */
export function resolveParams(def: TemplateDef, raw: Record<string, ParamValue>): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const p of def.params) {
    const v = raw[p.key] ?? p.default;
    const path = `template.params.${p.key}`;
    if (p.type === 'number') {
      if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new AtelierError(path, 'doit etre un entier');
      if ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max)) throw new AtelierError(path, `doit etre entre ${p.min} et ${p.max}`);
    } else if (p.type === 'bool') {
      if (typeof v !== 'boolean') throw new AtelierError(path, 'doit etre vrai ou faux');
    } else if (p.type === 'list') {
      if (typeof v !== 'string') throw new AtelierError(path, 'doit etre une liste de hauteurs en mm');
      const parts = v.split(/[\s,;]+/).filter(Boolean);
      const nums = parts.map(Number);
      if (nums.some(n => !Number.isSafeInteger(n))) throw new AtelierError(path, 'doit etre une liste de nombres entiers en mm separes par des virgules');
      if (nums.some(n => (p.min !== undefined && n < p.min) || (p.max !== undefined && n > p.max))) throw new AtelierError(path, `chaque valeur doit etre entre ${p.min} et ${p.max}`);
      out[p.key] = nums.sort((a, b) => a - b).join(',');
      continue;
    } else if (p.type === 'color') {
      if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) throw new AtelierError(path, 'doit etre une couleur #rrggbb');
    } else if (!p.choices?.some(c => c.value === v)) {
      throw new AtelierError(path, `doit etre l'un de : ${p.choices?.map(c => c.value).join(', ')}`);
    }
    out[p.key] = v;
  }
  return out;
}
