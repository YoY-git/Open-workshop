// Releve photo : application au plan (une seule operation), rejeu et retouches a la main.
import type { Project, Wall } from '$lib/models/types';
import { DEFAULT_DEPTH_CM, planId, readSurveys, writeSurvey, type Survey } from './model';
import { alongDistance, facePoint, placements, surveyChecks, surveyIssues, type ElementPlacement, type SurveyCheck } from './wall';

export interface SurveyReport {
  created: string[]; updated: string[]; removed: string[];
  kept: { key: string; label: string; reason: 'modifie' | 'supprime' }[];
}
export type SurveyResult = { ok: true; project: Project; report: SurveyReport; checks: SurveyCheck[] } | { ok: false; issues: string[] };

const DEFAULT_OBJECT_COLOR = '#d1d5db';
const r1 = (x: number) => Math.round(x * 10) / 10 + 0;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4 + 0;
const deg = (n: { x: number; y: number }) => ((Math.round(Math.atan2(-n.x, n.y) * 180 / Math.PI) % 360) + 360) % 360 + 0;

type Kind = 'windows' | 'doors' | 'furniture';
/** `created` : champs ecrits a la creation seulement (sens d'ouverture d'une porte, reglable a la main). */
type Target = { kind: Kind; fields: Record<string, unknown>; base: Record<string, unknown>; created?: Record<string, unknown> };

/** Champs ecrits par le releve et compares au rejeu, pour un element du plan. */
function compared(kind: Kind, el: any): Record<string, unknown> {
  if (kind === 'windows') return { position: el.position, width: el.width, height: el.height, sillHeight: el.sillHeight, type: el.type };
  if (kind === 'doors') return { position: el.position, width: el.width, height: el.height, type: el.type };
  const out: Record<string, unknown> = { position: el.position, rotation: el.rotation, elevation: el.elevation, note: el.details?.note };
  if (el.atelier) { out.name = el.atelier.name; out.template = el.atelier.template; }
  return out;
}

function target(it: ElementPlacement): Target | null {
  const { element: e, frame, placed: p } = it;
  const rotation = deg(frame.normal);
  if (p.kind === 'rect') {
    const center = (p.left + p.right) / 2, position = r4(alongDistance(frame, center) / frame.length);
    const width = r1(p.right - p.left);
    if (e.type === 'window') {
      const base = { wallId: frame.wall.id, position, width, height: r1(p.top - p.bottom), sillHeight: r1(p.bottom), type: e.variant ?? 'standard' };
      return { kind: 'windows', base, fields: compared('windows', base) };
    }
    if (e.type === 'door') {
      const base = { wallId: frame.wall.id, position, width, height: r1(p.top), type: e.variant ?? 'single' };
      return { kind: 'doors', base, fields: compared('doors', base), created: { swingDirection: 'left', flipSide: false } };
    }
    if (e.type === 'radiator' || e.type === 'object') {
      const depth = e.depth ?? DEFAULT_DEPTH_CM[e.type];
      const params = { width: Math.round(width * 10), height: Math.round((p.top - p.bottom) * 10), depth: Math.round(depth * 10),
        elevation: Math.round(p.bottom * 10), color: e.color ?? DEFAULT_OBJECT_COLOR };
      const at = facePoint(frame, center, depth / 2);
      const base = { position: { x: r1(at.x), y: r1(at.y) }, rotation, elevation: params.elevation / 10,
        width: params.width / 10, height: params.height / 10, depth: params.depth / 10,
        atelier: { version: 1, name: e.label, template: { id: 'survey-object', params } } };
      return { kind: 'furniture', base: { catalogId: 'atelier', scale: { x: 1, y: 1, z: 1 }, ...base }, fields: compared('furniture', base) };
    }
    return null; // zone de couleur : traitee a part
  }
  const at = facePoint(frame, p.u, e.type === 'wall-light' ? 5 : 7.5), position = { x: r1(at.x), y: r1(at.y) };
  if (e.type === 'wall-light') {
    const base = { position, rotation, elevation: r1(p.v - 10) };
    return { kind: 'furniture', base: { catalogId: 'wall_sconce', scale: { x: 1, y: 1, z: 1 }, ...base }, fields: compared('furniture', base) };
  }
  const how = e.measured?.bottom !== undefined ? 'mesuree' : 'estimee';
  const base = { position, rotation, details: { note: `Releve photo : hauteur ${Math.round(p.v)} cm (${how})` } };
  return { kind: 'furniture', base: { catalogId: e.type === 'outlet' ? 'sym_outlet' : 'sym_switch', scale: { x: 1, y: 1, z: 1 }, ...base }, fields: compared('furniture', base) };
}

/** Applique le releve au projet (copie) ; refuse tout s'il reste un probleme. */
export function planSurvey(project: Project, survey: Survey, opts: { force?: string[] } = {}): SurveyResult {
  const { items, issues } = placements(project, survey);
  issues.push(...surveyIssues(project, survey, items));
  // Ce que le releve a ecrit : celui stocke dans le projet fait foi (une annulation le remet avec le plan).
  const stored = readSurveys(project).find(s => s.id === survey.id);
  const prev = (stored ? stored.applied : survey.applied) ?? {};
  const floor0 = project.floors.find(f => f.id === survey.floorId);
  const taken = new Set([...(floor0?.windows ?? []), ...(floor0?.doors ?? []), ...(floor0?.furniture ?? [])].map(e => e.id));
  for (const it of items) {
    const key = planId(survey, it.element.id);
    if (it.element.type !== 'wall-color' && taken.has(key) && prev[key] === undefined) {
      issues.push(`${it.element.label} : l'id ${key} est deja utilise dans le plan par un element que ce releve n'a pas place (autre releve ?) ; renommer l'element`);
    }
  }
  if (issues.length) return { ok: false, issues: [...new Set(issues)] };

  const next = structuredClone(project), floor = next.floors.find(f => f.id === survey.floorId)!;
  const applied: Record<string, string> = {}, force = new Set(opts.force ?? []);
  const report: SurveyReport = { created: [], updated: [], removed: [], kept: [] };
  const lists = { windows: floor.windows as any[], doors: floor.doors as any[], furniture: floor.furniture as any[] };
  const find = (id: string) => {
    for (const kind of ['windows', 'doors', 'furniture'] as Kind[]) {
      const i = lists[kind].findIndex(x => x.id === id);
      if (i >= 0) return { kind, i, el: lists[kind][i] };
    }
    return null;
  };
  /** Rejeu d'une cle : true si le releve peut ecrire, sinon l'element est garde et liste. */
  const mayWrite = (key: string, label: string, current: string | null) => {
    const before = prev[key];
    if (before === undefined || force.has(key)) return true;
    if (current === null) { report.kept.push({ key, label, reason: 'supprime' }); applied[key] = before; return false; }
    if (current !== before) { report.kept.push({ key, label, reason: 'modifie' }); applied[key] = before; return false; }
    return true;
  };

  const produced = new Set<string>();
  for (const it of items) {
    const t = target(it);
    if (!t) continue;
    const key = planId(survey, it.element.id), found = find(key), want = JSON.stringify(t.fields);
    produced.add(key);
    if (!mayWrite(key, it.element.label, found ? JSON.stringify(compared(found.kind, found.el)) : null)) continue;
    applied[key] = want;
    if (!found) { lists[t.kind].push({ id: key, ...t.created, ...t.base }); report.created.push(key); continue; }
    if (found.kind === t.kind && JSON.stringify(compared(found.kind, found.el)) === want) continue;
    const merged = found.kind === t.kind ? { ...found.el, ...t.base } : { id: key, ...t.created, ...t.base };
    if (found.kind === t.kind && t.kind === 'furniture' && found.el.atelier && merged.atelier) {
      merged.atelier = { ...merged.atelier, ...(found.el.atelier.modelHash ? { modelHash: found.el.atelier.modelHash } : {}) };
    }
    if (found.kind === t.kind) lists[t.kind][found.i] = merged;
    else { lists[found.kind].splice(found.i, 1); lists[t.kind].push(merged); }
    report.updated.push(key);
  }

  // Retrait : seulement les elements que ce releve a places (cles de `prev`), jamais ceux d'un releve au nom voisin.
  for (const key of Object.keys(prev)) {
    if (key.includes(':') || produced.has(key)) continue;
    const found = find(key);
    if (!found) continue;
    if (!mayWrite(key, found.el.atelier?.name ?? key, JSON.stringify(compared(found.kind, found.el)))) continue;
    lists[found.kind].splice(found.i, 1);
    report.removed.push(key);
  }
  // Une cle de `prev` sans element au releve ni au plan n'est plus suivie (absente de `applied`).

  // Couleur du cote piece de chaque mur photographie.
  for (const it of items) {
    if (it.element.type !== 'wall-color' || !it.element.color) continue;
    const key = `color:${it.wallId}`, wall = floor.walls.find(w => w.id === it.wallId)!;
    const side: keyof Wall = it.frame.startOnLeft ? 'interiorColor' : 'exteriorColor';
    if (applied[key] !== undefined) continue;
    if (!mayWrite(key, it.element.label, JSON.stringify(wall[side] ?? null))) continue;
    applied[key] = JSON.stringify(it.element.color);
    if (wall[side] !== it.element.color) { (wall as any)[side] = it.element.color; report.updated.push(key); }
  }

  // Hauteur sous plafond mesuree : murs photographies et murs de la piece.
  if (survey.ceilingHeight !== undefined) {
    const h = survey.ceilingHeight, room = survey.roomId ? floor.rooms.find(r => r.id === survey.roomId) : undefined;
    const ids = new Set([...survey.photos.filter(p => p.view === 'wall' && p.validated && p.wallId).map(p => p.wallId!), ...(room?.walls ?? [])]);
    for (const wall of floor.walls) {
      if (!ids.has(wall.id)) continue;
      if (wall.startHeight !== undefined && wall.endHeight !== undefined && Math.abs(wall.startHeight - wall.endHeight) > 0.5) continue;
      const key = `height:${wall.id}`;
      if (!mayWrite(key, `hauteur du mur ${wall.id}`, JSON.stringify(wall.height))) continue;
      applied[key] = JSON.stringify(h);
      if (wall.height !== h || wall.startHeight !== undefined || wall.endHeight !== undefined) {
        wall.height = h; delete wall.startHeight; delete wall.endHeight; report.updated.push(key);
      }
    }
    if (room) room.details = { ...(room.details ?? {}), ceilingHeight: h };
  }

  return { ok: true, project: writeSurvey(next, { ...survey, applied }), report, checks: surveyChecks(items) };
}
