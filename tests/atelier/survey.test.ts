import { describe, expect, it } from 'vitest';
import { applyH, homography, type Pt } from '$lib/atelier/survey/homography';
import { averageColor, findWallCorner, refineCorner, refineWallCorner, toGray, type Gray } from '$lib/atelier/survey/image';

// Camera de test : face de mur 390 x 250 cm vue en perspective dans une image 1600 x 1000.
export const FACE: Pt[] = [{ x: 0, y: 0 }, { x: 390, y: 0 }, { x: 390, y: 250 }, { x: 0, y: 250 }];
export const PX: Pt[] = [{ x: 112, y: 903 }, { x: 1490, y: 860 }, { x: 1385, y: 95 }, { x: 160, y: 150 }];

describe('survey homography', () => {
  it('maps four points onto themselves as the identity', () => {
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }];
    const h = homography(pts, pts);
    for (const p of [...pts, { x: 3, y: 4 }]) {
      const q = applyH(h, p);
      expect(q.x).toBeCloseTo(p.x, 9);
      expect(q.y).toBeCloseTo(p.y, 9);
    }
  });

  it('round-trips wall points through the test camera', () => {
    const hc = homography(FACE, PX), back = homography(PX, FACE);
    for (const p of [{ x: 150, y: 90 }, { x: 270, y: 215 }]) {
      const q = applyH(back, applyH(hc, p));
      expect(q.x).toBeCloseTo(p.x, 6);
      expect(q.y).toBeCloseTo(p.y, 6);
    }
  });

  it('refuses collinear points', () => {
    const bad = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 0, y: 5 }];
    expect(() => homography(bad, FACE)).toThrow(/alignes/);
    expect(() => homography(FACE, bad)).toThrow(/alignes/);
  });
});

function squareImage(): { width: number; height: number; data: Uint8ClampedArray } {
  const width = 200, height = 200, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = x >= 60 && x <= 139 && y >= 60 && y <= 139 ? 255 : 0, i = (y * width + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  return { width, height, data };
}

describe('survey image', () => {
  it('refines a corner clicked a few pixels off', () => {
    const p = refineCorner(toGray(squareImage()), { x: 65, y: 57 });
    expect(p).not.toBeNull();
    expect(Math.hypot(p!.x - 60, p!.y - 60)).toBeLessThan(1.5);
  });

  it('returns null on a flat image', () => {
    const img = { width: 50, height: 50, data: new Uint8ClampedArray(50 * 50 * 4).fill(128) };
    expect(refineCorner(toGray(img), { x: 25, y: 25 })).toBeNull();
  });

  it('averages the colour of a rectangle', () => {
    const width = 10, height = 10, data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (x < 5) data[i] = 255; else data[i + 2] = 255;
      data[i + 3] = 255;
    }
    expect(averageColor({ width, height, data }, { x0: 0, y0: 0, x1: 4, y1: 9 })).toBe('#ff0000');
  });
});

// Coin de piece de synthese, vu de l'interieur : face du mur, mur voisin, sol (ou plafond) et plinthe, avec arete du
// coin legerement inclinee, bords anti-aliases (4 x 4 sous-echantillons) et bruit deterministe. Repere canonique d'un
// coin BG (lx vers la droite, ly vers le bas, coin en 0) ; un coin HD s'obtient en retournant les deux axes.
interface CornerScene {
  corner: 'BG' | 'BD' | 'HD' | 'HG'; q: Pt; wall: number; side: number; beyond: number; plinth: number;
  plinthWall?: number; plinthSide?: number; planks?: number; floorLine?: number; noise?: number; size?: number;
  width?: number; scale?: number;      // image plus large que haute ; scale : toutes les longueurs de la scene multipliees
}
function cornerScene(s: CornerScene): Gray {
  const size = s.size ?? 220, width = s.width ?? size, sc = s.scale ?? 1, data = new Float32Array(width * size);
  const fx = s.corner.endsWith('G') ? 1 : -1, fy = s.corner.startsWith('B') ? 1 : -1;
  const value = (x: number, y: number) => {
    const lx = (fx * (x - s.q.x)) / sc, ly = (fy * (y - s.q.y)) / sc;
    const face = lx > -0.06 * ly, edge = face ? 0.04 * lx : -0.7 * lx;
    const plank = s.planks && Math.floor((ly - 0.04 * lx) / 9) % 2;                // lames paralleles au mur
    const joint = s.floorLine !== undefined && face && Math.abs(ly - 0.04 * lx - s.floorLine) < 1.5;
    if (ly > edge) return s.beyond + (plank ? s.planks ?? 0 : 0) + (joint ? 12 : 0);
    if (ly > edge - s.plinth) return face ? s.plinthWall ?? 235 : s.plinthSide ?? 228;
    return face ? s.wall : s.side;
  };
  let seed = 12345;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let y = 0; y < size; y++) for (let x = 0; x < width; x++) {
    let v = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v += value(x + (i + 0.5) / 4 - 0.5, y + (j + 0.5) / 4 - 0.5);
    data[y * width + x] = v / 16 + (s.noise ?? 2) * (rand() + rand() + rand() - 1.5) * 2;
  }
  return { width, height: size, data };
}
const nearPt = (p: Pt | null, q: Pt, tol: number) => p !== null && Math.hypot(p.x - q.x, p.y - q.y) <= tol;

describe('survey wall corner (intersection des aretes)', () => {
  const Q = { x: 100.3, y: 140.6 };
  const bottom = { corner: 'BG' as const, q: Q, wall: 200, side: 186, beyond: 110, plinth: 10, planks: 10 };

  it('intersects the wall edges instead of stopping on the top of the plinth', () => {
    const img = cornerScene(bottom);
    for (const d of [{ x: 4, y: -12 }, { x: 15, y: -18 }, { x: -10, y: 8 }]) {
      expect(refineWallCorner(img, { x: Q.x + d.x, y: Q.y + d.y }, 'BG')).toSatisfy((p: Pt | null) => nearPt(p, Q, 1));
    }
  });

  it('does not fall back on the top of a high plinth when the floor corner is out of reach', () => {
    const img = cornerScene({ ...bottom, plinth: 28 }), click = { x: Q.x + 2, y: Q.y - 36 };
    expect(refineWallCorner(img, click, 'BG', 32)).toBeNull();
    expect(refineWallCorner(img, click, 'BG', 40)).toSatisfy((p: Pt | null) => nearPt(p, Q, 1));
  });

  it('ignores a floor joint that ends just short of the corner', () => {
    // Plinthe fine de meme teinte sur les deux murs (pas d'arete entre elles) et joint du sol 6 px sous le coin.
    const img = cornerScene({ ...bottom, plinth: 4, plinthSide: 235, planks: 0, floorLine: 6 });
    for (const d of [{ x: 12, y: 12 }, { x: 25, y: 12 }, { x: 0, y: 20 }]) {
      expect(refineWallCorner(img, { x: Q.x + d.x, y: Q.y + d.y }, 'BG')).toSatisfy((p: Pt | null) => nearPt(p, Q, 1));
    }
  });

  it('works on a full-size phone photo by bringing the area to about 2000 px', () => {
    const q = { x: 1700.6, y: 240.4 };
    const img = cornerScene({ ...bottom, q, width: 3200, size: 340, scale: 2 }), click = { x: q.x + 34, y: q.y - 36 };
    expect(refineWallCorner(img, click, 'BG')).toBeNull();                       // 50 px : hors d'atteinte
    expect(findWallCorner(img, click, 'BG')).toSatisfy((p: Pt | null) => nearPt(p, q, 2));
    expect(findWallCorner(cornerScene(bottom), { x: Q.x + 17, y: Q.y - 18 }, 'BG')).toSatisfy((p: Pt | null) => nearPt(p, Q, 1));
  });

  it('finds the corner from a click 25 px away', () => {
    const img = cornerScene(bottom);
    expect(refineCorner(img, { x: Q.x + 17, y: Q.y - 18 })).not.toSatisfy((p: Pt | null) => nearPt(p, Q, 2));
    for (const d of [{ x: -18, y: 17 }, { x: 25, y: 0 }, { x: 17, y: -18 }, { x: 0, y: -25 }]) {
      expect(refineWallCorner(img, { x: Q.x + d.x, y: Q.y + d.y }, 'BG')).toSatisfy((p: Pt | null) => nearPt(p, Q, 1));
    }
  });

  it('finds a low-contrast ceiling corner', () => {
    const q = { x: 118.7, y: 84.2 };
    const img = cornerScene({ corner: 'HD', q, wall: 200, side: 193, beyond: 214, plinth: 0, noise: 3 });
    for (const d of [{ x: 20, y: 10 }, { x: -15, y: 15 }, { x: -5, y: -20 }]) {
      expect(refineWallCorner(img, { x: q.x + d.x, y: q.y + d.y }, 'HD')).toSatisfy((p: Pt | null) => nearPt(p, q, 1.5));
    }
  });

  it('returns null rather than a guess when no two wall edges meet near the click', () => {
    const flat = { width: 120, height: 120, data: new Float32Array(120 * 120).fill(128) };
    expect(refineWallCorner(flat, { x: 60, y: 60 }, 'BG')).toBeNull();
    const step = { width: 120, height: 120, data: Float32Array.from({ length: 120 * 120 }, (_, i) => (Math.floor(i / 120) > 70 ? 90 : 200)) };
    expect(refineWallCorner(step, { x: 60, y: 65 }, 'BG')).toBeNull();
    expect(refineWallCorner(cornerScene(bottom), { x: Q.x + 70, y: Q.y - 70 }, 'BG')).toBeNull();
  });
});

import { parseSurvey, readSurveys, writeSurvey, type Survey } from '$lib/atelier/survey/model';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from '../fixtures/project';

const corners = () => [
  { img: { x: 0.07, y: 0.9 }, corner: 'BG' }, { img: { x: 0.93, y: 0.86 }, corner: 'BD' },
  { img: { x: 0.86, y: 0.1 }, corner: 'HD' }, { img: { x: 0.1, y: 0.15 }, corner: 'HG' },
];
function draft(elements: unknown[] = [], extraPhotos: unknown[] = []): any {
  return {
    version: 1, id: 's', name: 'Salon', floorId: 'f', photos: [{
      file: 'mur-nord.jpg', view: 'wall', wallId: 'w1', startOnLeft: true, reference: corners(),
      elements: elements.length ? elements : [
        { id: 'f1', type: 'window', points: [{ x: 0.4, y: 0.6 }, { x: 0.6, y: 0.3 }], label: 'Fenetre' },
        { id: 'p1', type: 'outlet', points: [{ x: 0.2, y: 0.8 }], label: 'Prise' },
      ],
    }, ...extraPhotos], measures: [{ what: 'Largeur de la fenetre', why: 'etalon' }],
  };
}

describe('survey model', () => {
  it('reads a valid minimal draft', () => {
    const r = parseSurvey(draft());
    expect(r.errors).toEqual([]);
    expect(r.survey?.photos[0].elements).toHaveLength(2);
  });

  it('names photo and element in its errors', () => {
    const e = parseSurvey(draft([{ id: 'r1', type: 'radiateur', points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }], label: 'R' }])).errors;
    expect(e.join('\n')).toMatch(/photo mur-nord\.jpg.*element r1/);
    expect(parseSurvey(draft([{ id: 'p1', type: 'outlet', points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }], label: 'P' }])).errors).not.toEqual([]);
    expect(parseSurvey(draft([{ id: 'p1', type: 'outlet', points: [{ x: 1.2, y: 0.1 }], label: 'P' }])).errors).not.toEqual([]);
    expect(parseSurvey(draft([{ id: 'f1', type: 'window', variant: 'tilt', points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }], label: 'F' }])).errors).not.toEqual([]);
    const noWall = draft(); delete noWall.photos[0].wallId;
    expect(parseSurvey(noWall).errors).not.toEqual([]);
    const twice = draft(undefined, [{ file: 'b.jpg', view: 'wall', wallId: 'w1', startOnLeft: true, reference: corners(),
      elements: [{ id: 'f1', type: 'door', points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }], label: 'Porte' }] }]);
    expect(parseSurvey(twice).errors.join('\n')).toMatch(/f1/);
    expect(parseSurvey('nope')).toEqual({ survey: null, errors: expect.any(Array) });
    expect(parseSurvey('nope').errors.length).toBeGreaterThan(0);
  });

  it('stores surveys under a root key that survives readProject', () => {
    const s = parseSurvey(draft()).survey as Survey;
    const once = writeSurvey(roomProject(), s);
    expect(readSurveys(readProject(once))).toEqual([s]);
    expect(readSurveys(writeSurvey(once, { ...s, name: 'Salon 2' }))).toHaveLength(1);
  });
});

import { alongDistance, faceInsets, placements, surveyChecks, surveyIssues, wallFrame } from '$lib/atelier/survey/wall';
import type { Project } from '$lib/models/types';

/** Etage de test : piece r de 400 x 300 (murs w1..w4, epaisseur 10, hauteur 250). */
function surveyProject(): Project {
  const p = roomProject();
  const pts = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  const f = p.floors[0];
  f.walls = pts.map((start, i) => ({ id: `w${i + 1}`, start, end: pts[(i + 1) % 4], thickness: 10, height: 250, color: '#eeeeee' }));
  f.rooms = [{ id: 'r', name: 'Salon', walls: ['w1', 'w2', 'w3', 'w4'], floorTexture: 'wood', area: 12 }];
  f.doors = []; f.windows = []; f.furniture = [];
  f.id = 'f0'; p.activeFloorId = 'f0';
  return p;
}
/** Meme etage avec une seconde piece r2 au nord de w1 (murs w5, w6, w7) : la face nord de w1 fait aussi 390 cm. */
function mirrorProject(): Project {
  const p = surveyProject(), f = p.floors[0];
  f.walls.push({ id: 'w5', start: { x: 400, y: 0 }, end: { x: 400, y: -300 }, thickness: 10, height: 250, color: '#eeeeee' },
    { id: 'w6', start: { x: 0, y: -300 }, end: { x: 0, y: 0 }, thickness: 10, height: 250, color: '#eeeeee' },
    { id: 'w7', start: { x: 400, y: -300 }, end: { x: 0, y: -300 }, thickness: 10, height: 250, color: '#eeeeee' });
  f.rooms.push({ id: 'r2', name: 'Chambre', walls: ['w1', 'w5', 'w7', 'w6'], floorTexture: 'wood', area: 12 });
  return p;
}
const HC = homography(FACE, PX);
/** Point de la face (u, v en cm) vu par la camera de test, en coordonnees normalisees. */
const seen = (u: number, v: number) => { const q = applyH(HC, { x: u, y: v }); return { x: q.x / 1600, y: q.y / 1000 }; };
const wallCorners = () => [
  { img: seen(0, 0), corner: 'BG' as const }, { img: seen(390, 0), corner: 'BD' as const },
  { img: seen(390, 250), corner: 'HD' as const }, { img: seen(0, 250), corner: 'HG' as const },
];
const rect = (id: string, type: string, l: number, r: number, b: number, t: number, extra: object = {}) =>
  ({ id, type, label: id, points: [seen(l, b), seen(r, t)], ...extra });
const spot = (id: string, type: string, u: number, v: number, extra: object = {}) => ({ id, type, label: id, points: [seen(u, v)], ...extra });
function wallSurvey(elements: unknown[], photo: object = {}, extra: object = {}, project = surveyProject()): Survey {
  const r = parseSurvey({ version: 1, id: 's', name: 'Salon', floorId: project.floors[0].id, measures: [], ...extra,
    photos: [{ file: 'nord.jpg', view: 'wall', wallId: 'w1', startOnLeft: true, reference: wallCorners(), elements, validated: true, ...photo }] });
  if (!r.survey) throw new Error(r.errors.join('\n'));
  return r.survey;
}
const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe('survey wall frame', () => {
  it('finds the interior face insets', () => {
    const p = surveyProject(), f = p.floors[0];
    expect(faceInsets(f, f.walls[0], { x: 0, y: 1 })).toEqual({ start: 5, end: 5 });
    const outside = faceInsets(f, f.walls[0], { x: 0, y: -1 }); // face exterieure : depasse les angles
    near(outside.start, -5, 1e-9); near(outside.end, -5, 1e-9);
    f.walls = f.walls.filter(w => w.id !== 'w4');
    expect(faceInsets(f, f.walls[0], { x: 0, y: 1 })).toEqual({ start: 0, end: 5 });
  });

  it('builds the frame on the room side given by the photo direction', () => {
    const f = mirrorProject().floors[0];
    const left = wallFrame(f, 'w1', true), right = wallFrame(f, 'w1', false);
    if (typeof left === 'string' || typeof right === 'string') throw new Error('frame');
    expect(left.face).toBe(390);
    expect(left.normal).toEqual({ x: 0, y: 1 });
    expect(right.normal).toEqual({ x: 0, y: -1 });
    expect(alongDistance(left, 210)).toBe(215);
    expect(alongDistance(right, 210)).toBe(185);
    f.walls[0].curvePoint = { x: 200, y: -40 };
    expect(typeof wallFrame(f, 'w1', true)).toBe('string');
    delete f.walls[0].curvePoint;
    f.walls[0].startHeight = 250; f.walls[0].endHeight = 230;
    expect(typeof wallFrame(f, 'w1', true)).toBe('string');
  });
});

describe('survey placements', () => {
  it('deduces a window from the test camera', () => {
    const { items, issues } = placements(surveyProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215)]));
    expect(issues).toEqual([]);
    const d = items[0].deduced as any;
    near(d.left, 150, 0.1); near(d.right, 270, 0.1); near(d.bottom, 90, 0.1); near(d.top, 215, 0.1);
  });

  it('gives the same window from a partial photo calibrated on an A4 sheet', () => {
    const a4 = [[40, 100], [61, 100], [61, 129.7], [40, 129.7]].map(([u, v]) => ({ img: seen(u, v), at: { u, v } }));
    const { items, issues } = placements(surveyProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215)], { reference: a4 }));
    expect(issues).toEqual([]);
    const d = items[0].deduced as any;
    near(d.left, 150, 0.5); near(d.right, 270, 0.5); near(d.bottom, 90, 0.5); near(d.top, 215, 0.5);
  });

  it('averages an element seen on two photos and prefers measured values', () => {
    const s = parseSurvey({ version: 1, id: 's', name: 'S', floorId: surveyProject().floors[0].id, measures: [], photos: [
      { file: 'a.jpg', view: 'wall', wallId: 'w1', startOnLeft: true, reference: wallCorners(), validated: true, elements: [rect('f1', 'window', 150, 270, 90, 215)] },
      { file: 'b.jpg', view: 'wall', wallId: 'w1', startOnLeft: true, reference: wallCorners(), validated: true, elements: [rect('f1', 'window', 150, 274, 90, 215)] },
    ] }).survey!;
    const { items } = placements(surveyProject(), s);
    const d = items[0].deduced as any;
    near(d.right - d.left, 122, 0.1);
    const photos = surveyChecks(items).find(c => c.field === 'photos')!;
    near(photos.delta, 4, 0.1); expect(photos.remeasure).toBe(true);
    s.photos[0].elements[0].measured = { width: 121 };
    s.photos[1].elements[0].measured = { width: 121 };
    const again = placements(surveyProject(), s).items[0];
    near((again.placed as any).right - (again.placed as any).left, 121, 1e-9);
    const w = surveyChecks([again]).find(c => c.field === 'width')!;
    near(w.delta, 1, 0.1); expect(w.remeasure).toBe(false);
  });

  it('checks doors, overlaps, bounds and the room side', () => {
    const p = surveyProject();
    const issuesOf = (els: unknown[], photo: object = {}, extra: object = {}) => {
      const s = wallSurvey(els, photo, extra);
      const r = placements(p, s);
      return [...r.issues, ...surveyIssues(p, s, r.items)].join('\n');
    };
    expect(issuesOf([rect('d1', 'door', 300, 383, 3, 204)])).toBe('');
    expect(issuesOf([rect('d1', 'door', 300, 383, 8, 204, { label: 'Porte entree' })])).toMatch(/Porte entree/);
    expect(issuesOf([rect('f1', 'window', 100, 200, 90, 215), rect('f2', 'window', 180, 260, 90, 215)])).toMatch(/chevauch/);
    expect(issuesOf([rect('f1', 'window', 380, 420, 90, 215)])).toMatch(/hors du mur/);
    expect(issuesOf([rect('f1', 'window', 150, 270, 90, 215)], { startOnLeft: false }, { roomId: 'r' })).toMatch(/contredit la piece/);
    expect(issuesOf([rect('c1', 'wall-color', 10, 50, 150, 200, { label: 'Fond' })])).toMatch(/Fond \(.*\) : couleur non echantillonnee/);
    expect(issuesOf([rect('f1', 'window', 150, 270, 90, 215)], {}, { roomId: 'r' })).toBe('');
  });
});

import { planSurvey } from '$lib/atelier/survey/apply';

function applied(project: Project, survey: Survey, force?: string[]) {
  const r = planSurvey(project, survey, force ? { force } : undefined);
  if (!r.ok) throw new Error(r.issues.join('\n'));
  return r;
}
const f0 = (p: Project) => p.floors[0];
const item = (p: Project, id: string) => f0(p).furniture.find(i => i.id === id) as any;

describe('survey application', () => {
  it('places a window on its wall, mirrored when A is on the right', () => {
    const w = f0(applied(surveyProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215)])).project).windows[0];
    expect(w).toMatchObject({ id: 'survey-s-f1', wallId: 'w1', position: 0.5375, width: 120, height: 125, sillHeight: 90, type: 'standard' });
    const m = f0(applied(mirrorProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215)], { startOnLeft: false })).project).windows[0];
    expect(m.position).toBe(0.4625);
  });

  it('places a radiator as a surveyed object against the wall, on the room side', () => {
    const r = item(applied(surveyProject(), wallSurvey([rect('rad1', 'radiator', 40, 120, 15, 75)])).project, 'survey-s-rad1');
    expect(r.catalogId).toBe('atelier');
    expect(r.position).toEqual({ x: 85, y: 10 });
    expect(r.rotation).toBe(0);
    expect(r.atelier.template).toEqual({ id: 'survey-object', params: { width: 800, height: 600, depth: 100, elevation: 150, color: '#d1d5db' } });
    const m = item(applied(mirrorProject(), wallSurvey([rect('rad1', 'radiator', 40, 120, 15, 75)], { startOnLeft: false })).project, 'survey-s-rad1');
    expect(m.position).toEqual({ x: 315, y: -10 });
    expect(m.rotation).toBe(180);
  });

  it('places an outlet symbol with its height in the note', () => {
    const o = item(applied(surveyProject(), wallSurvey([spot('p1', 'outlet', 60, 30)])).project, 'survey-s-p1');
    expect(o).toMatchObject({ catalogId: 'sym_outlet', position: { x: 65, y: 12.5 }, rotation: 0 });
    expect(o.details.note).toBe('Releve photo : hauteur 30 cm (estimee)');
    const m = item(applied(surveyProject(), wallSurvey([spot('p1', 'outlet', 60, 30, { measured: { bottom: 31 } })])).project, 'survey-s-p1');
    expect(m.details.note).toBe('Releve photo : hauteur 31 cm (mesuree)');
  });

  it('paints the room side of the wall and sets the ceiling height', () => {
    const zone = rect('c1', 'wall-color', 10, 50, 150, 200, { color: '#e0d8c8' });
    expect(f0(applied(surveyProject(), wallSurvey([zone])).project).walls[0].interiorColor).toBe('#e0d8c8');
    expect(f0(applied(mirrorProject(), wallSurvey([zone], { startOnLeft: false })).project).walls[0].exteriorColor).toBe('#e0d8c8');
    const p = applied(surveyProject(), wallSurvey([spot('p1', 'outlet', 60, 30)], {}, { roomId: 'r', ceilingHeight: 252 })).project;
    expect(f0(p).walls.map(w => w.height)).toEqual([252, 252, 252, 252]);
    expect(f0(p).rooms[0].details?.ceilingHeight).toBe(252);
  });

  it('replays without change, keeps hand edits and can retake them', () => {
    const first = applied(surveyProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215), spot('p1', 'outlet', 60, 30)]));
    const stored = readSurveys(first.project)[0];
    const again = applied(first.project, stored);
    expect(again.report).toMatchObject({ created: [], updated: [], removed: [] });
    expect(JSON.stringify(again.project)).toBe(JSON.stringify(first.project));

    const moved = structuredClone(first.project);
    f0(moved).windows[0].position = 0.6;
    const shifted = { ...stored, photos: [{ ...stored.photos[0], elements: [rect('f1', 'window', 160, 280, 90, 215) as any, stored.photos[0].elements[1]] }] };
    const kept = applied(moved, shifted);
    expect(f0(kept.project).windows[0].position).toBe(0.6);
    expect(kept.report.kept).toEqual([{ key: 'survey-s-f1', label: 'f1', reason: 'modifie' }]);
    expect(f0(applied(moved, shifted, ['survey-s-f1']).project).windows[0].position).toBe(0.5625);

    const deleted = structuredClone(first.project);
    f0(deleted).windows = [];
    const gone = applied(deleted, stored);
    expect(f0(gone.project).windows).toEqual([]);
    expect(gone.report.kept).toEqual([{ key: 'survey-s-f1', label: 'f1', reason: 'supprime' }]);

    const without = { ...stored, photos: [{ ...stored.photos[0], elements: [stored.photos[0].elements[1]] }] };
    const removed = applied(first.project, without);
    expect(f0(removed.project).windows).toEqual([]);
    expect(removed.report.removed).toEqual(['survey-s-f1']);
  });

  it('applies nothing when an issue remains', () => {
    const p = surveyProject(), before = JSON.stringify(p);
    const r = planSurvey(p, wallSurvey([rect('d1', 'door', 300, 383, 8, 204)]));
    expect(r.ok).toBe(false);
    expect(JSON.stringify(p)).toBe(before);
    const noColor = planSurvey(p, wallSurvey([rect('c1', 'wall-color', 10, 50, 150, 200)]));
    expect(noColor.ok ? [] : noColor.issues.join('\n')).toMatch(/couleur non echantillonnee/);
  });
});

describe('survey application : revue finale', () => {
  it('leaves the elements of another survey whose id starts the same', () => {
    const other = applied(surveyProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215)], {}, { id: 's-2' })).project;
    const mine = applied(other, wallSurvey([spot('p1', 'outlet', 60, 30)]));
    expect(f0(mine.project).windows.map(w => w.id)).toEqual(['survey-s-2-f1']);
    expect(mine.report.removed).toEqual([]);
  });

  it('refuses an id already taken in the plan by an element it did not place', () => {
    const other = applied(surveyProject(), wallSurvey([rect('f1', 'window', 150, 270, 90, 215)], {}, { id: 's-2' })).project;
    const r = planSurvey(other, wallSurvey([rect('2-f1', 'window', 20, 100, 90, 215, { label: 'Fenetre gauche' })]));
    expect(r.ok ? '' : r.issues.join('\n')).toMatch(/Fenetre gauche.*deja utilise/);
  });

  it('replays against the survey stored in the project, not a stale copy', () => {
    const s = wallSurvey([rect('f1', 'window', 150, 270, 90, 215)]);
    const first = applied(surveyProject(), s).project;
    const undone = writeSurvey(surveyProject(), s); // annulation : le plan et le releve stocke reviennent ensemble
    const stale = readSurveys(first)[0];
    const again = applied(undone, stale);
    expect(again.report.created).toEqual(['survey-s-f1']);
    expect(again.report.kept).toEqual([]);
  });

  it('keeps a door swing set by hand when the door is updated', () => {
    const first = applied(surveyProject(), wallSurvey([rect('d1', 'door', 300, 383, 0, 204)])).project;
    f0(first).doors[0].swingDirection = 'right'; f0(first).doors[0].flipSide = true;
    const stored = readSurveys(first)[0];
    const moved = { ...stored, photos: [{ ...stored.photos[0], elements: [rect('d1', 'door', 290, 373, 0, 204) as any] }] };
    const d = f0(applied(first, moved).project).doors[0];
    expect(d.position).toBeCloseTo(0.8413, 4);
    expect(d).toMatchObject({ swingDirection: 'right', flipSide: true });
  });
});

describe('survey model : revue finale', () => {
  it('reads a photo still being set up (fewer than 4 reference points) but not a validated one', () => {
    const d = draft();
    d.photos[0].reference = corners().slice(0, 3);
    expect(parseSurvey(d).errors).toEqual([]);
    d.photos[0].validated = true;
    expect(parseSurvey(d).errors.join('\n')).toMatch(/mur-nord\.jpg : 4 points de reference attendus/);
  });

  it('never drops an unreadable stored survey when writing another one', () => {
    const s = parseSurvey(draft()).survey as Survey;
    const broken = { ...structuredClone(s), id: 'casse', version: 2 };
    const p = { ...roomProject(), atelierSurveys: [broken] } as Project;
    const out = (writeSurvey(p, s) as any).atelierSurveys;
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual(broken);
  });
});

describe('survey wall frame : jonctions et angles (revue finale)', () => {
  const wall = (id: string, x0: number, y0: number, x1: number, y1: number, thickness: number) =>
    ({ id, start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness, height: 250, color: '#eeeeee' });
  const floorOf = (...walls: any[]) => ({ ...surveyProject().floors[0], walls });
  const down = { x: 0, y: 1 };

  it('stops the face at a partition on a split facade, not at the facade thickness', () => {
    const f = floorOf(wall('W', 0, 0, 0, 300, 20), wall('F1', 0, 0, 200, 0, 20), wall('F2', 200, 0, 400, 0, 20), wall('P', 200, 0, 200, 300, 10));
    const r = faceInsets(f, f.walls[1], down);
    near(r.start, 10, 1e-9); near(r.end, 5, 1e-9);
  });

  it('stops the face of a partition at an unsplit facade it ends on', () => {
    const f = floorOf(wall('F', 0, 0, 400, 0, 20), wall('P', 200, 0, 200, 300, 10));
    const r = faceInsets(f, f.walls[1], { x: -1, y: 0 });
    near(r.start, 10, 1e-9); near(r.end, 0, 1e-9);
  });

  it('extends the face past the axis at a re-entrant corner', () => {
    const f = floorOf(wall('A', 0, 0, 100, 0, 10), wall('B', 100, 0, 100, -100, 10));
    near(faceInsets(f, f.walls[0], down).end, -5, 1e-9);
  });

  it('accounts for a corner that is not square', () => {
    const c = Math.cos(Math.PI / 3), s = Math.sin(Math.PI / 3);
    const f = floorOf(wall('A', 0, 0, 100, 0, 10), wall('B', 100, 0, 100 - 100 * c, 100 * s, 10));
    near(faceInsets(f, f.walls[0], down).end, (5 + 5 * c) / s, 1e-9);
  });
});

describe('survey checks : sens du mur sans piece nommee (revue finale)', () => {
  const issuesOf = (p: Project, photo: object) => {
    const s = wallSurvey([rect('f1', 'window', 150, 270, 90, 215)], photo, {}, p);
    const r = placements(p, s);
    return [...r.issues, ...surveyIssues(p, s, r.items)].join('\n');
  };
  it('flags a wall direction that puts the elements outside every room while a room is on the other side', () => {
    expect(issuesOf(surveyProject(), { startOnLeft: false })).toMatch(/nord\.jpg : le sens du mur semble inverse : la piece Salon est de l'autre cote/);
    expect(issuesOf(surveyProject(), { startOnLeft: true })).toBe('');
  });
  it('says nothing for a partition between two rooms', () => {
    expect(issuesOf(mirrorProject(), { startOnLeft: false })).toBe('');
  });
});
