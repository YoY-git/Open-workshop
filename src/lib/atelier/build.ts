import { jointHardware, joineryAllowed, JOINERY_INFO, TOOL_LABELS } from './joinery';
import { DEFAULTS, getHardware, getMaterial, trackRules } from './catalog';
import { MODULES } from './modules';
import { TEMPLATES } from './templates';
import { pieceCutSize, type AssemblyStep, type AtelierBlock, type AtelierProfile, type FurnitureBuild, type HardwareLine, type ModuleSpec, type Piece } from './types';
import { validateAtelierBlock } from './validate';

const PHASE_RANK = { prepare: 0, structure: 1, close: 2, fit: 3 } as const;

/** Finition exterieure (lasure) : surface des pieces decoupees en materiau exterieur, toutes faces et chants, en litres entiers. */
export function outdoorFinish(pieces: Piece[]): { line: HardwareLine; step: Omit<AssemblyStep, 'order'> } | null {
  // Bois traite autoclave : pas de lasure.
  const outdoor = pieces.filter(p => (p.supply ?? 'cut') === 'cut' && getMaterial(p.material).outdoor && !getMaterial(p.material).treated);
  if (!outdoor.length) return null;
  const area = outdoor.reduce((s, p) => { const c = pieceCutSize(p); return s + 2 * c.length * c.width + 2 * c.thickness * (c.length + c.width); }, 0) / 1e6;
  const product = getHardware(DEFAULTS.finish), coverage = product.dims.coverageM2perL;
  const litres = coverage ? Math.max(1, Math.ceil(area / coverage)) : 1;
  const m2 = area.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return {
    line: { ref: DEFAULTS.finish, qty: litres, moduleId: '*', purpose: 'finition exterieure' },
    step: { phase: 'close', text: `Appliquer ${product.name} sur toutes les faces, chants compris, avant le montage des portes (${m2} m2, ${litres} L${coverage ? '' : ', rendement non indique'}).`, pieceIds: outdoor.map(p => p.id) },
  };
}

/** Modules du meuble : depuis le gabarit s'il existe, sinon la composition libre. */
export function expandBlock(block: AtelierBlock, profile: AtelierProfile): ModuleSpec[] {
  return block.template ? TEMPLATES[block.template.id].expand(block.template.params, profile) : block.modules ?? [];
}

export function buildFurniture(block: AtelierBlock, profile: AtelierProfile): FurnitureBuild {
  validateAtelierBlock(block);
  const { result: outputs, rules: used } = trackRules(() => expandBlock(block, profile).map(spec => MODULES[spec.kind].build(spec, { profile })));
  const rules = [...new Set([...(block.template ? TEMPLATES[block.template.id].rules ?? [] : []), ...used])];
  const pieces = outputs.flatMap(o => o.pieces);

  // Quincaillerie : propre aux modules + liaisons selon le mode d'assemblage ; une seule colle par meuble.
  // Meuble d'exterieur : toujours visse (inox A2), quel que soit l'assemblage du profil (avertissement plus bas).
  const outdoor = pieces.some(p => (p.supply ?? 'cut') === 'cut' && getMaterial(p.material).outdoor);
  const joinery = outdoor ? 'screws' : profile.joinery;
  const hardware: HardwareLine[] = [...outputs.flatMap(o => o.hardware), ...outputs.flatMap(o => o.joints).flatMap(j => jointHardware(joinery, j))];
  const glue = hardware.filter(h => h.ref === 'wood-glue');
  const merged = hardware.filter(h => h.ref !== 'wood-glue');
  if (glue.length) merged.push({ ...glue[0], qty: 1, moduleId: '*', purpose: 'collage' });

  // Meuble d'exterieur : finition de toutes les pieces decoupees en materiau exterieur.
  const finish = outdoorFinish(pieces);
  if (finish) merged.push(finish.line);

  // Etapes : fusion des etapes identiques, tri stable par phase, numerotation.
  const steps: Omit<AssemblyStep, 'order'>[] = [];
  for (const step of [...outputs.flatMap(o => o.steps), ...(finish ? [finish.step] : [])]) {
    const same = steps.find(s => s.phase === step.phase && s.text === step.text);
    if (same) same.pieceIds = [...same.pieceIds, ...step.pieceIds];
    else steps.push({ ...step, pieceIds: [...step.pieceIds] });
  }
  const ordered = steps.map((s, i) => ({ s, i })).sort((a, b) => PHASE_RANK[a.s.phase] - PHASE_RANK[b.s.phase] || a.i - b.i)
    .map(({ s }, i) => ({ ...s, order: i + 1 }));

  // Normalisation : origine du meuble au coin bas, gauche, arriere de la boite englobante.
  const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const { box } of pieces) {
    min.x = Math.min(min.x, box.x); min.y = Math.min(min.y, box.y); min.z = Math.min(min.z, box.z);
    max.x = Math.max(max.x, box.x + box.dx); max.y = Math.max(max.y, box.y + box.dy); max.z = Math.max(max.z, box.z + box.dz);
  }
  const normalized = pieces.map(p => ({ ...p, box: { ...p.box, x: p.box.x - min.x, y: p.box.y - min.y, z: p.box.z - min.z } }));

  const warnings: string[] = [];
  if (!joineryAllowed(profile.joinery, profile)) {
    warnings.push(`${JOINERY_INFO[profile.joinery].label} demande : ${JOINERY_INFO[profile.joinery].tools.join(', ')} (absent du profil d'atelier).`);
  }
  warnings.push(...outputs.flatMap(o => o.warnings ?? []));
  const cut = pieces.filter(p => (p.supply ?? 'cut') === 'cut');
  if (cut.some(p => getMaterial(p.material).outdoor)) {
    const indoor = [...new Set(cut.filter(p => !getMaterial(p.material).outdoor).map(p => getMaterial(p.material).name))];
    if (indoor.length) warnings.push(`Materiau interieur dans un meuble d'exterieur : ${indoor.join(', ')} (a reserver a un endroit abrite).`);
    if (profile.joinery !== 'screws') warnings.push(`${JOINERY_INFO[profile.joinery].label} : non prevu dehors, le meuble est visse en inox A2.`);
  }
  for (const tool of new Set(outputs.flatMap(o => o.requires ?? []))) {
    if (!profile.tools.includes(tool)) warnings.push(`${TOOL_LABELS[tool]} requise (absente du profil d'atelier).`);
  }
  const mount = block.template ? TEMPLATES[block.template.id].mount?.(block.template.params) ?? undefined : undefined;
  return {
    ...(mount ? { mount } : {}),
    size: pieces.length ? { width: max.x - min.x, height: max.y - min.y, depth: max.z - min.z } : { width: 0, height: 0, depth: 0 },
    pieces: normalized, hardware: merged, steps: ordered, warnings,
    ...(rules.length ? { rules } : {}),
  };
}
