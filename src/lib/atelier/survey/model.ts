// Releve photo : modele du releve (brouillon ecrit par Claude, puis valide dans l'outil) et stockage dans le projet.
import type { Door, Project, Window } from '$lib/models/types';
import type { Pt } from './homography';

export const SURVEY_ELEMENT_TYPES = ['window', 'door', 'outlet', 'switch', 'wall-light', 'radiator', 'object', 'wall-color'] as const;
export type SurveyElementType = typeof SURVEY_ELEMENT_TYPES[number];
export const pointsFor = (type: SurveyElementType): 1 | 2 => (type === 'outlet' || type === 'switch' || type === 'wall-light' ? 1 : 2);
export const DEFAULT_DEPTH_CM = { radiator: 10, object: 40 } as const;

const WINDOW_TYPES: Window['type'][] = ['standard', 'fixed', 'casement', 'sliding', 'bay'];
const DOOR_TYPES: Door['type'][] = ['single', 'double', 'sliding', 'french', 'pocket', 'bifold', 'opening', 'garage'];
const CORNERS = ['BG', 'BD', 'HD', 'HG'] as const;
const CONFIDENCE = ['haute', 'moyenne', 'basse'] as const;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

export type Corner = typeof CORNERS[number];
export interface RefPoint { img: Pt; corner?: Corner; at?: { u: number; v: number } }
export interface SurveyElement {
  id: string; type: SurveyElementType; points: Pt[]; label: string; confidence?: 'haute' | 'moyenne' | 'basse';
  remark?: string; variant?: string; depth?: number; depthMeasured?: boolean; color?: string;
  measured?: { left?: number; width?: number; height?: number; bottom?: number };
}
export interface SurveyPhoto {
  file: string; image?: { name: string; data: string }; view: 'wall' | 'diagonal' | 'detail';
  wallId?: string; startOnLeft?: boolean; reference: RefPoint[]; elements: SurveyElement[]; validated?: boolean;
}
export interface Survey {
  version: 1; id: string; name: string; floorId: string; roomId?: string; ceilingHeight?: number;
  photos: SurveyPhoto[]; measures: { what: string; why: string }[]; applied?: Record<string, string>;
}

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function readPoint(raw: unknown): Pt | null {
  return isObj(raw) && isNum(raw.x) && isNum(raw.y) && raw.x >= 0 && raw.x <= 1 && raw.y >= 0 && raw.y <= 1 ? { x: raw.x, y: raw.y } : null;
}

function readElement(raw: unknown, where: string, errors: string[]): SurveyElement | null {
  if (!isObj(raw)) { errors.push(`${where} : element illisible`); return null; }
  const at = `${where}, element ${isStr(raw.id) ? raw.id : '?'}`;
  const before = errors.length;
  if (!isStr(raw.id) || !ID.test(raw.id)) errors.push(`${at} : id invalide (minuscules, chiffres, tirets)`);
  if (!SURVEY_ELEMENT_TYPES.includes(raw.type)) errors.push(`${at} : type inconnu "${raw.type}"`);
  const pts = Array.isArray(raw.points) ? raw.points.map(readPoint) : null;
  if (!pts || pts.some(p => !p)) errors.push(`${at} : points absents ou hors de l'image (0..1)`);
  else if (SURVEY_ELEMENT_TYPES.includes(raw.type) && pts.length !== pointsFor(raw.type)) errors.push(`${at} : ${pointsFor(raw.type)} point(s) attendu(s), ${pts.length} recu(s)`);
  if (raw.variant !== undefined) {
    const ok = raw.type === 'window' ? WINDOW_TYPES.includes(raw.variant) : raw.type === 'door' ? DOOR_TYPES.includes(raw.variant) : false;
    if (!ok) errors.push(`${at} : variante "${raw.variant}" inconnue pour ce type`);
  }
  if (raw.color !== undefined && !(isStr(raw.color) && COLOR.test(raw.color))) errors.push(`${at} : couleur invalide (#rrggbb)`);
  if (raw.depth !== undefined && !(isNum(raw.depth) && raw.depth > 0 && raw.depth <= 150)) errors.push(`${at} : profondeur invalide (cm)`);
  if (raw.confidence !== undefined && !CONFIDENCE.includes(raw.confidence)) errors.push(`${at} : confiance haute, moyenne ou basse`);
  let measured: SurveyElement['measured'];
  if (raw.measured !== undefined) {
    if (!isObj(raw.measured)) errors.push(`${at} : cotes mesurees illisibles`);
    else {
      measured = {};
      for (const k of ['left', 'width', 'height', 'bottom'] as const) {
        const v = raw.measured[k];
        if (v === undefined || v === null) continue;
        if (!isNum(v) || v < 0) errors.push(`${at} : cote mesuree ${k} invalide`);
        else measured[k] = v;
      }
    }
  }
  if (errors.length > before) return null;
  const el: SurveyElement = { id: raw.id, type: raw.type, points: pts as Pt[], label: isStr(raw.label) && raw.label.trim() ? raw.label : raw.id };
  if (raw.confidence !== undefined) el.confidence = raw.confidence;
  if (isStr(raw.remark)) el.remark = raw.remark;
  if (raw.variant !== undefined) el.variant = raw.variant;
  if (raw.depth !== undefined) el.depth = raw.depth;
  if (raw.depthMeasured === true) el.depthMeasured = true;
  if (raw.color !== undefined) el.color = raw.color.toLowerCase();
  if (measured && Object.keys(measured).length) el.measured = measured;
  return el;
}

function readReference(raw: unknown, where: string, errors: string[]): RefPoint | null {
  if (!isObj(raw)) { errors.push(`${where} : point de reference illisible`); return null; }
  const img = readPoint(raw.img);
  const corner = raw.corner !== undefined ? raw.corner : undefined;
  const atOk = isObj(raw.at) && isNum(raw.at.u) && isNum(raw.at.v);
  if (!img) { errors.push(`${where} : point de reference hors de l'image (0..1)`); return null; }
  if ((corner !== undefined) === (raw.at !== undefined) || (corner !== undefined && !CORNERS.includes(corner)) || (raw.at !== undefined && !atOk)) {
    errors.push(`${where} : point de reference avec un coin (BG, BD, HD, HG) ou une position { u, v } connue, pas les deux`);
    return null;
  }
  return corner !== undefined ? { img, corner } : { img, at: { u: raw.at.u, v: raw.at.v } };
}

function readPhoto(raw: unknown, errors: string[]): SurveyPhoto | null {
  if (!isObj(raw) || !isStr(raw.file) || !raw.file.trim()) { errors.push('photo sans nom de fichier'); return null; }
  const where = `photo ${raw.file}`, before = errors.length;
  if (!['wall', 'diagonal', 'detail'].includes(raw.view)) errors.push(`${where} : vue wall, diagonal ou detail`);
  if (raw.view === 'wall') {
    if (!isStr(raw.wallId) || !raw.wallId) errors.push(`${where} : vue de mur sans wallId`);
    if (typeof raw.startOnLeft !== 'boolean') errors.push(`${where} : startOnLeft (A a gauche sur la photo) manquant`);
    // Une photo en cours de calage peut avoir moins de 4 points ; une photo validee en a exactement 4.
    if (!Array.isArray(raw.reference) || raw.reference.length > 4 || (raw.validated === true && raw.reference.length !== 4)) errors.push(`${where} : 4 points de reference attendus`);
  }
  const reference = Array.isArray(raw.reference) ? raw.reference.map((r: unknown) => readReference(r, where, errors)) : [];
  const elements = Array.isArray(raw.elements) ? raw.elements.map((e: unknown) => readElement(e, where, errors)) : [];
  if (raw.elements !== undefined && !Array.isArray(raw.elements)) errors.push(`${where} : elements doit etre une liste`);
  if (raw.image !== undefined && !(isObj(raw.image) && isStr(raw.image.name) && isStr(raw.image.data))) errors.push(`${where} : image illisible`);
  if (errors.length > before) return null;
  const photo: SurveyPhoto = { file: raw.file, view: raw.view, reference: reference as RefPoint[], elements: elements as SurveyElement[] };
  if (raw.view === 'wall' || isStr(raw.wallId)) photo.wallId = raw.wallId;
  if (typeof raw.startOnLeft === 'boolean') photo.startOnLeft = raw.startOnLeft;
  if (raw.image) photo.image = { name: raw.image.name, data: raw.image.data };
  if (raw.validated === true) photo.validated = true;
  return photo;
}

/** Lit un releve (brouillon de Claude ou releve enregistre) ; chaque erreur nomme la photo et l'element. */
export function parseSurvey(raw: unknown): { survey: Survey | null; errors: string[] } {
  const errors: string[] = [];
  if (!isObj(raw)) return { survey: null, errors: ['le releve doit etre un objet JSON'] };
  if (raw.version !== 1) errors.push('version 1 attendue');
  if (!isStr(raw.id) || !ID.test(raw.id)) errors.push('id du releve invalide (minuscules, chiffres, tirets)');
  if (!isStr(raw.floorId) || !raw.floorId) errors.push('floorId manquant');
  if (raw.roomId !== undefined && !isStr(raw.roomId)) errors.push('roomId invalide');
  if (raw.ceilingHeight !== undefined && raw.ceilingHeight !== null && !(isNum(raw.ceilingHeight) && raw.ceilingHeight >= 150 && raw.ceilingHeight <= 400)) {
    errors.push('hauteur sous plafond entre 150 et 400 cm');
  }
  if (!Array.isArray(raw.photos)) errors.push('photos doit etre une liste');
  const photos = (Array.isArray(raw.photos) ? raw.photos : []).map((p: unknown) => readPhoto(p, errors));
  const seen = new Map<string, SurveyElementType>();
  for (const p of photos) for (const e of p?.elements ?? []) {
    const t = seen.get(e.id);
    if (t && t !== e.type) errors.push(`photo ${p!.file}, element ${e.id} : meme id qu'un element de type ${t} d'une autre photo`);
    else seen.set(e.id, e.type);
  }
  const measures = (Array.isArray(raw.measures) ? raw.measures : [])
    .filter((m: unknown): m is { what: string; why?: unknown } => isObj(m) && isStr(m.what))
    .map((m: { what: string; why?: unknown }) => ({ what: m.what, why: isStr(m.why) ? m.why : '' }));
  if (errors.length) return { survey: null, errors };
  const survey: Survey = { version: 1, id: raw.id, name: isStr(raw.name) && raw.name.trim() ? raw.name : raw.id, floorId: raw.floorId, photos: photos as SurveyPhoto[], measures };
  if (isStr(raw.roomId) && raw.roomId) survey.roomId = raw.roomId;
  if (isNum(raw.ceilingHeight)) survey.ceilingHeight = raw.ceilingHeight;
  if (isObj(raw.applied)) survey.applied = Object.fromEntries(Object.entries(raw.applied).filter(([, v]) => isStr(v))) as Record<string, string>;
  return { survey, errors };
}

type WithSurveys = Project & { atelierSurveys?: unknown };

/** Releves enregistres dans le projet (cle racine `atelierSurveys`) ; les entrees illisibles sont ignorees. */
export function readSurveys(project: Project): Survey[] {
  const raw = (project as WithSurveys).atelierSurveys;
  return (Array.isArray(raw) ? raw : []).map(s => parseSurvey(s).survey).filter((s): s is Survey => !!s);
}

/** Copie du projet ou le releve de meme id est remplace (ou ajoute) ; les autres entrees restent intactes. */
export function writeSurvey(project: Project, survey: Survey): Project {
  // Les autres entrees sont gardees telles quelles, meme illisibles : rien ne disparait en silence.
  const raw = (project as WithSurveys).atelierSurveys;
  const others = (Array.isArray(raw) ? raw : []).filter(s => !(isObj(s) && s.id === survey.id));
  return { ...project, atelierSurveys: [...others, survey] } as Project;
}

export const planId = (survey: Survey, elementId: string) => `survey-${survey.id}-${elementId}`;
