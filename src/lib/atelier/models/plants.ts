import type { Vec3 } from '../types';
import { cyl, leaf, tube, turned, type Solid } from './kit';
import { rng, shade, type ModelDef } from './common';

const SOIL = '#3a2a1e';

/** Pot tourne (bord roule) de diametre d et hauteur h, terre dedans ; renvoie le dessus de la terre. */
function pot(cx: number, cz: number, d: number, h: number, color: string, s: Solid[], saucer?: string): number {
  const r = d / 2, y0 = saucer ? 18 : 0;
  if (saucer) s.push(turned('soucoupe', [cx, 0, cz], [[0, 0], [r * 1.12, 0], [r * 1.18, 18], [r * 1.1, 18], [r * 0.95, 6], [0, 6]], saucer, { finish: 'metal' }));
  s.push(turned('pot', [cx, y0, cz], [[0, 0], [r * 0.74, 0], [r * 0.9, h * 0.82], [r, h * 0.84], [r, h], [r * 0.9, h], [0, h * 0.95]], color, { segments: 28 }));
  s.push(cyl('terre', [cx, y0 + h * 0.93, cz], [d * 0.86, 6, d * 0.86], SOIL));
  return y0 + h * 0.95;
}

/** Feuille partant de `from` dans la direction horizontale `a` (radians), montant de `rise` puis retombant de `droop`. */
function arching(id: string, from: Vec3, a: number, len: number, rise: number, droop: number, width: number, color: string, widest = 0.5): Solid {
  const dx = Math.cos(a), dz = Math.sin(a);
  const p = (t: number, up: number): Vec3 => [from[0] + dx * len * t, from[1] + up, from[2] + dz * len * t];
  return leaf(id, [from, p(0.35, rise * 0.8), p(0.7, rise - droop * 0.3), p(1, rise - droop)], width, color,
    { up: [-dz * 0.2, 1, dx * 0.2], widest, fold: 0.18 });
}

/** Grande dracaena : trois cannes ligneuses, touffes de longues feuilles etroites et retombantes. */
export const dracaena: ModelDef = {
  label: 'Dracaena (cannes et touffes de feuilles)',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(11), cx = W / 2, cz = D / 2;
    const soil = pot(cx, cz, Math.min(W, D) * 0.6, H * 0.18, c.accent, s);
    // Trois cannes de hauteurs differentes ; chaque touffe deborde au plus de la demi-largeur de l'enveloppe.
    const canes: [number, number, number][] = [[-0.05, 0.86, 0.03], [0.08, 0.64, -0.05], [-0.04, 0.46, 0.07]];
    canes.forEach(([ox, top, oz], k) => {
      const tip: Vec3 = [cx + ox * W, H * top, cz + oz * D];
      s.push(tube(`canne-${k}`, [[cx + ox * W * 0.2, soil - 20, cz + oz * D * 0.2], [cx + ox * W * 0.7, (soil + tip[1]) / 2, cz + oz * D * 0.7], tip],
        13 - k * 2, '#7a6a52'));
      const n = 46 - k * 8, reach = Math.min(W, D) * (0.5 - Math.abs(ox) - 0.04);
      for (let j = 0; j < n; j++) {
        const a = j * 2.39996 + random() * 0.3, upness = Math.pow(random(), 0.7);
        const green = random() < 0.2 ? shade(c.main, 1.3) : random() < 0.35 ? shade(c.main, 0.75) : c.main;
        const hr = reach * (0.45 + 0.55 * (1 - upness * 0.7)) * (0.7 + random() * 0.3);
        const rise = H * (0.05 + upness * 0.2), droop = H * (0.03 + (1 - upness) * 0.12);
        s.push(arching(`feuille-${k}-${j}`, tip, a, hr, rise, droop, 26, green, 0.3));
      }
    });
    return s;
  },
};

/** Avocatier : tronc fin, grandes feuilles ovales pendantes groupees en haut, pot brun sur soucoupe cuivree. */
export const avocadoTree: ModelDef = {
  label: 'Avocatier (grandes feuilles pendantes)',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(23), cx = W / 2, cz = D / 2;
    const soil = pot(cx, cz, Math.min(W, D) * 0.42, H * 0.17, c.accent, s, '#b0673a');
    const top: Vec3 = [cx + W * 0.03, H * 0.8, cz - D * 0.02];
    s.push(tube('tronc', [[cx, soil - 10, cz], [cx - W * 0.03, H * 0.45, cz + D * 0.02], top], 9, '#5f6b3a'));
    const n = 17;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), y = H * (0.52 + 0.3 * t), a = j * 2.4 + random() * 0.5;
      const node: Vec3 = [cx + (top[0] - cx) * t, y, cz + (top[2] - cz) * t];
      const len = W * (0.38 + random() * 0.14) * (t > 0.85 ? 0.7 : 1), width = len * 0.4;
      const dx = Math.cos(a), dz = Math.sin(a), droop = len * (0.35 + random() * 0.4);
      const p = (k: number, up: number): Vec3 => [node[0] + dx * len * k, node[1] + up, node[2] + dz * len * k];
      s.push(tube(`petiole-${j}`, [node, p(0.12, len * 0.06)], 3, '#6f7f3a'));
      const color = random() < 0.15 ? '#9aa33e' : random() < 0.5 ? shade(c.main, 0.85) : c.main;
      s.push(leaf(`feuille-${j}`, [p(0.1, len * 0.05), p(0.4, len * 0.04), p(0.7, -droop * 0.45), p(0.85, -droop)], width, color,
        { up: [-dz * 0.3, 1, dx * 0.3], widest: 0.45, fold: 0.1 }));
    }
    // Bourgeon terminal et deux petites feuilles neuves.
    s.push(leaf('pousse-0', [top, [top[0] + 30, top[1] + 90, top[2] + 10], [top[0] + 50, top[1] + 150, top[2] + 30]], 45, shade(c.main, 1.2), { up: [1, 0, 0] }));
    s.push(leaf('pousse-1', [top, [top[0] - 30, top[1] + 80, top[2] - 15], [top[0] - 60, top[1] + 120, top[2] - 40]], 40, shade(c.main, 1.2), { up: [1, 0, 0] }));
    return s;
  },
};

/** Petite plante en pot de terre cuite : feuilles ovales sur petioles, en eventail. */
export const pottedPlant: ModelDef = {
  label: 'Petite plante en pot (terre cuite)',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(5), cx = W / 2, cz = D / 2;
    const soil = pot(cx, cz, Math.min(W, D) * 0.62, H * 0.42, c.accent, s);
    const n = 11;
    for (let j = 0; j < n; j++) {
      const a = j * 2.4, up = 0.35 + random() * 0.6, len = Math.min(W, D) * (0.34 + random() * 0.12);
      const dx = Math.cos(a) * (1 - up * 0.6), dz = Math.sin(a) * (1 - up * 0.6), stem = (H - soil) * (0.25 + up * 0.35);
      const base: Vec3 = [cx + dx * 8, soil, cz + dz * 8], node: Vec3 = [cx + dx * len * 0.5, soil + stem, cz + dz * len * 0.5];
      s.push(tube(`tige-${j}`, [base, [cx + dx * len * 0.25, soil + stem * 0.7, cz + dz * len * 0.25], node], 2.5, '#4f6b2e'));
      const tip: Vec3 = [node[0] + dx * len, node[1] + len * (up - 0.35), node[2] + dz * len];
      s.push(leaf(`feuille-${j}`, [node, [(node[0] + tip[0]) / 2, (node[1] + tip[1]) / 2 + 12, (node[2] + tip[2]) / 2], tip], len * 0.62,
        random() < 0.3 ? shade(c.main, 0.75) : c.main, { up: [-dz * 0.4, 1, dx * 0.4], widest: 0.42, fold: 0.15 }));
    }
    return s;
  },
};
