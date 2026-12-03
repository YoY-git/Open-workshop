// Releve photo : repere de la face interieure d'un mur, cotes deduites des photos, controles.
// Face d'un mur : u (cm) depuis le coin interieur GAUCHE de la photo, v (cm) depuis le sol.
import { getWallEndHeight, getWallStartHeight, type Floor, type Project, type Wall } from '$lib/models/types';
import { pointInPolygon } from '$lib/utils/hitTesting';
import { getRoomPolygon } from '$lib/utils/roomDetection';
import { applyH, homography, type Pt } from './homography';
import type { RefPoint, Survey, SurveyElement } from './model';
import { pointsFor } from './model';

export const SURVEY_TOLERANCE_CM = 2;
export const DOOR_FLOOR_SNAP_CM = 5;
const JOIN_CM = 1;
const z = (n: number) => n + 0; // pas de -0

/**
 * Ecart (cm, le long de l'axe) entre chaque extremite de l'axe et le bout de la face cote piece (`normal`).
 * A une extremite E, les murs qui y passent (par une extremite ou en son milieu : facade non decoupee) donnent des
 * directions ; le mur qui borne la piece est le premier rencontre en tournant depuis ce mur vers la piece (angle phi).
 * Ecart = intersection de la face cote piece avec la face du voisin tournee vers la piece :
 * (t_voisin / 2 + t / 2 * cos phi) / sin phi. Angle droit : t_voisin / 2 ; angle rentrant : -t_voisin / 2 (la face
 * depasse l'axe) ; voisin colineaire ou pas de voisin : 0.
 */
export function faceInsets(floor: Floor, wall: Wall, normal: Pt): { start: number; end: number } {
  const L = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
  const dir = { x: (wall.end.x - wall.start.x) / L, y: (wall.end.y - wall.start.y) / L };
  const at = (E: Pt, out: Pt) => {
    let best: { phi: number; t: number } | null = null;
    for (const w of floor.walls) {
      if (w.id === wall.id) continue;
      const wx = w.end.x - w.start.x, wy = w.end.y - w.start.y, wl = Math.hypot(wx, wy);
      if (!(wl > 0)) continue;
      const k = Math.max(0, Math.min(1, ((E.x - w.start.x) * wx + (E.y - w.start.y) * wy) / (wl * wl)));
      if (Math.hypot(w.start.x + k * wx - E.x, w.start.y + k * wy - E.y) > JOIN_CM) continue;
      for (const [far, sign] of [[w.end, 1], [w.start, -1]] as const) {
        if (Math.hypot(far.x - E.x, far.y - E.y) <= JOIN_CM) continue;
        const d = { x: sign * wx / wl, y: sign * wy / wl };
        let phi = Math.atan2(d.x * normal.x + d.y * normal.y, -(d.x * out.x + d.y * out.y));
        if (phi < 0) phi += 2 * Math.PI;
        if (phi < 1e-3 || phi > 2 * Math.PI - 1e-3) continue; // superpose a ce mur
        if (!best || phi < best.phi) best = { phi, t: w.thickness };
      }
    }
    if (!best || Math.abs(Math.sin(best.phi)) < 0.1) return 0;
    return z((best.t / 2 + (wall.thickness / 2) * Math.cos(best.phi)) / Math.sin(best.phi));
  };
  return { start: at(wall.start, { x: -dir.x, y: -dir.y }), end: at(wall.end, dir) };
}

export interface WallFrame {
  wall: Wall; length: number; insets: { start: number; end: number }; face: number; height: number;
  startOnLeft: boolean; dir: Pt; normal: Pt;
}

/** Repere du mur vu depuis la piece ; `normal` pointe vers la piece (A a gauche sur la photo <=> (-dy, dx)). */
export function wallFrame(floor: Floor, wallId: string, startOnLeft: boolean, ceiling?: number): WallFrame | string {
  const wall = floor.walls.find(w => w.id === wallId);
  if (!wall) return `mur ${wallId} absent de l'etage`;
  if (wall.curvePoint) return `mur ${wallId} courbe : non pris en charge`;
  if (Math.abs(getWallStartHeight(wall) - getWallEndHeight(wall)) > 0.5) return `mur ${wallId} en pente : non pris en charge`;
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
  if (!(length > 0)) return `mur ${wallId} de longueur nulle`;
  const dir = { x: z(dx / length), y: z(dy / length) };
  const normal = startOnLeft ? { x: z(-dir.y), y: z(dir.x) } : { x: z(dir.y), y: z(-dir.x) };
  const insets = faceInsets(floor, wall, normal);
  return { wall, length, insets, face: length - insets.start - insets.end, height: ceiling ?? getWallStartHeight(wall), startOnLeft, dir, normal };
}

/** Distance depuis `start` le long de l'axe du point d'abscisse `u` de la face. */
export function alongDistance(frame: WallFrame, u: number): number {
  return frame.startOnLeft ? frame.insets.start + u : frame.length - frame.insets.end - u;
}

/** Point du plan sur la face (cote piece) a l'abscisse `u`, decale de `offset` cm vers la piece. */
export function facePoint(frame: WallFrame, u: number, offset = 0): Pt {
  const s = alongDistance(frame, u), k = frame.wall.thickness / 2 + offset;
  return { x: z(frame.wall.start.x + frame.dir.x * s + frame.normal.x * k), y: z(frame.wall.start.y + frame.dir.y * s + frame.normal.y * k) };
}

/** Passage image (coordonnees normalisees) -> face du mur, depuis 4 points de reference. */
export function photoToWall(frame: WallFrame, reference: RefPoint[]): ((p: Pt) => { u: number; v: number }) | string {
  if (reference.length !== 4) return '4 points de reference attendus';
  const corner = { BG: { x: 0, y: 0 }, BD: { x: frame.face, y: 0 }, HD: { x: frame.face, y: frame.height }, HG: { x: 0, y: frame.height } };
  const dst = reference.map(r => (r.corner ? corner[r.corner] : { x: r.at!.u, y: r.at!.v }));
  let h: number[];
  try { h = homography(reference.map(r => r.img), dst); } catch { return 'points de reference alignes ou confondus'; }
  return p => { const q = applyH(h, p); return { u: q.x, v: q.y }; };
}

export type Placed = { kind: 'rect'; left: number; right: number; bottom: number; top: number } | { kind: 'point'; u: number; v: number };
export interface ElementPlacement {
  element: SurveyElement; photos: string[]; perPhoto: Placed[]; wallId: string; frame: WallFrame; deduced: Placed; placed: Placed;
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

function average(list: Placed[]): Placed {
  if (list[0].kind === 'point') return { kind: 'point', u: mean(list.map(p => (p as any).u)), v: mean(list.map(p => (p as any).v)) };
  const r = list as Extract<Placed, { kind: 'rect' }>[];
  return { kind: 'rect', left: mean(r.map(p => p.left)), right: mean(r.map(p => p.right)), bottom: mean(r.map(p => p.bottom)), top: mean(r.map(p => p.top)) };
}

function withMeasured(d: Placed, m: SurveyElement['measured'] = {}): Placed {
  if (d.kind === 'point') return { kind: 'point', u: m.left ?? d.u, v: m.bottom ?? d.v };
  const left = m.left ?? d.left, bottom = m.bottom ?? d.bottom;
  return { kind: 'rect', left, right: left + (m.width ?? d.right - d.left), bottom, top: bottom + (m.height ?? d.top - d.bottom) };
}

const nameOf = (p: Pick<ElementPlacement, 'element' | 'photos'>) => `${p.element.label} (${p.photos.join(', ')})`;

/** Cotes deduites des photos de mur validees, regroupees par id d'element (moyenne), corrigees par les cotes mesurees. */
export function placements(project: Project, survey: Survey): { items: ElementPlacement[]; issues: string[] } {
  const issues: string[] = [];
  const floor = project.floors.find(f => f.id === survey.floorId);
  if (!floor) return { items: [], issues: [`etage ${survey.floorId} absent du plan`] };
  const byId = new Map<string, ElementPlacement & { measures: NonNullable<SurveyElement['measured']>[] }>();
  for (const photo of survey.photos) {
    if (photo.view !== 'wall' || !photo.validated) continue;
    const frame = wallFrame(floor, photo.wallId ?? '', photo.startOnLeft ?? true, survey.ceilingHeight);
    if (typeof frame === 'string') { issues.push(`photo ${photo.file} : ${frame}`); continue; }
    const toWall = photoToWall(frame, photo.reference);
    if (typeof toWall === 'string') { issues.push(`photo ${photo.file} : ${toWall}`); continue; }
    for (const element of photo.elements) {
      const pts = element.points.map(toWall);
      const geo: Placed = pointsFor(element.type) === 1 ? { kind: 'point', u: pts[0].u, v: pts[0].v }
        : { kind: 'rect', left: Math.min(pts[0].u, pts[1].u), right: Math.max(pts[0].u, pts[1].u), bottom: Math.min(pts[0].v, pts[1].v), top: Math.max(pts[0].v, pts[1].v) };
      const known = byId.get(element.id);
      if (!known) {
        byId.set(element.id, { element, photos: [photo.file], perPhoto: [geo], wallId: frame.wall.id, frame, deduced: geo, placed: geo, measures: element.measured ? [element.measured] : [] });
        continue;
      }
      if (known.wallId !== frame.wall.id) { issues.push(`${nameOf(known)} : vu aussi sur le mur ${frame.wall.id} (${photo.file})`); continue; }
      if (known.frame.startOnLeft !== frame.startOnLeft) { issues.push(`${nameOf(known)} : sens du mur different sur ${photo.file}`); continue; }
      known.photos.push(photo.file); known.perPhoto.push(geo);
      if (element.measured) known.measures.push(element.measured);
    }
  }
  const items: ElementPlacement[] = [];
  for (const { measures, ...p } of byId.values()) {
    const measured = Object.assign({}, ...[...measures].reverse());
    const deduced = average(p.perPhoto);
    items.push({ ...p, deduced, placed: withMeasured(deduced, measured), element: { ...p.element, ...(Object.keys(measured).length ? { measured } : {}) } });
  }
  return { items, issues };
}

export interface SurveyCheck {
  elementId: string; label: string; field: 'left' | 'width' | 'height' | 'bottom' | 'photos';
  deduced: number; measured?: number; delta: number; remeasure: boolean;
}

const fieldsOf = (p: Placed): Partial<Record<'left' | 'width' | 'height' | 'bottom', number>> =>
  p.kind === 'point' ? { left: p.u, bottom: p.v } : { left: p.left, width: p.right - p.left, height: p.top - p.bottom, bottom: p.bottom };

/** Ecarts deduit / mesure (par cote mesuree) et entre photos d'un meme element. */
export function surveyChecks(items: ElementPlacement[]): SurveyCheck[] {
  const out: SurveyCheck[] = [];
  for (const it of items) {
    const base = { elementId: it.element.id, label: it.element.label }, d = fieldsOf(it.deduced), m = it.element.measured ?? {};
    for (const f of ['left', 'width', 'height', 'bottom'] as const) {
      if (m[f] === undefined || d[f] === undefined) continue;
      const delta = Math.abs(d[f]! - m[f]!);
      out.push({ ...base, field: f, deduced: d[f]!, measured: m[f], delta, remeasure: delta > SURVEY_TOLERANCE_CM });
    }
    if (it.perPhoto.length >= 2) {
      let worst = { delta: 0, deduced: 0 };
      for (const f of ['left', 'width', 'height', 'bottom'] as const) {
        const vals = it.perPhoto.map(p => fieldsOf(p)[f]).filter((v): v is number => v !== undefined);
        if (vals.length < 2) continue;
        const delta = Math.max(...vals) - Math.min(...vals);
        if (delta > worst.delta) worst = { delta, deduced: mean(vals) };
      }
      out.push({ ...base, field: 'photos', deduced: worst.deduced, delta: worst.delta, remeasure: worst.delta > SURVEY_TOLERANCE_CM });
    }
  }
  return out;
}

const isOpening = (p: ElementPlacement) => p.element.type === 'window' || p.element.type === 'door';

/** Ce qui empeche d'appliquer le releve ; chaque message nomme l'element et ses photos. */
export function surveyIssues(project: Project, survey: Survey, items: ElementPlacement[]): string[] {
  const issues: string[] = [];
  const floor = project.floors.find(f => f.id === survey.floorId);
  if (!floor) return [`etage ${survey.floorId} absent du plan`];
  for (const it of items) {
    const p = it.placed, { face, height } = it.frame, t = 1;
    const out = p.kind === 'point' ? p.u < -t || p.u > face + t || p.v < -t || p.v > height + t
      : p.left < -t || p.right > face + t || p.bottom < -t || p.top > height + t;
    if (out) issues.push(`${nameOf(it)} : hors du mur (face de ${Math.round(face)} x ${Math.round(height)} cm)`);
    if (it.element.type === 'door' && p.kind === 'rect' && p.bottom > DOOR_FLOOR_SNAP_CM) {
      issues.push(`${nameOf(it)} : le bas de la porte est a ${Math.round(p.bottom)} cm du sol (plus de ${DOOR_FLOOR_SNAP_CM} cm)`);
    }
    if (it.element.type === 'wall-color' && !it.element.color) issues.push(`${nameOf(it)} : couleur non echantillonnee`);
  }
  const openings = items.filter(isOpening);
  for (let i = 0; i < openings.length; i++) for (let j = i + 1; j < openings.length; j++) {
    const a = openings[i], b = openings[j];
    if (a.wallId !== b.wallId || a.placed.kind !== 'rect' || b.placed.kind !== 'rect') continue;
    if (a.placed.left < b.placed.right && b.placed.left < a.placed.right && a.placed.bottom < b.placed.top && b.placed.bottom < a.placed.top) {
      issues.push(`${nameOf(a)} et ${nameOf(b)} se chevauchent`);
    }
  }
  if (survey.roomId) {
    const room = floor.rooms.find(r => r.id === survey.roomId);
    if (!room) issues.push(`piece ${survey.roomId} absente de l'etage`);
    else {
      const polygon = getRoomPolygon(room, floor.walls);
      for (const photo of survey.photos) {
        if (photo.view !== 'wall' || !photo.validated || polygon.length < 3) continue;
        const frame = wallFrame(floor, photo.wallId ?? '', photo.startOnLeft ?? true, survey.ceilingHeight);
        if (typeof frame === 'string') continue;
        if (!pointInPolygon(facePoint(frame, frame.face / 2, 10), polygon)) {
          issues.push(`photo ${photo.file} : le sens du mur contredit la piece ${room.name} (A ${frame.startOnLeft ? 'a gauche' : 'a droite'} sur la photo ?)`);
        }
      }
    }
  } else {
    // Sans piece nommee : une piece de l'autre cote et aucune du cote choisi = sens inverse (une cloison entre deux
    // pieces reste ambigue et n'est pas signalee).
    const polygons = floor.rooms.map(r => ({ room: r, polygon: getRoomPolygon(r, floor.walls) })).filter(x => x.polygon.length >= 3);
    for (const photo of survey.photos) {
      if (photo.view !== 'wall' || !photo.validated) continue;
      const frame = wallFrame(floor, photo.wallId ?? '', photo.startOnLeft ?? true, survey.ceilingHeight);
      if (typeof frame === 'string') continue;
      const here = facePoint(frame, frame.face / 2, 10), k = frame.wall.thickness + 20;
      const there = { x: here.x - frame.normal.x * k, y: here.y - frame.normal.y * k };
      const other = polygons.find(x => pointInPolygon(there, x.polygon));
      if (other && !polygons.some(x => pointInPolygon(here, x.polygon))) {
        issues.push(`photo ${photo.file} : le sens du mur semble inverse : la piece ${other.room.name} est de l'autre cote (A ${frame.startOnLeft ? 'a gauche' : 'a droite'} sur la photo ?)`);
      }
    }
  }
  return issues;
}
