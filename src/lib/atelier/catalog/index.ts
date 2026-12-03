import materials from './materials.json';
import hardware from './hardware.json';
import stock from './stock.json';
import rules from './rules.json';
import type { HardwareId, MaterialId } from '../types';

export interface Material {
  id: MaterialId; name: string; kind: 'panel' | 'board' | 'batten' | 'metal' | 'synthetic'; thickness: number; color: string; outdoor: boolean;
  /** Tasseau : largeur de la section (mm), l'epaisseur etant `thickness`. */
  width?: number;
  /** Bois traite autoclave : pas de lasure. */
  treated?: boolean;
}
interface Sourced { store: string; source: string; date: string; verified: boolean; price?: number }
export interface Hardware extends Sourced { id: HardwareId; /** Reference generique dont celle-ci est la declinaison magasin. */ baseId?: HardwareId; name: string; category: string; dims: Record<string, number>; packQty?: number }
export interface StockFormat extends Sourced {
  id: string; materialId: MaterialId; length: number; width: number; thickness: number; kind: 'sheet' | 'linear';
  /** Vendu par lot : nombre de barres ou panneaux par lot (`price` reste le prix d'une unite). */
  packQty?: number;
  /** Prix du lot. */
  packPrice?: number;
}

const MATERIALS = materials as Material[];
const HARDWARE = hardware as Hardware[];
const STOCK = stock as StockFormat[];

export interface Rule { value: number; unit: string; source: string; date: string; verified: boolean; note?: string }
type RulesFile = Record<string, unknown> & {
  hingesPerDoorHeight: { thresholds: { maxHeight: number; hinges: number }[]; source: string; date: string; verified: boolean; note?: string };
  palletEur: { length: number; width: number; height: number; source: string; date: string; verified: boolean; note?: string };
};
const RULES = rules as unknown as RulesFile;

// Regles lues pendant `trackRules` (calcul synchrone d'un meuble) : la fiche les cite.
let tracked: Set<string> | null = null;
const use = (key: string) => { tracked?.add(key); };

/** Execute `fn` en notant les regles lues (getRule, getHingeRule, getPalletRule), dans l'ordre de premiere lecture. */
export function trackRules<T>(fn: () => T): { result: T; rules: string[] } {
  const outer = tracked, mine = new Set<string>();
  tracked = mine;
  try { return { result: fn(), rules: [...mine] }; }
  finally { tracked = outer; for (const k of mine) outer?.add(k); }
}

/** Regle chiffree sourcee (rules.json) ; jette si la cle est inconnue ou non scalaire. */
export function getRule(key: string): Rule {
  const r = RULES[key] as Partial<Rule> | undefined;
  if (!r || typeof r.value !== 'number') throw new Error(`Regle inconnue : ${key}`);
  use(key);
  return r as Rule;
}
/** Nombre de charnieres selon la hauteur de porte (seuils croissants, graphique Blum). */
export const getHingeRule = () => { use('hingesPerDoorHeight'); return RULES.hingesPerDoorHeight; };
/** Palette EUR / EPAL : dimensions hors tout (verifiees) et detail (sources tierces). */
export const getPalletRule = () => { use('palletEur'); return RULES.palletEur; };

/** Valeur lisible et provenance d'une regle, pour la fiche (sans la noter comme lue). */
export function describeRule(key: string): { value: string; source: string; date: string; verified: boolean } {
  const r = RULES[key] as { value?: unknown; unit?: string; source: string; date: string; verified: boolean } | undefined;
  if (!r) throw new Error(`Regle inconnue : ${key}`);
  let value: string;
  if (key === 'hingesPerDoorHeight') value = RULES.hingesPerDoorHeight.thresholds.map(t => `${t.hinges} jusqu'a ${t.maxHeight} mm`).join(', ');
  else if (key === 'palletEur') value = `${RULES.palletEur.length} x ${RULES.palletEur.width} x ${RULES.palletEur.height} mm`;
  else value = typeof r.value === 'number' ? `${r.value} ${r.unit ?? ''}`.trim() : String(r.value);
  return { value, source: r.source, date: r.date, verified: r.verified };
}

/** Article retenu par defaut pour chaque role (collecte Weldom du 2026-11-25). */
export const DEFAULTS = {
  hinge: 'hinge-35-full-95-lot6-70871024',
  hingeBit: 'bit-hinge-cup-35-9155074',
  anchorConcrete: 'anchor-nylon-8x40-fischer-18-5590950',
  anchorBrick: 'anchor-duopower-8x65-screw-kit4-5590963',
  anchorPlaster: 'anchor-plasterboard-hf-10x37-lot10-91255934',
  screwOutdoor: 'screw-a2-4x40-pz-15-91182223',
  screwAnchor: 'screw-a2-5x50-pz-12-91182257',
  foot: 'foot-cime-alu-chrome-120-140-69155002',
  barLeg: 'foot-worktop-leg-steel-700-1100-95099048',
  finish: 'finish-syntilor-thp-lasure-1l-9162693',
  pallet: 'pallet-eur',
  // Lit-abri (collecte Weldom du 2026-11-25)
  frameBracket: 'bracket-galva-40x40x20-358746',
  frameScrew: 'screw-a2-4x30-pz-box200-91182199',
  pad: 'pad-pp-nail-d37-91852123',
  tarpWasher: 'washer-inox-large-4-s60-1097805',
  bungee: 'bungee-steel-hook-d8-600-5617339',
} as const;

export const allMaterials = (): readonly Material[] => MATERIALS;
export const allHardware = (): readonly Hardware[] => HARDWARE;
export const allStock = (): readonly StockFormat[] => STOCK;

export function getMaterial(id: MaterialId): Material {
  const found = MATERIALS.find(m => m.id === id);
  if (!found) throw new Error(`Materiau inconnu : ${id}`);
  return found;
}

export function getHardware(id: HardwareId): Hardware {
  const found = HARDWARE.find(h => h.id === id);
  if (!found) throw new Error(`Quincaillerie inconnue : ${id}`);
  return found;
}

export const stockFor = (materialId: MaterialId): StockFormat[] => STOCK.filter(s => s.materialId === materialId);

/** Declinaison de la reference dans le magasin prefere, sinon la reference generique. */
export function hardwareFor(id: HardwareId, store: string): Hardware {
  return HARDWARE.find(h => h.baseId === id && h.store === store) ?? getHardware(id);
}
