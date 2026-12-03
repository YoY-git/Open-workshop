import type { Finish, Vec3 } from '../types';
import { ball, block, cyl, post, prism, rbox, transform, tube, turned, type Solid } from './kit';
import { rng, roundedRect, shade, type ModelDef, type P2 } from './common';

const METAL = '#c9ccd1';
const KEY_WHITE = '#f3f0e8';
const KEY_BLACK = '#121212';
const PAPER = '#efe8d6';

/** Luminance relative (0 sombre .. 1 clair) d'une couleur #rrggbb. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Points d'un cercle horizontal (plan x, z) a la hauteur y. */
const flatRing = (cx: number, y: number, cz: number, r: number, n = 32): Vec3[] =>
  Array.from({ length: n }, (_, k) => [cx + r * Math.cos((2 * Math.PI * k) / n), y, cz + r * Math.sin((2 * Math.PI * k) / n)] as Vec3);

/**
 * Pave en maillage (24 sommets, faces plates) : a utiliser pour une piece tournee qui touche l'enveloppe, car un
 * maillage se met a l'echelle exactement (une forme tournee seulement approximativement).
 */
function meshBox(id: string, [x, y, z]: Vec3, [dx, dy, dz]: Vec3, color: string, o: { finish?: Finish } = {}): Solid {
  const X = [x, x + dx], Y = [y, y + dy], Z = [z, z + dz], positions: number[] = [], indices: number[] = [];
  // Chaque face : 4 coins dans l'ordre anti-horaire vu de l'exterieur.
  const faces: [number, number, number][][] = [
    [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]],
    [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
  ];
  for (const f of faces) {
    const base = positions.length / 3;
    for (const [i, j, k] of f) positions.push(X[i], Y[j], Z[k]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { id, color, ...(o.finish ? { finish: o.finish } : {}), form: { kind: 'mesh', positions, indices } };
}

// ---------------------------------------------------------------------------------------------------------------
// Piano numerique

/**
 * Piano numerique meuble (type Arius) sans son tissu : joues pleines avec pied avant, bras de clavier, couvercle,
 * cache-clavier repousse, 88 touches (noires en relief, groupes de 2 et 3), feutre, panneau avant bas, pedalier a trois
 * pedales et pupitre leve. Dessine a la hauteur reelle (dessus 795 mm, pupitre 955 mm) puis mis a l'enveloppe.
 */
export const digitalPiano: ModelDef = {
  label: 'Piano numerique meuble',
  build(W, H, D, c) {
    const s: Solid[] = [];
    const body = c.main, inner = shade(c.main, 0.72), edge = shade(c.main, 1.15);
    const T = 26, arm = Math.max(30, W * 0.026), top = 795;
    const kx0 = T + arm, kx1 = W - T - arm;
    const keyFront = D - 16, keyBack = Math.max(D * 0.56, keyFront - 165), keyTop = 735;

    // Joues : planche pleine du sol au dessus, pied avant au sol, chant avant arrondi sous le bras.
    const side: P2[] = [[0, 0], [D, 0], [D, 36], [D - 26, 52], [D * 0.66, 60], [D * 0.62, 72], [D * 0.62, 630], [D - 34, 648],
      [D - 14, 668], [D - 8, 700], [D - 8, 772], [D - 24, 792], [D - 48, top], [0, top]];
    const outline = side.map(([z, y]) => [-z, y] as P2);
    for (const [n, x] of [['g', T / 2], ['d', W - T / 2]] as const) {
      s.push(prism(`joue-${n}`, outline, T, [x, top / 2, D / 2], body, { rot: [0, 90, 0], bevel: 2, finish: 'satin' }));
      s.push(block(`patin-${n}`, [x - T / 2 + 2, 0, D - 60], [T - 4, 6, 50], '#0d0d0d'));
    }
    // Bras de clavier (de part et d'autre des touches).
    for (const [n, x] of [['g', T], ['d', W - T - arm]] as const) {
      s.push(rbox(`bras-${n}`, [x, 690, keyBack - 40], [arm, 92, keyFront + 8 - keyBack + 40], 6, body, { finish: 'satin' }));
    }
    // Couvercle fixe, cache-clavier repousse (sa levre arrondie devant le pupitre), logo.
    s.push(rbox('couvercle', [T, top - 26, 0], [W - 2 * T, 26, keyBack - 22], 4, body, { finish: 'satin' }));
    s.push(rbox('cache-clavier', [kx0, 748, keyBack - 34], [kx1 - kx0, 26, 46], 10, edge, { finish: 'satin' }));
    s.push(block('logo', [W / 2 - 55, 758, keyBack + 12.2], [110, 7, 0.8], c.accent, { finish: 'metal' }));
    // Fond du clavier : fronton sombre et feutre rouge au bout des touches.
    s.push(block('fronton', [kx0, 712, keyBack - 26], [kx1 - kx0, 40, 26], inner));
    s.push(block('feutre', [kx0, keyTop - 2, keyBack - 5], [kx1 - kx0, 10, 6], '#6e1d22'));
    // Lit de clavier, listel sous les touches, ventre de la caisse.
    s.push(block('lit-clavier', [T, 684, keyBack - 40], [W - 2 * T, 31, keyFront - keyBack + 40], body));
    s.push(rbox('listel', [kx0, 688, keyFront - 22], [kx1 - kx0, 28, 24], 4, edge, { finish: 'satin' }));
    s.push(block('ventre', [T, 618, D * 0.2], [W - 2 * T, 70, D * 0.62 - D * 0.2 + 8], body, { finish: 'satin' }));
    // Touches : 52 blanches, 36 noires (A0 -> C8), decalages reels des noires (C# et F# a gauche, D# et A# a droite).
    const ww = (kx1 - kx0) / 52, notes = 'ABCDEFG';
    const blackOffset: Record<string, number> = { A: 0.1, C: -0.12, D: 0.12, F: -0.13, G: 0 };
    for (let i = 0; i < 52; i++) {
      s.push(block(`blanche-${i}`, [kx0 + i * ww + 0.5, keyTop - 20, keyBack], [ww - 1, 20, keyFront - keyBack], KEY_WHITE, { finish: 'satin' }));
      const note = notes[i % 7];
      if (i < 51 && note in blackOffset) {
        const cx = kx0 + (i + 1 + blackOffset[note]) * ww, bw = ww * 0.56;
        s.push(block(`noire-${i}`, [cx - bw / 2, keyTop - 6, keyBack - 2], [bw, 18, (keyFront - keyBack) * 0.63], KEY_BLACK, { finish: 'gloss' }));
      }
    }
    // Commandes : interrupteur et deux boutons sur le bras gauche, voyant.
    s.push(cyl('marche', [T + arm / 2, 782.5, keyFront - 30], [12, 3, 12], '#2a2a2a'));
    s.push(cyl('voyant', [T + arm / 2, 782.2, keyFront - 52], [4, 2, 4], '#59d16a'));
    for (let k = 0; k < 2; k++) s.push(rbox(`bouton-${k}`, [T + arm / 2 - 7, 781, keyFront - 85 - k * 22], [14, 3, 14], 2, '#2a2a2a'));
    // Arriere, panneau avant bas en retrait, pedalier et trois pedales.
    s.push(block('dos', [T, 90, 0], [W - 2 * T, top - 120, 12], inner));
    s.push(block('panneau-bas', [T, 112, D * 0.17], [W - 2 * T, 515, 16], shade(c.main, 0.9), { finish: 'satin' }));
    s.push(rbox('pedalier', [T, 30, D * 0.17], [W - 2 * T, 82, D * 0.5], 6, body, { finish: 'satin' }));
    const pz = D * 0.67;
    for (const [k, dx] of [[0, -80], [1, 0], [2, 80]] as const) {
      const x = W / 2 + dx, pedal: Solid[] = [
        block(`pedale-${k}`, [x - 15, 64, pz - 30], [30, 12, 112], c.accent, { finish: 'metal' }),
        rbox(`pedale-bout-${k}`, [x - 17, 62, pz + 60], [34, 16, 30], 7, c.accent, { finish: 'metal' }),
      ];
      s.push(...transform(pedal, { rot: [-5, 0, 0], pivot: [x, 70, pz - 30] }));
      s.push(block(`fente-${k}`, [x - 19, 58, pz - 1], [38, 24, 2], '#0d0d0d'));
    }
    // Pupitre leve, incline vers l'arriere, avec son rebord.
    const rw = Math.min(W * 0.64, 900), rz = keyBack * 0.45;
    const rest: Solid[] = [
      meshBox('pupitre', [W / 2 - rw / 2, top, rz], [rw, 165, 14], body, { finish: 'satin' }),
      meshBox('pupitre-rebord', [W / 2 - rw / 2, top, rz + 10], [rw, 14, 20], body, { finish: 'satin' }),
    ];
    s.push(...transform(rest, { rot: [-13, 0, 0], pivot: [W / 2, top, rz + 14] }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Coussin

/**
 * Coussin carre gonfle pose debout : deux faces bombees qui se pincent sur la couture, cotes legerement creuses ;
 * motif au trait (poing stylise) en `accent` sur la face avant (absent si accent = main).
 */
export const cushion: ModelDef = {
  label: 'Coussin carre',
  build(W, H, D, c) {
    const N = 20, pinch = 0.07;
    const grid = Array.from({ length: N + 1 }, (_, k) => Math.sin((Math.PI / 2) * (-1 + (2 * k) / N)));
    const at = (u: number, v: number, side: number): Vec3 => {
      const t = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), 0.42);
      return [W / 2 + u * (W / 2) * (1 - pinch * (1 - v * v)), H / 2 + v * (H / 2) * (1 - pinch * (1 - u * u)), D / 2 + side * (D / 2) * t];
    };
    const s: Solid[] = [];
    for (const side of [1, -1]) {
      const positions: number[] = [], indices: number[] = [];
      for (const v of grid) for (const u of grid) positions.push(...at(u, v, side));
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + 1, cc = a + N + 1, d = cc + 1;
        indices.push(...(side > 0 ? [a, b, d, a, d, cc] : [a, d, b, a, cc, d]));
      }
      s.push({ id: side > 0 ? 'face-avant' : 'face-arriere', color: c.main, finish: 'matte', form: { kind: 'mesh', positions, indices, doubleSided: true } });
    }
    if (c.accent.toLowerCase() !== c.main.toLowerCase()) {
      // Trait suivant la face bombee (coordonnees u, v dans [-1, 1]).
      const r = Math.max(2, Math.min(W, H) * 0.0055);
      const onFace = (pts: P2[], closed = false): Vec3[] => {
        const loop = closed ? [...pts, pts[0]] : pts, out: Vec3[] = [];
        for (let k = 0; k < loop.length - 1; k++) {
          const [u0, v0] = loop[k], [u1, v1] = loop[k + 1], n = Math.max(1, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 0.06));
          for (let q = 0; q < n; q++) {
            const p = at(u0 + ((u1 - u0) * q) / n, v0 + ((v1 - v0) * q) / n, 1);
            out.push([p[0], p[1], p[2] + r * 0.15]);
          }
        }
        if (!closed) { const p = at(...loop[loop.length - 1], 1); out.push([p[0], p[1], p[2] + r * 0.15]); }
        return out;
      };
      const lines: [string, P2[], boolean][] = [
        ['contour', roundedRect(1.1, 1.12, 0.22, 3).map(([u, v]) => [u + 0.02, v - 0.03] as P2), true],
        ['doigts', [[-0.53, 0.05], [0.57, 0.05]], false],
        ['doigt-1', [[-0.17, 0.53], [-0.17, 0.05]], false],
        ['doigt-2', [[0.17, 0.53], [0.17, 0.32], [0.24, 0.2], [0.2, 0.05]], false],
        ['pouce', [[-0.53, -0.18], [-0.15, -0.2], [0.18, -0.12], [0.38, 0.05]], false],
        ['poignet', [[-0.3, -0.38], [0.57, -0.38]], false],
      ];
      for (const [id, pts, closed] of lines) s.push(tube(`motif-${id}`, onFace(pts, closed), r, c.accent, { closed, smooth: false, sides: 5 }));
      const eye = at(0.36, 0.3, 1);
      s.push(ball('motif-point', [eye[0], eye[1], eye[2] + 1], [r * 3, r * 3, r * 1.5], c.accent));
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Carton

/**
 * Carton ouvert : parois kraft (interieur plus sombre), fond, quatre rabats ouverts inclines vers l'exterieur,
 * impression `accent` sur les faces (visuel produit sombre et bandeau). Les cotes incluent les rabats.
 */
export const cardboardBox: ModelDef = {
  label: 'Carton ouvert',
  build(W, H, D, c) {
    // Corps dessine a 450 x 350 x 350 (sans rabats) ; l'enveloppe remet le tout a l'echelle.
    const bw = 450, bh = 350, bd = 350, t = 4, F = Math.min(bw, bd) / 2;
    const kraft = c.main, inside = shade(c.main, 0.8), s: Solid[] = [];
    s.push(block('fond', [0, 0, 0], [bw, t, bd], kraft));
    s.push(block('fond-int', [t, t, t], [bw - 2 * t, 1, bd - 2 * t], inside));
    for (const [n, min, size] of [['avant', [0, 0, bd - t], [bw, bh, t]], ['arriere', [0, 0, 0], [bw, bh, t]],
      ['gauche', [0, 0, t], [t, bh, bd - 2 * t]], ['droite', [bw - t, 0, t], [t, bh, bd - 2 * t]]] as [string, Vec3, Vec3][]) {
      s.push(block(`paroi-${n}`, min, size, kraft));
    }
    s.push(block('int-avant', [t, t, bd - t - 1], [bw - 2 * t, bh - t, 1], inside));
    s.push(block('int-arriere', [t, t, t], [bw - 2 * t, bh - t, 1], inside));
    s.push(block('int-gauche', [t, t, t], [1, bh - t, bd - 2 * t], inside));
    s.push(block('int-droite', [bw - t - 1, t, t], [1, bh - t, bd - 2 * t], inside));
    // Rabats ouverts (angle depuis la verticale, vers l'exterieur).
    const flap = (id: string, min: Vec3, size: Vec3, rot: Vec3, pivot: Vec3) =>
      s.push(...transform([meshBox(id, min, size, kraft), meshBox(`${id}-int`, [min[0] + (size[0] === t ? (id.endsWith('d') ? -1 : t) : 0),
        min[1], min[2] + (size[2] === t ? (id.endsWith('ar') ? t : -1) : 0)], [size[0] === t ? 1 : size[0], size[1], size[2] === t ? 1 : size[2]], inside)],
      { rot, pivot }));
    flap('rabat-av', [0, bh, bd - t], [bw, F, t], [62, 0, 0], [0, bh, bd]);
    flap('rabat-ar', [0, bh, 0], [bw, F, t], [-18, 0, 0], [0, bh, 0]);
    flap('rabat-g', [0, bh, 0], [t, F, bd], [0, 0, 34], [0, bh, 0]);
    flap('rabat-d', [bw - t, bh, 0], [t, F, bd], [0, 0, -14], [bw, bh, 0]);
    // Impression sur les quatre faces : fond imprime, visuel produit, bandeau rouge et lignes de texte.
    const print = c.accent, ink = '#2d2e31', red = '#c3222e';
    const face = (n: string, along: number, put: (u0: number, v0: number, du: number, dv: number, col: string, id: string) => void) => {
      put(along * 0.06, bh * 0.08, along * 0.88, bh * 0.82, print, `impression-${n}`);
      put(along * 0.12, bh * 0.22, along * 0.42, bh * 0.5, ink, `visuel-${n}`);
      put(along * 0.06, bh * 0.1, along * 0.88, bh * 0.06, red, `bandeau-${n}`);
      put(along * 0.6, bh * 0.7, along * 0.26, bh * 0.07, ink, `logo-${n}`);
      for (let k = 0; k < 3; k++) put(along * 0.6, bh * (0.28 + k * 0.1), along * (0.26 - k * 0.05), bh * 0.025, ink, `texte-${n}-${k}`);
    };
    const front = (n: string, z: number, sign: number) => face(n, bw, (u0, v0, du, dv, col, id) => {
      const off = col === print ? 0.6 : 1.2;
      s.push(block(id, [sign > 0 ? u0 : bw - u0 - du, v0, sign > 0 ? z : z - off], [du, dv, off], col));
    });
    const lateral = (n: string, x: number, sign: number) => face(n, bd, (u0, v0, du, dv, col, id) => {
      const off = col === print ? 0.6 : 1.2;
      s.push(block(id, [sign > 0 ? x : x - off, v0, sign > 0 ? bd - u0 - du : u0], [off, dv, du], col));
    });
    front('avant', bd, 1);
    front('arriere', 0, -1);
    lateral('droite', bw, 1);
    lateral('gauche', 0, -1);
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Ordinateur portable

/** Portable ouvert a ~110 deg : base mince, clavier en relief dans sa cuvette, pave tactile, ecran a bordure noire. */
export const laptop: ModelDef = {
  label: 'Ordinateur portable ouvert',
  build(W, H, D, c) {
    const bw = 340, bd = 232, th = 15, s: Solid[] = [];
    const shell = c.main, fin = { finish: 'metal' as const };
    s.push(rbox('base', [0, 0, 0], [bw, th, bd], 5, shell, fin));
    for (const x of [30, bw - 30]) for (const z of [25, bd - 25]) s.push(cyl(`patin-${x}-${z}`, [x, -1, z], [14, 2, 14], '#1a1a1a'));
    // Clavier : cuvette sombre et touches en relief (rangees de largeurs reelles, barre d'espace).
    const kx = bw * 0.075, kw = bw * 0.85, kz0 = 30, rowD = 17.5;
    s.push(block('cuvette', [kx - 3, th - 0.6, kz0 - 3], [kw + 6, 1, rowD * 6 - 4 + 6], '#0c0d0e'));
    const rows: number[][] = [
      Array(14).fill(1), [...Array(13).fill(1), 1.5], [1.5, ...Array(13).fill(1)], [1.8, ...Array(11).fill(1), 1.7],
      [2.3, ...Array(10).fill(1), 2.2], [1, 1, 1, 1.3, 5.4, 1.3, 1, 1, 1, 1],
    ];
    rows.forEach((row, r) => {
      const total = row.reduce((a, b) => a + b, 0), unit = kw / total, depth = r === 0 ? rowD * 0.6 : rowD - 3;
      const z = kz0 + r * rowD - (r === 0 ? 0 : rowD * 0.4);
      let x = kx;
      row.forEach((u, k) => {
        s.push(block(`touche-${r}-${k}`, [x + 1, th, z], [u * unit - 2, 0.9, depth], '#2e3034', { finish: 'satin' }));
        x += u * unit;
      });
    });
    s.push(rbox('pave', [bw / 2 - bw * 0.22, th - 0.3, kz0 + rowD * 6], [bw * 0.44, 0.9, bd - kz0 - rowD * 6 - 14], 3, shade(shell, 0.9), { finish: 'satin' }));
    s.push(block('encoche', [bw / 2 - 25, th - 3, bd - 0.5], [50, 2, 1], shade(shell, 0.7)));
    s.push(cyl('charniere', [bw / 2, th - 3, 7], [9, bw * 0.72, 9], '#2a2b2e', { rot: [0, 0, 90] }));
    // Ecran : capot, bordure noire, dalle (accent), camera ; ouvert a 110 deg depuis la base.
    const sh = 226, lid: Solid[] = [
      meshBox('capot', [0, 0, 0], [bw, sh, 5], shell, fin),
      meshBox('bordure', [4, 4, 5], [bw - 8, sh - 8, 0.8], '#0e0f10'),
      meshBox('dalle', [11, 17, 5.4], [bw - 22, sh - 30, 0.8], c.accent, { finish: 'satin' }),
      cyl('camera', [bw / 2, sh - 8, 5.9], [3, 1, 3], '#2a3a4a', { rot: [90, 0, 0] }),
    ];
    s.push(...transform(lid, { rot: [-20, 0, 0], pivot: [0, 0, 5], translate: [0, th - 4, 2] }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Vaisselle

/** Assiette plate a marli : talon, bassin, aile relevee ; filet `accent` au bord (absent si accent = main). */
export const plate: ModelDef = {
  label: 'Assiette plate',
  build(W, H, D, c) {
    const R = 130;
    const prof: [number, number][] = [[0, 2.5], [76, 2.5], [79, 0], [87, 0], [90, 2.5], [99, 7], [112, 13], [125, 17.6], [130, 19], [129.5, 20],
      [125, 19.6], [112, 15.5], [101, 10.5], [96, 6.4], [90, 5.2], [0, 5.2]];
    const s: Solid[] = [turned('assiette', [R, 0, R], prof, c.main, { segments: 56, finish: 'satin' })];
    if (c.accent.toLowerCase() !== c.main.toLowerCase()) s.push(tube('filet', flatRing(R, 19.6, R, 124, 56), 1.3, c.accent, { closed: true, sides: 5, smooth: false }));
    return s;
  },
};

/** Tasse droite a anse : corps tourne (main), interieur emaille (accent), anse en anneau. */
export const mug: ModelDef = {
  label: 'Tasse a anse',
  build(W, H, D, c) {
    const R = 42.5, s: Solid[] = [];
    s.push(turned('corps', [R, 0, R], [[0, 0], [36, 0], [39.5, 1.5], [41, 5], [42, 50], [42.5, 97], [41.2, 100]], c.main, { segments: 40, finish: 'satin' }));
    s.push(turned('interieur', [R, 0, R], [[41.2, 100], [39.4, 97.5], [38.8, 12], [35, 8.5], [0, 8]], c.accent, { segments: 40, finish: 'satin' }));
    s.push(tube('anse', [[2 * R - 2, 82, R], [2 * R + 18, 80, R], [2 * R + 27, 60, R], [2 * R + 22, 36, R], [2 * R - 2, 26, R]], 6, c.main,
      { sides: 10, finish: 'satin' }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Parapluie

/** Parapluie canne ferme debout : embout, toile plissee serree par sa bride, tige, poignee en crosse (accent). */
export const umbrella: ModelDef = {
  label: 'Parapluie canne',
  build(W, H, D, c) {
    const ax = 34, az = 34, s: Solid[] = [];
    s.push(turned('embout', [ax, 0, az], [[0, 0], [3, 0], [4.5, 36], [0, 36]], METAL, { finish: 'metal', segments: 12 }));
    s.push(turned('toile', [ax, 36, az], [[0, 0], [5, 2], [11, 40], [19, 180], [26, 380], [30, 520], [29, 590], [22, 640], [12, 668], [6, 676], [0, 678]],
      c.main, { segments: 32, ribs: [8, 0.12], finish: 'satin' }));
    for (const [k, y] of [[0, 210], [1, 470]] as const) {
      const r = k === 0 ? 21.5 : 30;
      s.push(cyl(`bride-${k}`, [ax, y, az], [2 * r * 1.13, 20, 2 * r * 1.13], shade(c.main, 0.82), { segments: 20 }));
    }
    s.push(cyl('pression', [ax + 34, 470, az], [10, 4, 10], METAL, { rot: [0, 0, 90], finish: 'metal' }));
    s.push(cyl('chapeau', [ax, 718, az], [12, 8, 12], METAL, { finish: 'metal' }));
    s.push(post('tige', [ax, 720, az], [ax, 776, az], 9, '#3a3a3a', { finish: 'metal' }));
    s.push(cyl('virole', [ax, 780, az], [22, 10, 22], METAL, { finish: 'metal' }));
    s.push(tube('crosse', [[ax, 784, az], [ax, 812, az], [ax + 6, 838, az], [ax + 26, 860, az], [ax + 52, 866, az], [ax + 74, 855, az],
      [ax + 83, 832, az], [ax + 80, 808, az], [ax + 72, 798, az]], 11, c.accent, { sides: 12, finish: 'satin' }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Rosace

/**
 * Rosace de plafond en platre (dessus colle au plafond, vue du dessous) : bouton central, moulures concentriques,
 * couronne de feuilles rayonnantes (accent), bord festonne a douze lobes.
 */
export const ceilingRose: ModelDef = {
  label: 'Rosace de plafond moulee',
  build(W, H, D, c) {
    const R = 225, ctr = R, s: Solid[] = [];
    s.push(turned('moulures', [ctr, 0, ctr], [[0, 2], [14, 2], [22, 6], [26, 12], [32, 13], [36, 17], [44, 19], [58, 19], [63, 16], [68, 19],
      [78, 23], [96, 24], [104, 21], [110, 23], [138, 27], [150, 28], [158, 26], [166, 29], [178, 31], [178, 40], [0, 40]], c.main,
      { segments: 64, finish: 'matte' }));
    s.push(turned('feston', [ctr, 0, ctr], [[172, 33], [184, 30], [198, 29.5], [210, 31], [219, 34.5], [R, 40], [172, 40]], c.main,
      { segments: 96, ribs: [12, 0.045], finish: 'matte' }));
    s.push(ball('bouton', [ctr, 6, ctr], [36, 14, 36], c.main, { cap: 0.5, rot: [180, 0, 0] }));
    // Couronne de feuilles (pointant vers l'exterieur), bourgeons, petales autour du bouton et rang de perles.
    const leafAt = (id: string, a: number, r: number, y: number, len: number, w: number, th: number) => s.push(...transform(
      [turned(id, [0, -len / 2, 0], [[0, 0], [w * 0.3, len * 0.15], [w * 0.5, len * 0.45], [w * 0.38, len * 0.75], [0, len]], c.accent,
        { segments: 8, squash: th / w, rot: [90, 0, 0], finish: 'matte' })],
      { rot: [0, 90 - a, 0], translate: [ctr + r * Math.cos((a * Math.PI) / 180), y, ctr + r * Math.sin((a * Math.PI) / 180)] }));
    for (let k = 0; k < 16; k++) {
      leafAt(`feuille-${k}`, (360 * k) / 16, 126, 23, 58, 24, 9);
      leafAt(`bourgeon-${k}`, (360 * k) / 16 + 11.25, 152, 26, 18, 12, 6);
    }
    for (let k = 0; k < 8; k++) leafAt(`petale-${k}`, (360 * k) / 8 + 22.5, 47, 17, 28, 17, 7);
    s.push(tube('perles', flatRing(ctr, 22.5, ctr, 88, 40), 3.2, c.accent, { closed: true, sides: 6, smooth: false }));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Miroir

/** Miroir rectangulaire pose debout contre le mur : cadre fin (main), glace (accent, metal), dos sombre. */
export const floorMirror: ModelDef = {
  label: 'Miroir rectangulaire au sol',
  build(W, H, D, c) {
    const f = Math.max(14, Math.min(W, H) * 0.05), s: Solid[] = [];
    const outer: P2[] = [[0, 0], [W, 0], [W, H], [0, H]];
    const hole: P2[] = [[f, f], [f, H - f], [W - f, H - f], [W - f, f]];
    s.push(prism('cadre', outer, D * 0.75, [W / 2, H / 2, D * 0.625], c.main, { holes: [hole], bevel: Math.min(2, D * 0.1), finish: 'satin' }));
    s.push(block('glace', [f - 3, f - 3, D * 0.42], [W - 2 * f + 6, H - 2 * f + 6, D * 0.12], c.accent, { finish: 'metal' }));
    s.push(block('dos', [f, f, 0], [W - 2 * f, H - 2 * f, D * 0.3], '#2b2723'));
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Livres

/**
 * Rangee de livres debout serres (L = longueur de la rangee) : epaisseurs, hauteurs, profondeurs et couleurs variees
 * (autour de main et accent), dos alignes devant avec titre vertical ou bande, tranche de pages creme.
 */
export const bookRow: ModelDef = {
  label: 'Rangee de livres',
  build(W, H, D, c) {
    const r = rng(4242), s: Solid[] = [];
    const palette = [c.main, c.accent, '#efe9dc', shade(c.accent, 0.78), shade(c.main, 0.8), shade(c.accent, 1.3), shade(c.main, 1.3)];
    const books: { t: number; h: number; d: number; col: string; style: number }[] = [];
    let sum = 0, last = -1;
    while (sum < W) {
      const t = 18 + r() * 26 + (r() < 0.15 ? 14 : 0);
      let pick = Math.floor(r() * palette.length);
      if (pick === last) pick = (pick + 1) % palette.length;
      last = pick;
      books.push({ t, h: H * (0.8 + 0.2 * r()), d: D * (0.82 + 0.18 * r()), col: palette[pick], style: r() });
      sum += t;
    }
    books[Math.floor(r() * books.length)].h = H;
    books[Math.floor(r() * books.length)].d = D;
    const k = W / sum;
    let x = 0;
    books.forEach((b, i) => {
      const t = b.t * k, z = D - b.d, ink = luminance(b.col) > 0.62 ? '#1f1d1b' : '#f4f0e6', cover = 1.6;
      s.push(block(`plat-g-${i}`, [x, 0, z], [cover, b.h, b.d], b.col, { finish: 'satin' }));
      s.push(block(`plat-d-${i}`, [x + t - cover, 0, z], [cover, b.h, b.d], b.col, { finish: 'satin' }));
      s.push(block(`dos-${i}`, [x, 0, D - 4], [t, b.h, 4], b.col, { finish: 'satin' }));
      s.push(block(`pages-${i}`, [x + cover, 2, z + 1], [t - 2 * cover, b.h - 4, b.d - 4], PAPER));
      if (b.style < 0.6) {
        // Titre vertical (lettres le long du dos) et nom de l'editeur en pied.
        s.push(block(`titre-${i}`, [x + t * 0.33, b.h * 0.24, D], [t * 0.34, b.h * (0.45 + 0.25 * b.style), 0.6], ink));
        s.push(block(`editeur-${i}`, [x + t * 0.3, b.h * 0.05, D], [t * 0.4, Math.min(t * 0.35, b.h * 0.05), 0.6], ink));
      } else {
        // Bande de couleur avec titre, filets.
        s.push(block(`bande-${i}`, [x + 0.3, b.h * 0.58, D], [t - 0.6, b.h * 0.16, 0.6], ink));
        s.push(block(`titre-${i}`, [x + t * 0.3, b.h * 0.25, D], [t * 0.4, b.h * 0.28, 0.6], ink));
        s.push(block(`filet-${i}`, [x + 0.3, b.h * 0.9, D], [t - 0.6, b.h * 0.012, 0.6], ink));
      }
      x += t;
    });
    return s;
  },
};
