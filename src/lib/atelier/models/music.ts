import type { Vec3 } from '../types';
import { ball, block, cyl, post, prism, rbox, transform, tube, turned, type Solid } from './kit';
import { shade, smoothLoop, symmetric, roundedRect, type Colors, type ModelDef, type P2 } from './common';

const METAL = '#c9ccd1';

/** Cercle dans le plan de face (x, y) a la profondeur z. */
const faceRing = (cx: number, cy: number, z: number, r: number, n = 16): Vec3[] =>
  Array.from({ length: n }, (_, k) => [cx + r * Math.cos((2 * Math.PI * k) / n), cy + r * Math.sin((2 * Math.PI * k) / n), z] as Vec3);

interface GuitarSpec {
  body: P2[]; bodyDepth: number; top: string; sides: string; neck: string; board: string; head: string;
  neckFrom: number; nutY: number; headOutline: P2[]; headLen: number; binding?: string;
}

/** Manche, touche, frettes, cordes, tete inclinee et mecaniques ; corps extrude ; la guitare debout, dos en z = 0. */
function guitarParts(g: GuitarSpec, extra: Solid[]): Solid[] {
  const zTop = g.bodyDepth, s: Solid[] = [];
  s.push(prism('caisse', g.body, g.bodyDepth - 4, [0, bodyMidY(g.body), (g.bodyDepth - 4) / 2], g.sides, { bevel: 3, finish: 'gloss' }));
  s.push(prism('table', g.body, 4, [0, bodyMidY(g.body), zTop - 2], g.top, { finish: 'gloss' }));
  if (g.binding) s.push(prism('filet', g.body.map(([x, y]) => [x * 1.018, (y - bodyMidY(g.body)) * 1.014 + bodyMidY(g.body)] as P2), 3,
    [0, bodyMidY(g.body), zTop - 3.5], g.binding));
  // Manche et touche.
  s.push(block('manche', [-24, g.neckFrom - 40, zTop - 24], [48, g.nutY - g.neckFrom + 40, 20], g.neck, { finish: 'satin' }));
  const boardFrom = g.neckFrom - (g.binding ? 40 : 110);
  s.push(prism('touche', [[-27, 0], [27, 0], [23, g.nutY - boardFrom], [-23, g.nutY - boardFrom]], 6, [0, (g.nutY + boardFrom) / 2, zTop + 3], g.board));
  const scale = 640;
  for (let n = 1; n <= 20; n++) {
    const y = g.nutY - scale * (1 - Math.pow(2, -n / 12));
    if (y < boardFrom + 8) break;
    s.push(block(`frette-${n}`, [-26 + n * 0.2, y - 1, zTop + 6], [52 - n * 0.4, 2, 1.5], METAL, { finish: 'metal' }));
    if ([3, 5, 7, 9, 12, 15].includes(n)) {
      const yPrev = g.nutY - scale * (1 - Math.pow(2, -(n - 1) / 12));
      s.push(cyl(`repere-${n}`, [0, (y + yPrev) / 2, zTop + 6.2], [7, 1, 7], '#efe6d2', { rot: [90, 0, 0] }));
    }
  }
  s.push(block('sillet', [-24, g.nutY - 4, zTop + 4], [48, 5, 5], '#efe6d2'));
  // Tete inclinee vers l'arriere avec ses mecaniques (trois de chaque cote).
  const head: Solid[] = [prism('tete', g.headOutline, 16, [0, g.nutY + g.headLen / 2, zTop - 8], g.head, { bevel: 2, finish: 'gloss' })];
  for (let k = 0; k < 3; k++) {
    const y = g.nutY + g.headLen * (0.3 + 0.24 * k), half = headHalfWidth(g.headOutline, y - g.nutY - g.headLen / 2);
    for (const side of [-1, 1]) {
      head.push(post(`mecanique-${side < 0 ? 'g' : 'd'}${k}`, [side * (half - 4), y, zTop - 14], [side * (half + 16), y, zTop - 14], 9, METAL, { finish: 'metal' }));
      head.push(rbox(`cle-${side < 0 ? 'g' : 'd'}${k}`, [side * (half + 18) - 7, y - 10, zTop - 18], [14, 20, 8], 4, METAL, { finish: 'metal' }));
      head.push(cyl(`axe-${side < 0 ? 'g' : 'd'}${k}`, [side * (half * 0.45), y, zTop + 2], [8, 14, 8], METAL, { rot: [90, 0, 0], finish: 'metal' }));
    }
  }
  s.push(...transform(head, { rot: [-13, 0, 0], pivot: [0, g.nutY, zTop] }));
  s.push(...extra);
  return s;
}

const bodyMidY = (body: P2[]) => (Math.min(...body.map(p => p[1])) + Math.max(...body.map(p => p[1]))) / 2;
/** Demi-largeur du contour de la tete autour de la hauteur locale `y` (centre de la tete = 0). */
function headHalfWidth(outline: P2[], y: number): number {
  const ys = outline.map(p => p[1]), band = (Math.max(...ys) - Math.min(...ys)) / 6;
  return Math.max(0, ...outline.filter(p => Math.abs(p[1] - y) < band).map(p => Math.abs(p[0]))) || 35;
}

/** Cordes du chevalet au sillet (ecartement de `bridgeSpan` a 36 mm). */
function strings(fromY: number, nutY: number, zTop: number, bridgeSpan: number, zBridge = zTop + 8): Solid[] {
  return Array.from({ length: 6 }, (_, k) => {
    const t = k / 5 - 0.5;
    return post(`corde-${k + 1}`, [t * bridgeSpan, fromY, zBridge], [t * 36, nutY, zTop + 9], 1.3 - k * 0.1, METAL, { finish: 'metal', segments: 6 });
  });
}

/** Stand en A : berceau devant, deux pieds avant, dossier incline et pied arriere ; la guitare le remplit. */
function guitarStand(color: string, halfW: number, cradleY: number, bodyDepth: number): Solid[] {
  const s: Solid[] = [];
  for (const side of [-1, 1]) {
    const x = side * halfW, n = side < 0 ? 'g' : 'd';
    s.push(tube(`berceau-${n}`, [[x, cradleY, -40], [x, cradleY - 6, bodyDepth * 0.6], [x, cradleY + 8, bodyDepth + 25], [x, cradleY + 45, bodyDepth + 40]], 9, color));
    s.push(tube(`pied-av-${n}`, [[x, cradleY - 4, bodyDepth * 0.35], [x * 1.35, 9, bodyDepth + 110]], 9, color));
    s.push(tube(`dossier-${n}`, [[x, cradleY - 4, -20], [x * 0.25, cradleY + 390, -130]], 9, color));
  }
  s.push(tube('traverse', [[-halfW, cradleY - 4, -30], [halfW, cradleY - 4, -30]], 9, color));
  s.push(tube('pied-ar', [[0, cradleY + 380, -128], [0, 9, -300]], 10, color));
  s.push(tube('appui', [[-halfW * 0.35, cradleY + 390, -122], [halfW * 0.35, cradleY + 390, -122]], 12, '#151515'));
  return s;
}

/** Guitare folk (dreadnought) sur stand en A : table epicea, rosace, chevalet, plaque, tete noire. */
export const acousticGuitar: ModelDef = {
  label: 'Guitare folk sur stand',
  build(W, H, D, c: Colors) {
    const body = smoothLoop(symmetric([[0, 0], [90, 6], [150, 28], [188, 70], [200, 130], [193, 190], [165, 245], [138, 292], [140, 335],
      [150, 385], [146, 432], [128, 474], [92, 500], [0, 506]]), 4);
    const nutY = 506 + 340, zTop = 115, cradle = 110;
    const g: GuitarSpec = { body, bodyDepth: zTop, top: c.main, sides: shade(c.main, 0.78), neck: '#3b2417', board: '#1b120c', head: '#161616',
      neckFrom: 506, nutY, headLen: 185, headOutline: smoothLoop([[-28, -92], [28, -92], [36, 40], [40, 80], [20, 92], [-20, 92], [-40, 80], [-36, 40]], 3) };
    const extra: Solid[] = [
      cyl('rosace-trou', [0, 330, zTop + 0.5], [100, 2, 100], '#0c0a08', { rot: [90, 0, 0] }),
      tube('rosace', faceRing(0, 330, zTop + 1, 60, 24), 3, '#2a1c12', { closed: true, sides: 6 }),
      tube('rosace-int', faceRing(0, 330, zTop + 1, 54, 24), 1.6, '#e6d6b0', { closed: true, sides: 6 }),
      rbox('chevalet', [-75, 102, zTop], [150, 30, 9], 4, '#22160e', { finish: 'satin' }),
      block('sillet-chevalet', [-36, 118, zTop + 9], [72, 3, 3], '#efe6d2'),
      prism('plaque', smoothLoop([[60, 245], [105, 262], [130, 300], [128, 352], [100, 384], [70, 372], [62, 330]], 3), 1.5,
        [97, 312, zTop + 1], '#2b1a10', { finish: 'gloss' }),
      ...strings(118, nutY, zTop, 56, zTop + 11),
    ];
    const guitar = transform(guitarParts(g, extra), { rot: [-12, 0, 0], pivot: [0, 0, zTop / 2], translate: [0, cradle, 0] });
    return transform([...guitar, ...guitarStand(c.accent, 150, cradle, zTop)], { translate: [W / 2, 0, D / 2] });
  },
};

/** Guitare electrique (simple pan coupe) sur stand : table teintee, filet creme, deux micros, chevalet, boutons dores. */
export const electricGuitar: ModelDef = {
  label: 'Guitare electrique sur stand',
  build(W, H, D, c: Colors) {
    const body = smoothLoop([[0, 0], [90, 8], [145, 40], [165, 110], [158, 180], [128, 240], [118, 282], [126, 330], [118, 372], [92, 402],
      [66, 398], [44, 372], [28, 368], [18, 420], [-30, 446], [-90, 432], [-124, 392], [-122, 330], [-117, 282], [-128, 240], [-158, 180],
      [-165, 110], [-145, 40], [-90, 8]], 4);
    const nutY = 446 + 300, zTop = 52, cradle = 110;
    const g: GuitarSpec = { body, bodyDepth: zTop, top: c.main, sides: shade(c.main, 0.55), neck: shade(c.main, 0.7), board: '#1b120c', head: '#111111',
      neckFrom: 380, nutY, headLen: 175, binding: '#eadcb8',
      headOutline: smoothLoop([[-27, -87], [27, -87], [38, 30], [45, 82], [20, 87], [0, 78], [-20, 87], [-45, 82], [-38, 30]], 3) };
    const cream = '#e8dcb5', gold = '#c8a24a';
    const extra: Solid[] = [
      rbox('micro-manche', [-38, 262, zTop], [76, 38, 12], 4, cream, { finish: 'gloss' }),
      rbox('micro-chevalet', [-38, 150, zTop], [76, 38, 12], 4, cream, { finish: 'gloss' }),
      rbox('cadre-micro-m', [-44, 256, zTop - 1], [88, 50, 6], 4, '#141414'),
      rbox('cadre-micro-c', [-44, 144, zTop - 1], [88, 50, 6], 4, '#141414'),
      rbox('chevalet', [-42, 118, zTop], [84, 10, 12], 3, METAL, { finish: 'metal' }),
      rbox('cordier', [-42, 76, zTop], [84, 12, 10], 4, METAL, { finish: 'metal' }),
      prism('plaque', smoothLoop([[40, 210], [92, 230], [108, 300], [96, 352], [62, 366], [44, 340]], 3), 2, [76, 288, zTop + 1], '#121212', { finish: 'gloss' }),
      ...[[70, 70], [112, 100], [66, 118], [108, 146]].map(([x, y], k) => cyl(`bouton-${k}`, [x, y, zTop + 9], [24, 18, 24], gold, { rot: [90, 0, 0], finish: 'gloss' })),
      cyl('selecteur', [-92, 382, zTop + 10], [6, 22, 6], cream, { rot: [90, 0, 0] }),
      cyl('jack', [150, 70, zTop / 2], [14, 20, 14], METAL, { rot: [0, 0, 90], finish: 'metal' }),
      ...strings(124, nutY, zTop, 52, zTop + 14),
    ];
    const guitar = transform(guitarParts(g, extra), { rot: [-12, 0, 0], pivot: [0, 0, zTop / 2], translate: [0, cradle, 0] });
    return transform([...guitar, ...guitarStand(c.accent, 125, cradle, zTop)], { translate: [W / 2, 0, D / 2] });
  },
};

/** Enceinte de monitoring : caisson noir arrondi, haut-parleur coaxial a membrane cuivree, event. */
export const monitorSpeaker: ModelDef = {
  label: 'Enceinte de monitoring (membrane cuivree)',
  build(W, H, D, c) {
    const s: Solid[] = [rbox('caisson', [0, 0, 0], [W, H, D - 6], Math.min(W, H) * 0.12, c.main, { finish: 'satin' })];
    const R = W * 0.4, cy = H * 0.6, z = D - 6;
    s.push(cyl('saladier', [W / 2, cy, z + 1], [R * 2.1, 2, R * 2.1], '#0b0b0b', { rot: [90, 0, 0] }));
    s.push(tube('suspension', faceRing(W / 2, cy, z + 2, R * 0.9, 28), R * 0.09, '#1a1a1a', { closed: true }));
    s.push(cyl('membrane', [W / 2, cy, z + 3], [R * 1.62, 3, R * 1.62], c.accent, { rot: [90, 0, 0], finish: 'satin', segments: 40 }));
    s.push(cyl('cone', [W / 2, cy, z + 6], [R * 0.9, 5, R * 0.9], shade(c.accent, 0.85), { rot: [90, 0, 0], finish: 'satin', top: 0.6 }));
    s.push(ball('tweeter', [W / 2, cy, z + 9], [R * 0.42, R * 0.42, 10], '#d6d2cc', { cap: 0.5, rot: [90, 0, 0], finish: 'metal' }));
    s.push(rbox('event', [W * 0.3, H * 0.12, z - 2], [W * 0.4, H * 0.06, 8], 6, '#050505'));
    s.push(cyl('voyant', [W * 0.8, H * 0.12, z], [6, 3, 6], '#f4f4f4', { rot: [90, 0, 0] }));
    return s;
  },
};

/** Ampli hi-fi plat : boitier noir, facade, afficheur, deux boutons, pieds. */
export const amplifier: ModelDef = {
  label: 'Ampli hi-fi (facade, afficheur, boutons)',
  build(W, H, D, c) {
    const foot = Math.min(10, H * 0.12), s: Solid[] = [];
    s.push(rbox('boitier', [0, foot, 0], [W, H - foot, D - 8], 4, c.main, { finish: 'satin' }));
    s.push(rbox('facade', [0, foot, D - 10], [W, H - foot, 10], 3, shade(c.main, 1.12), { finish: 'metal' }));
    s.push(rbox('afficheur', [W * 0.36, foot + (H - foot) * 0.3, D - 2], [W * 0.28, (H - foot) * 0.4, 2], 2, '#2b4a5c', { finish: 'gloss' }));
    s.push(cyl('bouton-g', [W * 0.15, foot + (H - foot) / 2, D - 2], [Math.min(36, H * 0.6), 8, Math.min(36, H * 0.6)], '#b9bcc0', { rot: [90, 0, 0], finish: 'metal' }));
    s.push(cyl('bouton-d', [W * 0.85, foot + (H - foot) / 2, D - 2], [Math.min(36, H * 0.6), 8, Math.min(36, H * 0.6)], '#b9bcc0', { rot: [90, 0, 0], finish: 'metal' }));
    s.push(cyl('marche', [W * 0.05, foot + (H - foot) / 2, D - 3], [8, 6, 8], '#8fd18f', { rot: [90, 0, 0] }));
    for (const [k, [x, z]] of [[30, 30], [W - 30, 30], [30, D - 40], [W - 30, D - 40]].entries()) s.push(cyl(`pied-${k}`, [x, foot / 2, z], [30, foot, 30], '#0a0a0a'));
    return s;
  },
};

/** Enceinte sur pied : tete arrondie a grille, mat telescopique, trepied. */
export const speakerStand: ModelDef = {
  label: 'Enceinte sur pied (trepied)',
  build(W, H, D, c) {
    const headH = Math.min(H * 0.22, 260), cx = W / 2, cz = D / 2, s: Solid[] = [];
    s.push(rbox('enceinte', [W * 0.02, H - headH, D * 0.1], [W * 0.96, headH, D * 0.8], Math.min(60, headH * 0.35), c.main, { finish: 'satin' }));
    s.push(prism('grille', roundedRect(W * 0.8, headH * 0.75, headH * 0.25, 4), 4, [cx, H - headH / 2, D * 0.9 + 1], '#101010'));
    s.push(cyl('embase', [cx, H - headH - 20, cz], [50, 40, 50], c.accent));
    s.push(cyl('mat-haut', [cx, (H * 0.55 + H - headH - 40) / 2, cz], [22, H - headH - 40 - H * 0.55, 22], c.accent, { finish: 'metal' }));
    s.push(cyl('mat-bas', [cx, (H * 0.1 + H * 0.58) / 2, cz], [32, H * 0.48, 32], c.accent, { finish: 'satin' }));
    s.push(cyl('bague', [cx, H * 0.57, cz], [42, 26, 42], '#111111'));
    s.push(cyl('moyeu', [cx, H * 0.3, cz], [46, 40, 46], '#111111'));
    for (const [k, a] of [90, 210, 330].entries()) {
      const r = (a * Math.PI) / 180, foot: Vec3 = [cx + (W / 2 - 12) * Math.cos(r), 8, cz + (D / 2 - 12) * Math.sin(r)];
      s.push(post(`pied-${k}`, [cx, H * 0.3, cz], foot, 18, c.accent, { finish: 'satin' }));
      s.push(ball(`patin-${k}`, foot, [26, 16, 26], '#0a0a0a'));
    }
    return s;
  },
};
