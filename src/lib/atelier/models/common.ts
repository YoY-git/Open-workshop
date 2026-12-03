import type { Vec3 } from '../types';
import { smoothPath, turned, type Opts, type Solid } from './kit';

/** Couleurs d'un objet : principale et secondaire (parametres `color` et `accent` du gabarit). */
export interface Colors { main: string; accent: string }

/** Modele detaille : formes en mm dans l'enveloppe W x H x D (x largeur, y hauteur, z arriere -> avant). */
export interface ModelDef { label: string; build(W: number, H: number, D: number, c: Colors): Solid[] }

export type P2 = [number, number];

/** Hasard deterministe (mulberry32) : un modele est toujours identique pour les memes parametres. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Contour ferme lisse (Catmull-Rom) passant par les points. */
export function smoothLoop(points: P2[], perSegment = 5): P2[] {
  const n = points.length, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const seg = smoothPath([points[(i - 1 + n) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]].map(([x, y]) => [x, y, 0] as Vec3), perSegment);
    // Le segment central (points[i] -> points[i + 1]) occupe les pas perSegment .. 2 * perSegment - 1.
    for (let k = perSegment; k < 2 * perSegment; k++) out.push([seg[k][0], seg[k][1]]);
  }
  return out;
}

/** Contour symetrique a partir de sa moitie droite (du bas sur l'axe au haut sur l'axe). */
export function symmetric(rightHalf: P2[]): P2[] {
  const left = rightHalf.slice(1, -1).map(([x, y]) => [-x, y] as P2).reverse();
  return [...rightHalf, ...left];
}

/** Rectangle aux coins arrondis centre sur l'origine. */
export function roundedRect(w: number, h: number, r: number, steps = 4): P2[] {
  const out: P2[] = [], rr = Math.min(r, w / 2, h / 2);
  const corners: [number, number, number][] = [[w / 2 - rr, -h / 2 + rr, -90], [w / 2 - rr, h / 2 - rr, 0], [-w / 2 + rr, h / 2 - rr, 90], [-w / 2 + rr, -h / 2 + rr, 180]];
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= steps; k++) {
      const a = ((a0 + (90 * k) / steps) * Math.PI) / 180;
      out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
  }
  return out;
}

/** Points d'un cercle (ou ellipse) horizontal a la hauteur y. */
export function ring(center: Vec3, rx: number, rz: number, count: number, from = 0, to = 360): Vec3[] {
  const out: Vec3[] = [], full = to - from >= 360;
  const n = full ? count : count - 1;
  for (let k = 0; k < count; k++) {
    const a = ((from + ((to - from) * k) / n) * Math.PI) / 180;
    out.push([center[0] + rx * Math.cos(a), center[1], center[2] + rz * Math.sin(a)]);
  }
  return out;
}

/** Pied tourne (balustre) de hauteur h et de diametre d, pose en `base` (centre du bas) ; des de section carree en haut. */
export function turnedLeg(id: string, base: Vec3, h: number, d: number, color: string, o: Opts = {}): Solid {
  const r = d / 2;
  const prof: [number, number][] = [[0, 0], [0.62, 0], [0.7, 0.025], [0.55, 0.07], [0.5, 0.14], [0.78, 0.28], [0.82, 0.36], [0.58, 0.48],
    [0.46, 0.6], [0.86, 0.69], [0.88, 0.73], [0.6, 0.77], [0.66, 0.83], [1, 0.845], [1, 1], [0, 1]];
  return turned(id, base, prof.map(([pr, py]) => [pr * r, py * h]), color, { segments: 20, ...o });
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Teinte plus sombre (k < 1) ou plus claire (k > 1) d'une couleur #rrggbb. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), ch = [16, 8, 0].map(s => (n >> s) & 255);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1))));
  return '#' + ch.map(v => f(v).toString(16).padStart(2, '0')).join('');
}
