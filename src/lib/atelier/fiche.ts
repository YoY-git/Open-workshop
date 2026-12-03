import { buildFurniture } from './build';
import { describeRule, getHardware, getMaterial } from './catalog';
import { cutList, planCuts } from './cutting';
import { pieceMarks } from './sheetSvg';
import { shoppingList } from './shopping';
import { TEMPLATES } from './templates';
import type { AtelierBlock, AtelierProfile, FurnitureBuild } from './types';

/** Libelles des regles chiffrees de catalog/rules.json. */
export const RULE_LABELS: Record<string, string> = {
  shelfBracketMaxSpacing: 'Entraxe maximal des equerres',
  shelfBracketEdge: 'Retrait des equerres aux extremites',
  worktopOverhangUnsupported: 'Debord sans support du plan de travail',
  barHeight: 'Hauteur de bar',
  barKneeOverhang: 'Debord pour les genoux au bar',
  kitchenCounterHeight: 'Hauteur de plan de travail',
  baseCabinetDepth: 'Profondeur de meuble bas',
  toeKickHeight: 'Hauteur de plinthe de cuisine',
  hingesPerDoorHeight: 'Charnieres selon la hauteur de porte',
  palletEur: 'Palette EUR (hors tout)',
};

/** Regles citees par la fiche : libelle, valeur, provenance, et mention si la valeur n'est pas verifiee. */
export function ruleLines(build: FurnitureBuild) {
  return (build.rules ?? []).map(key => {
    const r = describeRule(key);
    return { key, label: RULE_LABELS[key] ?? key, ...r, text: `${RULE_LABELS[key] ?? key} : ${r.value} (source : ${r.source}, ${r.date})${r.verified ? '' : ' ; valeur prudente, a verifier'}` };
  });
}

/** Pieces non decoupees portant un article du catalogue (palette, equerres, pieds) : quantite et provenance. */
export function articleLines(build: FurnitureBuild) {
  const lines = new Map<string, { ref: string; label: string; qty: number; origin: string }>();
  for (const p of build.pieces) {
    if ((p.supply ?? 'cut') === 'cut' || !p.ref) continue;
    const line = lines.get(p.ref);
    if (line) { line.qty++; continue; }
    const h = getHardware(p.ref);
    // Quantite a la piece : le conditionnement (lot) est dans les achats.
    lines.set(p.ref, { ref: p.ref, label: h.name.replace(/\s*\(lot de \d+\)/, ''), qty: 1, origin: p.supply === 'reclaimed' ? 'a recuperer' : h.store });
  }
  return [...lines.values()];
}

export const PHASE_LABELS = { prepare: 'Preparation', structure: 'Structure', close: 'Fermeture', fit: 'Equipement' } as const;

/** Tout ce qu'affiche une fiche de fabrication (panneau, impression, ligne de commande). */
export function ficheData(block: AtelierBlock, profile: AtelierProfile) {
  const build = buildFurniture(block, profile);
  const lines = cutList(build);
  const plan = planCuts(lines, profile);
  const marks = pieceMarks(lines);
  const purchases = shoppingList(build, plan, profile);
  const total = purchases.reduce((s, l) => s + (l.unitPrice ?? 0) * l.qty, 0);
  const title = block.name ?? (block.template ? TEMPLATES[block.template.id].name : 'Meuble');
  /** Designations distinctes des pieces d'une ligne de debit (ex. Montant gauche / Montant droit). */
  const lineName = (ids: string[]) => [...new Set(ids.map(id => build.pieces.find(p => p.id === id)?.name ?? id))].join(' / ');
  return { build, lines, plan, marks, purchases, total, articles: articleLines(build), rules: ruleLines(build), unpriced: purchases.some(l => l.unitPrice === undefined), title, lineName };
}

export const materialName = (id: string) => { try { return getMaterial(id).name; } catch { return id; } };
export const cm = (mm: number) => (mm / 10).toLocaleString('fr-FR');
export const euro = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
