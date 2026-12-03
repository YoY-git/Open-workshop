import type { Vec3 } from '../types';
import { ball, cyl, leaf, prism, smoothPath, transform, tube, turned, type Solid } from './kit';
import { rng, shade, type ModelDef, type P2 } from './common';

const SOIL = '#3a2a1e';
const DEG = 180 / Math.PI;
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-9 ? mul(a, 1 / l) : [0, 1, 0]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Piece tournee en maille le long d'un axe quelconque (profil [rayon, distance] depuis `base` selon `dir`). Une maille
 * se met exactement a l'echelle de l'enveloppe, contrairement a une forme tournee inclinee (boite approchee).
 */
function spindle(id: string, base: Vec3, dir: Vec3, profile: [number, number][], color: string, sides = 8, finish?: 'satin'): Solid {
  const u = unit(dir), N = unit(cross(u, Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), B = cross(u, N);
  const positions: number[] = [], indices: number[] = [];
  for (const [r, t] of profile) {
    for (let k = 0; k < sides; k++) {
      const a = (2 * Math.PI * k) / sides;
      positions.push(...add(add(base, mul(u, t)), add(mul(N, r * Math.cos(a)), mul(B, r * Math.sin(a)))));
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k, b = i * sides + ((k + 1) % sides), c = a + sides, d = b + sides;
      indices.push(a, b, c, b, d, c);
    }
  }
  return { id, color, ...(finish ? { finish } : {}), form: { kind: 'mesh', positions, indices, doubleSided: true } };
}

/** Pot tourne a bord roule, terre dedans ; renvoie le dessus de la terre. */
function pot(cx: number, cz: number, d: number, h: number, color: string, s: Solid[], y0 = 0): number {
  const r = d / 2;
  s.push(turned('pot', [cx, y0, cz], [[0, 0], [r * 0.74, 0], [r * 0.9, h * 0.82], [r, h * 0.84], [r, h], [r * 0.9, h], [r * 0.87, h * 0.9], [0, h * 0.9]], color,
    { segments: 28, finish: 'satin' }));
  s.push(cyl('terre', [cx, y0 + h * 0.92, cz], [d * 0.85, 6, d * 0.85], SOIL, { segments: 20 }));
  return y0 + h * 0.92 + 3;
}

/**
 * Bande claire au milieu d'une feuille (chlorophytum panache) : reprend les rangees [bord, nervure, bord] de la
 * feuille verte, en garde la part centrale `frac` et la souleve de `lift` mm cote face superieure.
 */
function stripe(id: string, green: Solid, frac: number, lift: number, color: string): Solid {
  if (green.form.kind !== 'mesh') throw new Error('feuille attendue');
  const p = green.form.positions, rows = p.length / 9, positions: number[] = [], indices: number[] = [];
  for (let i = 0; i < rows; i++) {
    const at = (k: number): Vec3 => [p[i * 9 + k * 3], p[i * 9 + k * 3 + 1], p[i * 9 + k * 3 + 2]];
    const L = at(0), C = at(1), R = at(2), mid = mul(add(L, R), 0.5);
    const n = Math.hypot(...sub(C, mid)) > 1e-6 ? unit(sub(C, mid)) : [0, 0, 0] as Vec3;
    const o = mul(n, lift);
    positions.push(...add(add(C, mul(sub(L, C), frac)), o), ...add(C, o), ...add(add(C, mul(sub(R, C), frac)), o));
  }
  for (let i = 0; i < rows - 1; i++) {
    const a = i * 3, b = (i + 1) * 3;
    indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  return { id, color, form: { kind: 'mesh', positions, indices, doubleSided: true } };
}

// ---------------------------------------------------------------------------------------------------------------

/** Plante araignee : rosette de longues feuilles rubanees panachees, arquees et retombantes, stolons a plantules. */
export const spiderPlant: ModelDef = {
  label: 'Plante araignee (chlorophytum panache)',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(31), cx = W / 2, cz = D / 2;
    const ph = H * 0.34, pd = Math.min(W, D) * 0.4;
    const soil = pot(cx, cz, pd, ph, c.accent, s);
    const cream = '#ebe5bf';
    const n = 56, top = H - soil;
    for (let j = 0; j < n; j++) {
      const a = j * 2.39996 + random() * 0.3, dx = Math.cos(a), dz = Math.sin(a);
      const Rd = 1 / Math.hypot(dx / (W / 2), dz / (D / 2)); // demi-etendue de l'enveloppe dans cette direction
      const up = Math.pow(random(), 0.8); // 1 = dressee, 0 = retombante
      const reach = Rd * (0.5 + 0.42 * (1 - up)) * (0.82 + random() * 0.18);
      const rise = top * (0.32 + 0.6 * up) * (0.8 + random() * 0.2), droop = rise * (0.35 + (1 - up) * 1.25);
      const at = (t: number, y: number): Vec3 => [cx + dx * (6 + reach * t), soil + y, cz + dz * (6 + reach * t)];
      const pts = [at(0, -4), at(0.3, rise * 0.85), at(0.62, rise), at(0.86, rise - droop * 0.45), at(1, rise - droop)];
      const green = random() < 0.25 ? shade(c.main, 0.82) : c.main;
      const g = leaf(`feuille-${j}`, pts, 17, green, { up: [-dz * 0.15, 1, dx * 0.15], widest: 0.35, fold: 0.14 });
      s.push(g, stripe(`panache-${j}`, g, 0.38, 0.7, cream));
    }
    // Stolons : tiges claires qui retombent par-dessus le pot, plantule au bout.
    for (let k = 0; k < 3; k++) {
      const a = 0.6 + k * 2.2, dx = Math.cos(a), dz = Math.sin(a);
      const Rd = 1 / Math.hypot(dx / (W / 2), dz / (D / 2)), end = Rd * 0.72;
      const at = (r: number, y: number): Vec3 => [cx + dx * r, y, cz + dz * r];
      const tip = at(end, H * (0.16 + k * 0.05));
      s.push(tube(`stolon-${k}`, [at(10, soil), at(end * 0.45, soil + top * 0.35), at(end * 0.85, soil + top * 0.1), tip], 2.2, '#d9cf9c', { sides: 5 }));
      for (let m = 0; m < 7; m++) {
        const b = m * 0.9 + random(), ex = Math.cos(b), ez = Math.sin(b), l = 45 + random() * 25;
        const pa = (t: number, y: number): Vec3 => [tip[0] + ex * l * t, tip[1] + y, tip[2] + ez * l * t];
        s.push(leaf(`plantule-${k}-${m}`, [tip, pa(0.45, l * 0.35), pa(1, l * 0.15)], 9, shade(c.main, 1.1),
          { up: [-ez * 0.2, 1, ex * 0.2], widest: 0.35 }));
      }
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------

/** Contour d'une feuille de monstera (unites mm, petiole en (0, 0), pointe en (0, L)) : coeur, entailles, fenetres. */
function monsteraBlade(L: number, slits: number, windows: boolean, random: () => number): { outline: P2[]; holes: P2[][] } {
  const ctrl: Vec3[] = [[0, 0, 0], [0.13, -0.1, 0], [0.31, -0.07, 0], [0.44, 0.13, 0], [0.46, 0.36, 0], [0.39, 0.61, 0], [0.22, 0.85, 0], [0, 1, 0]]
    .map(([x, y]) => [x * L, y * L, 0] as Vec3);
  const edge = smoothPath(ctrl, 7).map(([x, y]) => [x, y] as P2);
  const half = (): { pts: P2[]; inner: P2[] } => {
    const marks = new Set<number>(), inner: P2[] = [];
    for (let k = 0; k < slits; k++) {
      const t = 0.24 + (0.6 * (k + 0.5)) / slits + (random() - 0.5) * 0.04;
      marks.add(Math.round(t * (edge.length - 1)));
    }
    const pts = edge.map(([x, y], i): P2 => {
      if (!marks.has(i)) return [x, y];
      const depth = 0.55 + random() * 0.12, m: P2 = [0.07 * L, y - 0.13 * L];
      const p: P2 = [x + (m[0] - x) * depth, y + (m[1] - y) * depth];
      inner.push(p);
      return p;
    });
    return { pts, inner };
  };
  const right = half(), left = half();
  const outline: P2[] = [...right.pts, ...left.pts.slice(1, -1).map(([x, y]) => [-x, y] as P2).reverse()];
  const holes: P2[][] = [];
  if (windows) {
    for (const [side, inner] of [[1, right.inner], [-1, left.inner]] as const) {
      const ys = inner.map(p => p[1]).sort((a, b) => a - b);
      for (let k = 0; k < ys.length - 1; k++) {
        const y = (ys[k] + ys[k + 1]) / 2 + 0.03 * L, x = side * 0.125 * L, rx = 0.022 * L, ry = 0.045 * L;
        holes.push(Array.from({ length: 8 }, (_, i) => [x + rx * Math.cos((i * Math.PI) / 4), y + ry * Math.sin((i * Math.PI) / 4)] as P2));
      }
    }
  }
  return { outline, holes };
}

/** Monstera : grandes feuilles en coeur entaillees et fenetrees sur longues tiges, pot ceramique blanc a motif. */
export const monstera: ModelDef = {
  label: 'Monstera en pot ceramique',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(47), cx = W / 2, cz = D / 2;
    const pd = Math.min(W, D) * 0.36, ph = H * 0.26;
    const soil = pot(cx, cz, pd, ph, c.accent, s);
    // Motif du pot : bande orangee et taches noires.
    const r = pd / 2, rAt = (y: number) => r * (0.74 + (0.16 * y) / (ph * 0.82)) + 1.2;
    s.push(turned('pot-bande', [cx, ph * 0.42, cz], [[rAt(ph * 0.42), 0], [rAt(ph * 0.56), ph * 0.14]], '#c8642a', { segments: 28 }));
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.3, y = ph * (k % 2 ? 0.28 : 0.7), rr = rAt(Math.min(y, ph * 0.82)) + 0.5;
      s.push(ball(`pot-motif-${k}`, [cx + Math.sin(a) * rr, y, cz + Math.cos(a) * rr], [pd * 0.12, ph * 0.13, 3], '#26221f',
        { rot: [0, a * DEG, 0] }));
    }
    // Feuilles : [azimut deg (0 = devant), hauteur du petiole / H, recul / demi-enveloppe, longueur / demi-enveloppe, pente deg, roulis deg, entailles]
    const leaves: [number, number, number, number, number, number, number][] = [
      [200, 0.8, 0.3, 0.55, 30, 10, 4], [325, 0.72, 0.28, 0.6, 12, -14, 5], [95, 0.6, 0.38, 0.56, -12, 6, 4],
      [262, 0.55, 0.38, 0.58, -18, -8, 5], [25, 0.66, 0.3, 0.55, 4, 12, 4], [150, 0.44, 0.5, 0.48, -32, 0, 3],
      [235, 0.4, 0.52, 0.45, -38, 6, 3], [60, 0.84, 0.12, 0.36, 48, 0, 1],
    ];
    leaves.forEach(([az, hy, back, lf, elev, roll, slits], j) => {
      const a = az / DEG, dx = Math.sin(a), dz = Math.cos(a);
      const Rd = 1 / Math.hypot(dx / (W / 2), dz / (D / 2)), L = Rd * lf;
      const attach: Vec3 = [cx + dx * Rd * back, H * hy, cz + dz * Rd * back];
      // Petiole : part du centre de la terre, monte puis s'incline vers la feuille.
      s.push(tube(`petiole-${j}`, [[cx + dx * 6, soil - 10, cz + dz * 6], [cx + dx * Rd * back * 0.3, soil + (attach[1] - soil) * 0.65, cz + dz * Rd * back * 0.3],
        attach], 5, shade(c.main, 1.25), { sides: 6 }));
      const blade = monsteraBlade(L, slits, slits >= 3, random);
      const xs = blade.outline.map(p => p[0]), ys = blade.outline.map(p => p[1]);
      const centre: Vec3 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, 0];
      const green = j % 3 === 1 ? shade(c.main, 0.85) : j === 7 ? shade(c.main, 1.25) : c.main;
      const local: Solid[] = [
        prism(`feuille-${j}`, blade.outline, 3, centre, green, { holes: blade.holes }),
        tube(`nervure-${j}`, [[0, -0.02 * L, 2], [0, 0.45 * L, 2.2], [0, 0.9 * L, 2]], 2.2, shade(c.main, 1.35), { sides: 4 }),
      ];
      const tilted = transform(local, { rot: [90 - elev, 0, roll] });
      s.push(...transform(tilted, { rot: [0, Math.atan2(dx, dz) * DEG, 0], translate: attach }));
    });
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------

/** Plante suspendue : suspension en macrame (anneau, noeuds, filet, gland), pot rond, tiges retombantes de pothos. */
export const hangingPlant: ModelDef = {
  label: 'Plante suspendue en macrame',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(59), cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2;
    const cord = '#e6dcc4', pr = R * 0.56, ph = H * 0.13, potY = H * 0.42, potTop = potY + ph;
    s.push(turned('pot', [cx, potY, cz], [[0, 0], [pr * 0.55, 0], [pr * 0.86, ph * 0.22], [pr, ph * 0.6], [pr * 0.97, ph], [pr * 0.86, ph], [0, ph * 0.93]],
      c.accent, { segments: 28, finish: 'satin' }));
    s.push(cyl('terre', [cx, potY + ph * 0.9, cz], [pr * 1.7, 6, pr * 1.7], SOIL, { segments: 20 }));
    const soil = potY + ph * 0.93;
    // Macrame : anneau, noeud haut, 4 cordons qui se divisent en filet losange, noeud bas et gland.
    const ringR = R * 0.15;
    s.push(tube('anneau', Array.from({ length: 10 }, (_, i) => [cx + ringR * Math.cos((i * Math.PI) / 5), H - ringR - 4 + ringR * Math.sin((i * Math.PI) / 5), cz] as Vec3),
      3.5, '#b89a6a', { closed: true, sides: 6 }));
    const knotY = H - ringR * 2 - 20, at = (a: number, r: number, y: number): Vec3 => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
    s.push(cyl('noeud-haut', [cx, knotY, cz], [16, 34, 16], cord, { segments: 10 }));
    const splitY = potTop + (knotY - potTop) * 0.3, rimY = potTop - ph * 0.12, under = potY - 28;
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2, split = at(a, pr * 0.72, splitY);
      s.push(tube(`cordon-${k}`, [[cx, knotY - 12, cz], at(a, pr * 0.35, (knotY + splitY) / 2), split], 2.4, cord, { sides: 6 }));
      s.push(cyl(`noeud-${k}`, split, [11, 22, 11], cord, { segments: 8 }));
      for (const side of [-1, 1]) {
        s.push(tube(`filet-${k}${side > 0 ? 'd' : 'g'}`, [split, at(a + (side * Math.PI) / 8, pr * 1.03, (splitY + rimY) / 2 - 5), at(a + (side * Math.PI) / 4, pr * 1.04, rimY)],
          2.2, cord, { sides: 6 }));
      }
      // Sous chaque noeud du filet (azimuts 0, 90...), un cordon descend le long du pot jusqu'au noeud bas.
      const b = (k * Math.PI) / 2;
      s.push(cyl(`noeud-filet-${k}`, at(b, pr * 1.04, rimY), [10, 18, 10], cord, { segments: 8 }));
      s.push(tube(`berceau-${k}`, [at(b, pr * 1.04, rimY), at(b, pr * 1.03, potY + ph * 0.55), at(b, pr * 0.62, potY + 4), at(b, 10, under + 8)],
        2.2, cord, { sides: 6 }));
    }
    s.push(cyl('noeud-bas', [cx, under, cz], [20, 30, 20], cord, { segments: 10 }));
    for (let k = 0; k < 10; k++) {
      const a = k * 0.63, l = H * (0.12 + random() * 0.03);
      s.push(tube(`gland-${k}`, [at(a, 4, under - 10), at(a, 10, under - l * 0.5), at(a, 14 + random() * 6, under - l)], 1.5, cord, { sides: 4 }));
    }
    // Tiges retombantes : passent par-dessus le bord puis pendent jusqu'en bas de l'enveloppe ; feuilles en coeur alternees.
    const vines = 8;
    for (let v = 0; v < vines; v++) {
      const a = (v / vines) * Math.PI * 2 + random() * 0.4, low = H * (0.01 + random() * 0.3) * (v % 3 === 0 ? 0.1 : 1);
      const rr = (k: number) => Math.min(R * 0.72, pr * (1.08 + 0.12 * k));
      const ctrl: Vec3[] = [at(a, pr * 0.6, soil), at(a, pr * 1.02, potTop + 22), at(a + 0.05, rr(0.3), potTop - ph * 0.6)];
      const steps = 4;
      for (let k = 1; k <= steps; k++) ctrl.push(at(a + Math.sin(k * 1.7 + v) * 0.12, rr(k / steps) + Math.sin(k * 2.3 + v) * 6, potTop - ph * 0.6 - ((potTop - ph * 0.6 - low) * k) / steps));
      s.push(tube(`tige-${v}`, ctrl, 1.8, '#5b7a34', { sides: 4, perSegment: 4 }));
      const path = smoothPath(ctrl, 6);
      let acc = 0, side = v % 2 ? 1 : -1, n = 0;
      for (let i = 1; i < path.length; i++) {
        acc += Math.hypot(...sub(path[i], path[i - 1]));
        if (acc < 48 || i < 4) continue;
        acc = 0;
        const node = path[i], T = unit(sub(path[Math.min(path.length - 1, i + 1)], path[i - 1]));
        const out = unit([node[0] - cx, 0, node[2] - cz]), lat = unit(cross([0, 1, 0], out));
        const len = 44 + random() * 22, sd = mul(lat, side), down: Vec3 = [0, -1, 0];
        side = -side;
        const base = add(node, mul(out, 3));
        const mid = add(add(base, mul(sd, len * 0.3)), add(mul(out, 10), mul(down, len * 0.2)));
        const tip = add(add(base, mul(sd, len * 0.55)), add(mul(out, 16), mul(down, len * 0.85)));
        const col = random() < 0.25 ? shade(c.main, 1.25) : random() < 0.3 ? shade(c.main, 0.8) : c.main;
        s.push(leaf(`feuille-${v}-${n++}`, [base, mid, tip], len * 0.72, col, { up: add(out, mul(T, 0.1)), widest: 0.3, fold: 0.1, perSegment: 4 }));
      }
    }
    // Quelques feuilles dressees au-dessus de la terre.
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + random() * 0.3, dx = Math.sin(a), dz = Math.cos(a), len = 50 + random() * 15, rise = 20 + random() * 30;
      const node: Vec3 = [cx + dx * pr * 0.35, soil + rise, cz + dz * pr * 0.35];
      s.push(tube(`petiole-${k}`, [[cx + dx * 8, soil, cz + dz * 8], node], 1.6, '#5b7a34', { sides: 4, smooth: false }));
      s.push(leaf(`feuille-haut-${k}`, [node, [node[0] + dx * len * 0.5, node[1] + 10, node[2] + dz * len * 0.5], [node[0] + dx * len, node[1] - 8, node[2] + dz * len]],
        len * 0.72, c.main, { up: [-dz * 0.2, 1, dx * 0.2], widest: 0.3, fold: 0.1, perSegment: 4 }));
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------

/** Grand vase et bouquet de fleurs sechees : eucalyptus, monnaie du pape, plumets, ombelles, tiges et feuilles brunes. */
export const driedBouquet: ModelDef = {
  label: 'Vase et bouquet de fleurs sechees',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(73), cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2;
    const vh = H * 0.33, vr = R * 0.36;
    s.push(turned('vase', [cx, 0, cz], [[0, 0], [vr * 0.62, 0], [vr * 0.93, vh * 0.15], [vr, vh * 0.4], [vr * 0.84, vh * 0.68], [vr * 0.5, vh * 0.85],
      [vr * 0.44, vh * 0.94], [vr * 0.54, vh], [vr * 0.42, vh], [vr * 0.36, vh * 0.92], [0, vh * 0.9]], c.accent, { segments: 32, finish: 'satin' }));
    const neck: Vec3 = [cx, vh * 0.96, cz], stem = shade(c.main, 0.5);
    const euca = '#8e9b88', coin = '#ede4cf', plume = shade(c.main, 1.32), umbel = shade(c.main, 0.72), brown = shade(c.main, 0.62);
    const n = 46;
    for (let j = 0; j < n; j++) {
      const az = j * 2.39996 + random() * 0.2, tilt = 0.1 + 0.68 * Math.sqrt(random()), dx = Math.sin(az), dz = Math.cos(az);
      const Rd = 1 / Math.hypot(dx / (W / 2), dz / (D / 2));
      const kind = ['euca', 'monnaie', 'plumet', 'ombelle', 'plumet', 'brun', 'euca', 'feuille', 'plumet'][j % 9];
      const room = kind === 'monnaie' || kind === 'euca' ? 40 : 30;
      const Ls = Math.min(((H * 0.96 - neck[1] - room) / Math.cos(tilt)) * (0.72 + random() * 0.28), (Rd * 0.92 - room) / Math.sin(tilt));
      const dir = (k: number): Vec3 => [dx * Math.sin(tilt * k), Math.cos(tilt * k), dz * Math.sin(tilt * k)];
      const start = add(neck, mul([dx, 0, dz], vr * 0.25));
      const tip = add(start, mul(dir(1.12), Ls)), mid = add(start, mul(dir(0.9), Ls * 0.5));
      const ctrl: Vec3[] = [[cx + dx * 4, vh * 0.55, cz + dz * 4], start, mid, tip];
      s.push(tube(`tige-${j}`, ctrl, kind === 'brun' ? 3 : 2, stem, { sides: 4, perSegment: 4 }));
      const path = smoothPath(ctrl, 6), along = (t: number) => path[Math.min(path.length - 1, Math.round(t * (path.length - 1)))];
      const T = unit(sub(tip, along(0.9)));
      const side0 = unit(cross(T, [0, 1, 0]).every(v => Math.abs(v) < 1e-6) ? [1, 0, 0] : cross(T, [0, 1, 0]));
      if (kind === 'euca') {
        // Paires de feuilles rondes le long du haut de la tige.
        for (let k = 0; k < 8; k++) {
          const p = along(0.36 + k * 0.08);
          for (const sg of [-1, 1]) {
            const sd = mul(side0, sg), l = 24 - k * 1.2;
            s.push(leaf(`euca-${j}-${k}${sg > 0 ? 'd' : 'g'}`, [p, add(p, add(mul(sd, l), [0, 4, 0]))], l * 0.95, euca,
              { up: [0, 1, 0], widest: 0.5, fold: 0.06, perSegment: 5 }));
          }
        }
      } else if (kind === 'monnaie') {
        // Monnaie du pape : disques nacres sur courts pedoncules.
        for (let k = 0; k < 7; k++) {
          const p = along(0.4 + k * 0.085), a = k * 2.1 + random(), off = add(mul(side0, Math.cos(a) * 22), [0, 10 + Math.sin(a) * 8, 0]);
          const q = add(p, off);
          s.push(tube(`pedoncule-${j}-${k}`, [p, q], 1, stem, { sides: 4, smooth: false }));
          const b = random() * Math.PI * 2, nrm: Vec3 = [Math.cos(b), (random() - 0.5) * 0.6, Math.sin(b)];
          s.push(spindle(`disque-${j}-${k}`, add(q, [0, 18, 0]), nrm, [[0, 0], [20, 0], [20, 1.2], [0, 1.2]], coin, 14, 'satin'));
        }
      } else if (kind === 'plumet') {
        const l = 95 + random() * 45;
        s.push(spindle(`plumet-${j}`, sub(tip, mul(T, 5)), T, [[0, 0], [9, l * 0.12], [19, l * 0.4], [16, l * 0.7], [0, l]], plume));
      } else if (kind === 'ombelle') {
        // Ombelle sechee : rayons en parasol, petites capitules au bout.
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2, u = cross(T, side0);
          const ray = unit(add(T, add(mul(side0, Math.cos(a) * 0.75), mul(u, Math.sin(a) * 0.75))));
          const end = add(tip, mul(ray, 38));
          s.push(tube(`rayon-${j}-${k}`, [tip, end], 0.8, umbel, { sides: 4, smooth: false }));
          s.push(spindle(`capitule-${j}-${k}`, sub(end, mul(ray, 1)), ray, [[0, 0], [6, 1], [6, 3], [0, 5]], umbel, 7));
        }
      } else if (kind === 'brun') {
        // Rameau brun : petites branches et boutons.
        for (let k = 0; k < 4; k++) {
          const p = along(0.55 + k * 0.11), a = k * 2.3 + random();
          const end = add(p, add(mul(side0, Math.cos(a) * 45), [Math.sin(a) * 10, 40, Math.cos(a) * 10]));
          s.push(tube(`rameau-${j}-${k}`, [p, end], 1.6, stem, { sides: 4, smooth: false }));
          s.push(turned(`bouton-${j}-${k}`, sub(end, [0, 6, 0]), [[0, 0], [6, 4], [5, 10], [0, 13]], brown, { segments: 6 }));
        }
        s.push(turned(`tete-${j}`, sub(tip, [0, 8, 0]), [[0, 0], [10, 5], [11, 12], [6, 18], [0, 20]], brown, { segments: 8 }));
      } else {
        // Grande feuille sechee (palme, graminee) dans la teinte du bouquet.
        const p = along(0.4), out: Vec3 = [dx, 0, dz], l = Math.min(Ls * 0.7, Rd * 0.7);
        s.push(leaf(`feuille-${j}`, [p, add(p, add(mul(out, l * 0.45), [0, l * 0.35, 0])), add(p, add(mul(out, l), [0, l * 0.2, 0]))], 50, c.main,
          { up: [-dz * 0.3, 1, dx * 0.3], widest: 0.4, fold: 0.25 }));
        s.push(spindle(`epi-${j}`, tip, T, [[0, 0], [6, 12], [8, 35], [0, 60]], c.main, 6));
      }
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------

/** Aloe : rosette de feuilles charnues, epaisses, pointues et finement dentees, en pot. */
export const aloe: ModelDef = {
  label: 'Aloe en pot',
  build(W, H, D, c) {
    const s: Solid[] = [], random = rng(83), cx = W / 2, cz = D / 2;
    const soil = pot(cx, cz, Math.min(W, D) * 0.42, H * 0.3, c.accent, s);
    const n = 17, top = H - soil, under = shade(c.main, 0.8), tooth = '#d6dcb2';
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), a = j * 2.39996 + random() * 0.2, dx = Math.cos(a), dz = Math.sin(a);
      const Rd = 1 / Math.hypot(dx / (W / 2), dz / (D / 2));
      const elev = (30 + 45 * t + random() * 8) / DEG; // feuilles exterieures etalees, interieures dressees
      const L = Math.min((Rd * 0.94) / Math.cos(elev * 0.8), (top * 0.95) / Math.sin(elev)) * (0.85 - t * 0.25);
      const at = (k: number, e: number): Vec3 => [cx + dx * (5 + L * k * Math.cos(e)), soil - 8 + L * k * Math.sin(e), cz + dz * (5 + L * k * Math.cos(e))];
      const pts = [at(0, elev), at(0.35, elev), at(0.7, elev * 0.88), at(1, elev * 0.72)];
      const nrm: Vec3 = [-dx * Math.sin(elev), Math.cos(elev), -dz * Math.sin(elev)];
      const width = L * 0.27;
      const upper = leaf(`feuille-${j}`, pts, width, c.main, { up: nrm, widest: 0.22, fold: -0.12 });
      s.push(upper, leaf(`dessous-${j}`, pts, width, under, { up: nrm, widest: 0.22, fold: -0.5 }));
      // Dents sur les bords (sommets gauche / droite des rangees de la feuille).
      if (upper.form.kind !== 'mesh') continue;
      const p = upper.form.positions, rows = p.length / 9;
      for (let i = 3; i < rows - 3; i += 3) {
        const C: Vec3 = [p[i * 9 + 3], p[i * 9 + 4], p[i * 9 + 5]];
        for (const k of [0, 2]) {
          const E: Vec3 = [p[i * 9 + k * 3], p[i * 9 + k * 3 + 1], p[i * 9 + k * 3 + 2]], o = unit(sub(E, C));
          s.push(spindle(`dent-${j}-${i}-${k}`, sub(E, mul(o, 1)), o, [[1.5, 0], [0, 6]], tooth, 4));
        }
      }
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------------------------

/** Pot de fleurs vide en terre cuite : gros rebord, interieur creux, soucoupe (accent). */
export const flowerPot: ModelDef = {
  label: 'Pot de fleurs vide et soucoupe',
  build(W, H, D, c) {
    const s: Solid[] = [], cx = W / 2, cz = D / 2, R = Math.min(W, D) / 2;
    const sh = H * 0.08, y0 = H * 0.025, h = H - y0;
    s.push(turned('soucoupe', [cx, 0, cz], [[0, 0], [R * 0.84, 0], [R * 0.93, sh], [R * 0.88, sh], [R * 0.8, sh * 0.3], [0, sh * 0.3]], c.accent,
      { segments: 32, finish: 'matte' }));
    s.push(turned('pot', [cx, y0, cz], [[0, 0], [R * 0.64, 0], [R * 0.67, h * 0.02], [R * 0.85, h * 0.76], [R * 0.86, h * 0.78], [R, h * 0.8], [R, h * 0.99],
      [R * 0.98, h], [R * 0.88, h], [R * 0.85, h * 0.97], [R * 0.72, h * 0.3], [R * 0.6, h * 0.08], [0, h * 0.08]], c.main, { segments: 32, finish: 'matte' }));
    s.push(cyl('fond', [cx, y0 + h * 0.08 + 0.6, cz], [R * 1.18, 1, R * 1.18], shade(c.main, 0.7), { segments: 24 }));
    return s;
  },
};
