import type { Project } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { cm, euro, ficheData, materialName, PHASE_LABELS } from './fiche';
import { JOINERY_INFO } from './joinery';
import { projectProfile } from './sync';
import type { AtelierBlock } from './types';

type Item = { id: string; atelier?: AtelierBlock };

/** Fiche de fabrication en Markdown de chaque meuble atelier du projet (ou du seul `itemId`). */
export function renderFicheMarkdown(project: Project, itemId?: string): { markdown: string; errors: string[] } {
  const profile = projectProfile(project);
  const items = project.floors.flatMap(f => f.furniture as Item[]).filter(i => i.atelier !== undefined);
  const chosen = itemId ? items.filter(i => i.id === itemId) : items;
  const errors: string[] = [];
  const md: string[] = [`# Fiches de fabrication : ${project.name}`, ''];
  if (itemId && !chosen.length) errors.push(`Meuble atelier introuvable : ${itemId}`);
  if (!items.length) md.push('Aucun meuble atelier dans ce plan.');
  md.push(`Profil : decoupe ${profile.cutting === 'store' ? 'en magasin' : 'maison'} ; assemblage ${JOINERY_INFO[profile.joinery].label.toLowerCase()} ; `
    + `magasin prefere ${profile.store} ; trait de scie ${profile.kerf} mm ; outils : ${profile.tools.join(', ')}.`, '');
  for (const item of chosen) {
    let f: ReturnType<typeof ficheData>;
    try { f = ficheData(item.atelier!, profile); }
    catch (e) { errors.push(`${item.id} : ${e instanceof Error ? e.message : String(e)}`); continue; }
    const { build, lines, plan, marks, purchases, articles, rules } = f;
    md.push(`## ${f.title} (${item.id})`, '',
      `Hors tout : ${cm(build.size.width)} x ${cm(build.size.depth)} x ${cm(build.size.height)} cm (L x P x H) ; ${build.pieces.length} pieces.`, '');
    for (const w of [...build.warnings, ...plan.warnings]) md.push(`> ${w}`);
    md.push('', '### Debit (mm)', '', '| Rep. | Piece | Materiau | Long. | Larg. | Ep. | Qte | Fil |', '|---|---|---|---:|---:|---:|---:|---|');
    for (const l of lines) md.push(`| ${marks[l.pieceIds[0]]} | ${f.lineName(l.pieceIds)} | ${materialName(l.material)} | ${l.length} | ${l.width} | ${l.thickness} | ${l.qty} | ${l.grain === 'length' ? 'longueur' : 'libre'} |`);
    md.push('', `### ${profile.cutting === 'store' ? 'Feuille de coupe pour le magasin' : 'Plans de coupe'}`, '');
    plan.sheets.forEach((s, i) => {
      const pieces = s.placements.map(p => `${marks[p.pieceId]} ${p.length} x ${p.width}${p.rotated ? ' (tournee)' : ''}`).join(', ');
      md.push(`- Panneau ${i + 1} : ${materialName(s.stock.materialId)} ${s.stock.length} x ${s.stock.width} mm (${s.stock.store}) ; bandes ${s.strips.join(', ')} mm ; ${pieces}`);
    });
    for (const b of plan.linear) md.push(`- Barre ${materialName(b.stock.materialId)} ${b.stock.length} mm : ${b.cuts.map(c => `${marks[c.pieceId]} ${c.length}`).join(', ')}`);
    for (const o of plan.oversize) md.push(`- SANS FORMAT : ${o.qty} x ${o.length} x ${o.width} mm (${materialName(o.material)})`);
    md.push(`- Chute : ${Math.round(plan.wasteRatio * 100)} %`, '');
    if (articles.length) {
      md.push('### Pieces de reemploi et articles', '');
      for (const a of articles) md.push(`- ${a.qty} x ${a.label} : ${a.origin}`);
      md.push('');
    }
    md.push('### Quincaillerie', '');
    for (const h of purchases.filter(l => l.kind === 'hardware')) md.push(`- ${h.units} x ${h.label.replace(/\s*\(lot de \d+\)/, '')}`);
    md.push('', '### Etapes', '');
    for (const s of build.steps) {
      const reps = [...new Set(s.pieceIds.map(id => marks[id]))].join(', ');
      md.push(`${s.order}. ${PHASE_LABELS[s.phase]} : ${s.text}${reps ? ` (pieces ${reps})` : ''}`);
    }
    md.push('', '### Achats', '', '| Qte | Article | Magasin | Prix unit. | Total |', '|---:|---|---|---:|---:|');
    for (const l of purchases) {
      const label = `${l.label}${l.units !== undefined ? ` (${l.units} necessaires)` : ''}${l.verified ? '' : ' (a verifier)'}`;
      md.push(`| ${l.qty} | ${label} | ${l.store} | ${l.unitPrice !== undefined ? euro(l.unitPrice) : '?'} | ${l.unitPrice !== undefined ? euro(l.unitPrice * l.qty) : '?'} |`);
    }
    md.push('', `Total estime : ${euro(f.total)}${f.unpriced ? ' (hors articles sans prix)' : ''}`, '');
    if (rules.length) md.push('### Regles utilisees', '', ...rules.map(r => `- ${r.text}`), '');
  }
  if (errors.length) md.push('## Erreurs', '', ...errors.map(e => `- ${e}`), '');
  return { markdown: md.join('\n'), errors };
}

/** Lit un plan (JSON du miroir ou export) comme un import, puis rend sa fiche. */
export function ficheFromJson(text: string, itemId?: string) {
  return renderFicheMarkdown(readProject(JSON.parse(text)), itemId);
}
