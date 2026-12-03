import { allMaterials, allStock, type StockFormat } from './catalog';
import { pieceCutSize, type AtelierProfile, type FurnitureBuild, type MaterialId, type Piece } from './types';

export interface CutLine { material: MaterialId; length: number; width: number; thickness: number; qty: number; grain: Piece['grain']; pieceIds: string[] }
/** Piece posee sur un panneau : x le long de la longueur du panneau, y le long de sa largeur. */
export interface Placement { pieceId: string; x: number; y: number; length: number; width: number; rotated: boolean }
/** `strips` : hauteurs des bandes refendues, de y = 0 vers le bas, separees d'un trait de scie. */
export interface SheetLayout { stock: StockFormat; placements: Placement[]; strips: number[] }
export interface BarLayout { stock: StockFormat; cuts: { pieceId: string; offset: number; length: number }[] }
export interface CutPlan { sheets: SheetLayout[]; linear: BarLayout[]; oversize: CutLine[]; wasteRatio: number; warnings: string[] }

/** Regroupe les pieces de memes cotes, materiau et fil ; tri par materiau puis surface decroissante. */
export function cutList(build: FurnitureBuild): CutLine[] {
  const lines = new Map<string, CutLine>();
  for (const piece of build.pieces) {
    if ((piece.supply ?? 'cut') !== 'cut') continue;
    const { length, width, thickness } = pieceCutSize(piece);
    const key = `${piece.material}|${length}|${width}|${thickness}|${piece.grain}`;
    const line = lines.get(key);
    if (line) { line.qty++; line.pieceIds.push(piece.id); }
    else lines.set(key, { material: piece.material, length, width, thickness, qty: 1, grain: piece.grain, pieceIds: [piece.id] });
  }
  return [...lines.values()].sort((a, b) => a.material.localeCompare(b.material) || b.length * b.width - a.length * a.width || b.length - a.length || b.width - a.width);
}

interface Item { pieceId: string; length: number; width: number; grain: Piece['grain']; line: CutLine }
interface Packed<L> { layouts: L[]; misfit: Item[] }

const byLargest = (a: Item, b: Item) => b.width - a.width || b.length - a.length || a.pieceId.localeCompare(b.pieceId);

/** Bandes refendues sur toute la longueur du panneau, puis tronconnage dans la bande (premier ajustement). */
function packSheets(items: Item[], stock: StockFormat, profile: AtelierProfile): Packed<SheetLayout> {
  const { kerf, minStripWidth } = profile;
  const sheets: (SheetLayout & { usedX: number[] })[] = [];
  const misfit: Item[] = [];
  // Reste d'une bande sous la piece : nul, ou assez large pour etre coupe en magasin (le magasin refend a la largeur de
  // la bande : une piece plus etroite, meme de 1 mm, sortirait trop large).
  const stripOk = (h: number, w: number) => profile.cutting === 'home' || w === h || h - w - kerf >= minStripWidth;
  for (const item of [...items].sort(byLargest)) {
    const orientations = [{ lx: item.length, wy: item.width, rotated: false }];
    if (item.grain === 'free' && item.length !== item.width) orientations.push({ lx: item.width, wy: item.length, rotated: true });
    const usable = orientations.filter(o => o.lx <= stock.length && o.wy <= stock.width);
    if (!usable.length) { misfit.push(item); continue; }
    const put = (sheet: (typeof sheets)[number], k: number, o: (typeof usable)[number]) => {
      const x = sheet.usedX[k] === 0 ? 0 : sheet.usedX[k] + kerf;
      const y = sheet.strips.slice(0, k).reduce((s, h) => s + h + kerf, 0);
      sheet.placements.push({ pieceId: item.pieceId, x, y, length: o.lx, width: o.wy, rotated: o.rotated });
      sheet.usedX[k] = x + o.lx;
    };
    const inStrip = () => {
      for (const sheet of sheets) for (let k = 0; k < sheet.strips.length; k++) for (const o of usable) {
        const x = sheet.usedX[k] === 0 ? 0 : sheet.usedX[k] + kerf;
        if (o.wy <= sheet.strips[k] && x + o.lx <= stock.length && stripOk(sheet.strips[k], o.wy)) { put(sheet, k, o); return true; }
      }
      return false;
    };
    const newStrip = () => {
      for (const sheet of sheets) for (const o of usable) {
        const y = sheet.strips.reduce((s, h) => s + h + kerf, 0);
        if (y + o.wy <= stock.width) { sheet.strips.push(o.wy); sheet.usedX.push(0); put(sheet, sheet.strips.length - 1, o); return true; }
      }
      return false;
    };
    if (inStrip() || newStrip()) continue;
    const sheet = { stock, placements: [], strips: [usable[0].wy], usedX: [0] };
    sheets.push(sheet);
    put(sheet, 0, usable[0]);
  }
  return { layouts: sheets.map(({ stock, placements, strips }) => ({ stock, placements, strips })), misfit };
}

/** Premier ajustement decroissant sur barres du commerce, trait de scie entre coupes. */
function packBars(items: Item[], stock: StockFormat, profile: AtelierProfile): Packed<BarLayout> {
  const bars: (BarLayout & { used: number })[] = [];
  const misfit: Item[] = [];
  for (const item of [...items].sort((a, b) => b.length - a.length || a.pieceId.localeCompare(b.pieceId))) {
    if (item.length > stock.length || item.width > stock.width) { misfit.push(item); continue; }
    let bar = bars.find(b => (b.used === 0 ? 0 : b.used + profile.kerf) + item.length <= stock.length);
    if (!bar) { bar = { stock, cuts: [], used: 0 }; bars.push(bar); }
    const offset = bar.used === 0 ? 0 : bar.used + profile.kerf;
    bar.cuts.push({ pieceId: item.pieceId, offset, length: item.length });
    bar.used = offset + item.length;
  }
  return { layouts: bars.map(({ stock, cuts }) => ({ stock, cuts })), misfit };
}

/**
 * Choix des formats : celui qui laisse le moins de pieces sans place, puis le moins cher (prix si tous les formats
 * candidats sont chiffres, sinon surface achetee), puis le moins de panneaux ; les pieces restantes passent au format suivant.
 */
function solve<L>(items: Item[], pool: StockFormat[], pack: (items: Item[], stock: StockFormat) => Packed<L>): { layouts: L[]; used: StockFormat[]; left: Item[] } {
  if (!items.length || !pool.length) return { layouts: [], used: [], left: items };
  const priced = pool.every(f => f.price !== undefined);
  const cost = (f: StockFormat, n: number) => n * (priced ? f.price! : f.length * f.width);
  const tries = pool.map(f => ({ f, r: pack(items, f) }))
    .sort((a, b) => a.r.misfit.length - b.r.misfit.length || cost(a.f, a.r.layouts.length) - cost(b.f, b.r.layouts.length)
      || a.r.layouts.length - b.r.layouts.length || a.f.id.localeCompare(b.f.id));
  const best = tries[0];
  if (!best.r.layouts.length) return { layouts: [], used: [], left: items };
  const rest = solve(best.r.misfit, pool.filter(f => f !== best.f), pack);
  return { layouts: [...best.r.layouts, ...rest.layouts], used: [best.f, ...rest.used], left: rest.left };
}

const materialName = (id: MaterialId) => allMaterials().find(m => m.id === id)?.name ?? id;

/**
 * Passe par panneau : un panneau dont les seules pieces tiennent sur un format moins cher du meme magasin et du meme
 * materiau (regle de bande et trait de scie compris) passe sur le moins cher de ces formats.
 */
function downsize(layout: SheetLayout, items: Map<string, Item>, pool: StockFormat[], profile: AtelierProfile): SheetLayout {
  const price = layout.stock.price;
  if (price === undefined) return layout;
  const own = layout.placements.map(p => items.get(p.pieceId)!);
  const cheaper = pool.filter(f => f.kind === 'sheet' && f.store === layout.stock.store && f.price !== undefined && f.price < price)
    .sort((a, b) => a.price! - b.price! || a.id.localeCompare(b.id));
  for (const f of cheaper) {
    const r = packSheets(own, f, profile);
    if (r.layouts.length === 1 && !r.misfit.length) return r.layouts[0];
  }
  return layout;
}

export function planCuts(lines: CutLine[], profile: AtelierProfile, stock: readonly StockFormat[] = allStock(), options: { downsize?: boolean } = {}): CutPlan {
  const plan: CutPlan = { sheets: [], linear: [], oversize: [], wasteRatio: 0, warnings: [] };
  const materials = [...new Set(lines.map(l => l.material))].sort();
  for (const material of materials) {
    const items = lines.filter(l => l.material === material)
      .flatMap(line => line.pieceIds.map(pieceId => ({ pieceId, length: line.length, width: line.width, grain: line.grain, line })));
    const formats = stock.filter(s => s.materialId === material);
    const linear = formats.length > 0 && formats.every(f => f.kind === 'linear');
    const pool = formats.filter(f => f.kind === (linear ? 'linear' : 'sheet'));
    const preferred = pool.filter(f => f.store === profile.store);
    const packer = linear ? (i: Item[], f: StockFormat) => packBars(i, f, profile) : (i: Item[], f: StockFormat) => packSheets(i, f, profile);
    const first = solve<SheetLayout | BarLayout>(items, preferred, packer);
    const second = solve<SheetLayout | BarLayout>(first.left, pool.filter(f => !preferred.includes(f)), packer);
    const layouts = [...first.layouts, ...second.layouts];
    if (linear) plan.linear.push(...(layouts as BarLayout[]));
    else {
      const byId = new Map(items.map(i => [i.pieceId, i]));
      plan.sheets.push(...(layouts as SheetLayout[]).map(l => options.downsize === false ? l : downsize(l, byId, pool, profile)));
    }
    for (const f of second.used) {
      plan.warnings.push(`${materialName(material)} : pas de format ${profile.store} adapte, format ${f.length} x ${f.width} mm chez ${f.store}.`);
    }
    // Pieces sans format : une ligne de debit par ligne d'origine, avec les seules pieces concernees.
    const left = new Map<CutLine, string[]>();
    for (const item of second.left) left.set(item.line, [...(left.get(item.line) ?? []), item.pieceId]);
    for (const [line, pieceIds] of left) {
      plan.oversize.push({ ...line, qty: pieceIds.length, pieceIds });
      plan.warnings.push(`${materialName(material)} : piece ${line.length} x ${line.width} mm plus grande que tous les formats du commerce connus.`);
    }
  }
  // Decoupe en magasin : toute piece plus etroite que la bande mini (et donc toute bande trop etroite) est signalee,
  // une ligne par cote de piece, avec le nombre de pieces.
  if (profile.cutting === 'store') {
    const narrow = new Map<string, number>();
    for (const p of plan.sheets.flatMap(s => s.placements)) if (Math.min(p.length, p.width) < profile.minStripWidth) {
      const key = `${Math.max(p.length, p.width)} x ${Math.min(p.length, p.width)}`;
      narrow.set(key, (narrow.get(key) ?? 0) + 1);
    }
    for (const [dims, n] of narrow) {
      plan.warnings.push(`${n} piece${n > 1 ? 's' : ''} de ${dims} mm : plus etroite${n > 1 ? 's' : ''} que la bande mini du magasin (${profile.minStripWidth} mm), a verifier avec le magasin ou a recouper soi-meme.`);
    }
  }
  plan.warnings = [...new Set(plan.warnings)];
  const bought = plan.sheets.reduce((s, l) => s + l.stock.length * l.stock.width, 0) + plan.linear.reduce((s, b) => s + b.stock.length * b.stock.width, 0);
  const used = plan.sheets.reduce((s, l) => s + l.placements.reduce((a, p) => a + p.length * p.width, 0), 0)
    + plan.linear.reduce((s, b) => s + b.cuts.reduce((a, c) => a + c.length * b.stock.width, 0), 0);
  plan.wasteRatio = bought ? 1 - used / bought : 0;
  return plan;
}
