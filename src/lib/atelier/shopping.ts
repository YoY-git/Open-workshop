import { getMaterial, hardwareFor, type StockFormat } from './catalog';
import type { CutPlan } from './cutting';
import { DEFAULT_PROFILE, type AtelierProfile, type FurnitureBuild } from './types';

export interface ShoppingLine {
  kind: 'stock' | 'hardware';
  /** Reference du catalogue achetee (declinaison magasin le cas echeant). */
  ref: string;
  label: string;
  /** Quantite a acheter : panneaux, barres ou lots. */
  qty: number;
  /** Quincaillerie : nombre d'unites necessaires (vis, taquets...). */
  units?: number;
  unitPrice?: number;
  verified: boolean;
  store: string;
  source: string;
}

const stockLabel = (s: StockFormat) => {
  let name: string;
  try { name = getMaterial(s.materialId).name; } catch { name = s.materialId; }
  return `${name} ${s.length} x ${s.width} mm`;
};

export function shoppingList(build: FurnitureBuild, plan: CutPlan, profile: AtelierProfile = DEFAULT_PROFILE): ShoppingLine[] {
  const out: ShoppingLine[] = [];
  const counts = new Map<string, { stock: StockFormat; n: number }>();
  for (const stock of [...plan.sheets, ...plan.linear].map(l => l.stock)) {
    const c = counts.get(stock.id);
    if (c) c.n++;
    else counts.set(stock.id, { stock, n: 1 });
  }
  for (const { stock, n } of counts.values()) {
    const base = { kind: 'stock' as const, ref: stock.id, verified: stock.verified, store: stock.store, source: stock.source };
    if (stock.packQty) {
      // Vendu par lot : on achete des lots entiers.
      const unitPrice = stock.packPrice ?? (stock.price === undefined ? undefined : Math.round(stock.price * stock.packQty * 100) / 100);
      out.push({ ...base, label: `${stockLabel(stock)} (lot de ${stock.packQty})`, qty: Math.ceil(n / stock.packQty), units: n, unitPrice });
    } else out.push({ ...base, label: stockLabel(stock), qty: n, unitPrice: stock.price });
  }
  const units = new Map<string, number>();
  for (const h of build.hardware) units.set(h.ref, (units.get(h.ref) ?? 0) + h.qty);
  // Pieces achetees ou de reemploi portant un article : une unite par piece.
  for (const p of build.pieces) if (p.ref && (p.supply ?? 'cut') !== 'cut') units.set(p.ref, (units.get(p.ref) ?? 0) + 1);
  for (const [ref, n] of units) {
    const hw = hardwareFor(ref, profile.store);
    const qty = hw.category === 'glue' ? 1 : Math.ceil(n / (hw.packQty ?? 1));
    out.push({ kind: 'hardware', ref: hw.id, label: hw.name, qty, units: n, unitPrice: hw.price, verified: hw.verified, store: hw.store, source: hw.source });
  }
  return out;
}
