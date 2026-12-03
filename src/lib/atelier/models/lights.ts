import { ball, cyl, tube, turned, type Solid } from './kit';
import type { ModelDef } from './common';

/** Lampadaire halogene (torchere) : socle rond, tige fine, vasque evasee en haut. */
export const torchiere: ModelDef = {
  label: 'Lampadaire (vasque en haut)',
  build(W, H, D, c) {
    const R = Math.min(W, D) / 2, cx = W / 2, cz = D / 2, cupH = Math.min(170, H * 0.1), s: Solid[] = [];
    s.push(turned('socle', [cx, 0, cz], [[0, 0], [R * 0.85, 0], [R * 0.86, 8], [R * 0.55, 26], [R * 0.12, 32], [0, 32]], c.main, { finish: 'satin' }));
    s.push(cyl('tige', [cx, (32 + H - cupH) / 2, cz], [16, H - cupH - 32, 16], c.main, { finish: 'satin' }));
    s.push(cyl('bague', [cx, H * 0.45, cz], [24, 30, 24], c.main, { finish: 'satin' }));
    s.push(turned('vasque', [cx, H - cupH, cz], [[0, 0], [16, 0], [24, cupH * 0.15], [R * 0.7, cupH * 0.7], [R, cupH], [R - 4, cupH],
      [R * 0.68, cupH * 0.72], [20, cupH * 0.2], [0, cupH * 0.18]], c.main, { finish: 'satin', segments: 40 }));
    s.push(cyl('lumiere', [cx, H - cupH * 0.25, cz], [R * 1.25, 4, R * 1.25], '#fff6dc'));
    return s;
  },
};

/** Lampe a lave : socle conique metal, flacon fusele de liquide colore, cires blanches, chapeau conique. */
export const lavaLamp: ModelDef = {
  label: 'Lampe a lave',
  build(W, H, D, c) {
    const R = Math.min(W, D) / 2, cx = W / 2, cz = D / 2, base = H * 0.36, cap = H * 0.12, glassH = H - base - cap, s: Solid[] = [];
    s.push(turned('socle', [cx, 0, cz], [[0, 0], [R, 0], [R * 0.97, base * 0.06], [R * 0.66, base * 0.96], [R * 0.6, base], [0, base]], c.accent, { finish: 'metal' }));
    s.push(turned('flacon', [cx, base, cz], [[0, 0], [R * 0.6, 0], [R * 0.7, glassH * 0.18], [R * 0.62, glassH * 0.5], [R * 0.4, glassH * 0.92],
      [R * 0.36, glassH], [0, glassH]], c.main, { finish: 'tinted' }));
    const wax = '#f4f2ec';
    s.push(ball('cire-fond', [cx, base + glassH * 0.06, cz], [R * 1.15, glassH * 0.14, R * 1.15], wax, { cap: 0.55 }));
    s.push(ball('cire-montante', [cx + R * 0.08, base + glassH * 0.42, cz], [R * 0.75, glassH * 0.24, R * 0.7], wax));
    s.push(ball('cire-haute', [cx - R * 0.05, base + glassH * 0.74, cz], [R * 0.45, glassH * 0.12, R * 0.45], wax));
    s.push(turned('chapeau', [cx, H - cap, cz], [[0, 0], [R * 0.42, 0], [R * 0.24, cap * 0.96], [R * 0.2, cap], [0, cap]], c.accent, { finish: 'metal' }));
    return s;
  },
};

/** Suspension globe en verre cotele vert, douille laiton, ampoule, cordon noir jusqu'au plafond et cache-piton. */
export const pendantGlobe: ModelDef = {
  label: 'Suspension globe en verre (cordon jusqu\'au plafond)',
  build(W, H, D, c) {
    const cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2, gH = Math.min(H, R * 2.4), s: Solid[] = [];
    s.push(turned('globe', [cx, 0, cz], [[0, 0], [R * 0.45, gH * 0.03], [R * 0.85, gH * 0.16], [R, gH * 0.38], [R * 0.95, gH * 0.6], [R * 0.72, gH * 0.82],
      [R * 0.36, gH * 0.95], [R * 0.22, gH], [0, gH]], c.main, { ribs: [14, 0.035], finish: 'tinted', segments: 56 }));
    s.push(ball('ampoule', [cx, gH * 0.55, cz], [R * 0.55, R * 0.7, R * 0.55], '#fff4cf'));
    s.push(cyl('douille', [cx, gH * 0.8, cz], [R * 0.32, gH * 0.25, R * 0.32], '#8c7a4c', { finish: 'metal' }));
    s.push(cyl('pavillon', [cx, gH + 12, cz], [R * 0.4, 24, R * 0.4], c.accent, { top: 0.6 }));
    if (H > gH + 60) {
      s.push(tube('cordon', [[cx, gH + 20, cz], [cx, H - 20, cz]], 3, c.accent, { smooth: false, sides: 6 }));
      s.push(cyl('cache-piton', [cx, H - 12, cz], [R * 0.65, 24, R * 0.65], c.accent, { top: 0.8 }));
    }
    return s;
  },
};
