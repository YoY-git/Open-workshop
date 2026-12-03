import { circleSegments } from '../tessellation';
import type { Finish, Piece, PieceForm, Vec3 } from '../types';

/**
 * Kit de modelage des objets releves detailles. On decrit un objet en millimetres dans le repere du meuble
 * (x largeur, y hauteur, z de l'arriere vers l'avant ; la face avant regarde +z) avec des formes simples ; le kit
 * calcule leurs boites englobantes, les met a l'echelle de l'enveloppe demandee et en fait des pieces.
 * Tout est pur (aucun Three.js) : la geometrie est construite plus tard par `geometry.ts`.
 */

type ShapedForm = Exclude<PieceForm, { kind: 'mesh' }>;
type MeshForm = Extract<PieceForm, { kind: 'mesh' }>;
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export type Solid =
  | { id: string; color: string; finish?: Finish; center: Vec3; form: ShapedForm }
  | { id: string; color: string; finish?: Finish; form: MeshForm };

export interface Opts { finish?: Finish; rot?: Vec3 }

const DEG = Math.PI / 180;
const isShaped = (s: Solid): s is Extract<Solid, { center: Vec3 }> => s.form.kind !== 'mesh';

// ---------------------------------------------------------------------------------------------------------------
// Rotations (meme convention que Three.js : Euler XYZ, R = Rx . Ry . Rz ; matrice rangee par lignes)

export function matrixFromEuler([x, y, z]: Vec3): Mat3 {
  const a = Math.cos(x * DEG), b = Math.sin(x * DEG), c = Math.cos(y * DEG), d = Math.sin(y * DEG);
  const e = Math.cos(z * DEG), f = Math.sin(z * DEG);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
}

export function eulerFromMatrix(m: Mat3): Vec3 {
  const y = Math.asin(Math.min(1, Math.max(-1, m[2])));
  if (Math.abs(m[2]) < 0.9999999) return [Math.atan2(-m[5], m[8]) / DEG, y / DEG, Math.atan2(-m[1], m[0]) / DEG];
  return [Math.atan2(m[7], m[4]) / DEG, y / DEG, 0];
}

const mul = (p: Mat3, q: Mat3): Mat3 => {
  const r = new Array(9).fill(0) as Mat3;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += p[i * 3 + k] * q[k * 3 + j];
  return r;
};
const apply = (m: Mat3, [x, y, z]: Vec3): Vec3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => { const l = len(a); return l > 1e-12 ? scale(a, 1 / l) : [0, 1, 0]; };

/** Demi-etendues de la boite englobante d'une forme tournee. */
function halfExtents(form: ShapedForm): Vec3 {
  const m = matrixFromEuler(form.rot ?? [0, 0, 0]), s = form.size;
  return [0, 1, 2].map(i => (Math.abs(m[i * 3]) * s[0] + Math.abs(m[i * 3 + 1]) * s[1] + Math.abs(m[i * 3 + 2]) * s[2]) / 2) as Vec3;
}

function solidBox(s: Solid): { min: Vec3; max: Vec3 } {
  if (isShaped(s)) { const h = halfExtents(s.form); return { min: sub(s.center, h), max: add(s.center, h) }; }
  const p = s.form.positions, min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
  return { min, max };
}

/** Boite englobante d'un ensemble de formes. */
export function aabb(solids: Solid[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const s of solids) {
    const b = solidBox(s);
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.min[k]); max[k] = Math.max(max[k], b.max[k]); }
  }
  return { min, max };
}

// ---------------------------------------------------------------------------------------------------------------
// Formes

const shaped = (id: string, color: string, center: Vec3, form: ShapedForm, o: Opts = {}): Solid =>
  ({ id, color, ...(o.finish ? { finish: o.finish } : {}), center, form: { ...form, ...(o.rot ? { rot: o.rot } : {}) } });

/** Pave droit depuis son coin bas, gauche, arriere (tourne autour de son centre si `rot`). */
export const block = (id: string, min: Vec3, size: Vec3, color: string, o: Opts = {}) =>
  shaped(id, color, add(min, scale(size, 0.5)), { kind: 'box', size }, o);

/** Pave aux aretes arrondies (rayon en mm). */
export const rbox = (id: string, min: Vec3, size: Vec3, radius: number, color: string, o: Opts = {}) =>
  shaped(id, color, add(min, scale(size, 0.5)), { kind: 'rounded', size, radius }, o);

/** Ellipsoide (ou dome si `cap` < 1) de taille `size`, centre en `center`. */
export const ball = (id: string, center: Vec3, size: Vec3, color: string, o: Opts & { cap?: number } = {}) =>
  shaped(id, color, center, { kind: 'sphere', size, ...(o.cap !== undefined ? { cap: o.cap } : {}) }, o);

/** Cylindre (ou tronc de cone) d'axe y local, centre en `center`. */
export const cyl = (id: string, center: Vec3, size: Vec3, color: string, o: Opts & { top?: number; bottom?: number; segments?: number } = {}) =>
  shaped(id, color, center, { kind: 'cylinder', size, ...(o.top !== undefined ? { top: o.top } : {}),
    ...(o.bottom !== undefined ? { bottom: o.bottom } : {}), ...(o.segments ? { segments: o.segments } : {}) }, o);

/** Barreau cylindrique d'un point a un autre (diametre en mm). */
export function post(id: string, from: Vec3, to: Vec3, diameter: number, color: string,
  o: Opts & { top?: number; bottom?: number; segments?: number; depth?: number } = {}): Solid {
  const d = sub(to, from), l = len(d), u = norm(d);
  const rot: Vec3 = [Math.atan2(u[2], u[1]) / DEG, 0, Math.atan2(-u[0], Math.hypot(u[1], u[2])) / DEG];
  return cyl(id, add(from, scale(d, 0.5)), [diameter, l, o.depth ?? diameter], color, { ...o, rot });
}

/** Piece tournee : profil [rayon, hauteur] en mm, pose sur `base` (centre du bas). `squash` aplatit en profondeur. */
export function turned(id: string, base: Vec3, profile: [number, number][], color: string,
  o: Opts & { ribs?: [number, number]; segments?: number; squash?: number } = {}): Solid {
  const r = Math.max(...profile.map(p => p[0])), ys = profile.map(p => p[1]);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  return shaped(id, color, [base[0], base[1] + (y0 + y1) / 2, base[2]], {
    kind: 'lathe', size: [2 * r, y1 - y0, 2 * r * (o.squash ?? 1)], profile,
    ...(o.ribs ? { ribs: o.ribs } : {}), ...(o.segments ? { segments: o.segments } : {}),
  }, o);
}

/** Plaque decoupee : contour [x, y] en mm (repere propre), extrudee de `thickness` sur z, centree en `center`. */
export function prism(id: string, outline: [number, number][], thickness: number, center: Vec3, color: string,
  o: Opts & { holes?: [number, number][][]; bevel?: number } = {}): Solid {
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
  return shaped(id, color, center, {
    kind: 'extrude', size: [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), thickness], outline,
    ...(o.holes ? { holes: o.holes } : {}), ...(o.bevel ? { bevel: o.bevel } : {}),
  }, o);
}

/** Points d'une courbe de Catmull-Rom passant par les points de controle (`perSegment` pas par segment). */
export function smoothPath(points: Vec3[], perSegment = 8): Vec3[] {
  if (points.length < 3) return points.map(p => [...p] as Vec3);
  const n = points.length, P = (i: number): Vec3 => i < 0 ? sub(scale(points[0], 2), points[1])
    : i >= n ? sub(scale(points[n - 1], 2), points[n - 2]) : points[i];
  const out: Vec3[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
        + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as Vec3);
    }
  }
  out.push([...points[n - 1]] as Vec3);
  return out;
}

const tangents = (path: Vec3[], closed: boolean): Vec3[] => path.map((_, i) => {
  const n = path.length;
  const prev = closed ? path[(i - 1 + n) % n] : path[Math.max(0, i - 1)], next = closed ? path[(i + 1) % n] : path[Math.min(n - 1, i + 1)];
  return norm(sub(next, prev));
});

/** Tube (barreau courbe, anse, cordon) le long d'un chemin, rayon en mm. */
export function tube(id: string, points: Vec3[], radius: number, color: string,
  o: Opts & { smooth?: boolean; sides?: number; closed?: boolean; perSegment?: number } = {}): Solid {
  // Un cordon fin n'a pas besoin de 8 cotes (meme tolerance que les cylindres, 5 au moins).
  const closed = !!o.closed, sides = o.sides ?? circleSegments(radius, 8, 5);
  const path = o.smooth === false ? points : smoothPath(closed ? [...points, points[0]] : points, o.perSegment ?? 6);
  if (closed && o.smooth !== false) path.pop();
  const T = tangents(path, closed);
  let N = norm(cross(T[0], Math.abs(T[0][0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const positions: number[] = [], indices: number[] = [];
  path.forEach((p, i) => {
    if (i > 0) N = norm(sub(N, scale(T[i], dot(N, T[i]))));
    const B = cross(T[i], N);
    for (let k = 0; k < sides; k++) {
      const a = (2 * Math.PI * k) / sides;
      positions.push(...add(p, add(scale(N, radius * Math.cos(a)), scale(B, radius * Math.sin(a)))));
    }
  });
  const rings = path.length, last = closed ? rings : rings - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % rings;
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k, b = i * sides + ((k + 1) % sides), c = j * sides + k, d = j * sides + ((k + 1) % sides);
      indices.push(a, c, b, b, c, d);
    }
  }
  if (!closed) {
    for (const [ring, flip] of [[0, true], [rings - 1, false]] as const) {
      const center = positions.length / 3;
      positions.push(...path[ring]);
      for (let k = 0; k < sides; k++) {
        const a = ring * sides + k, b = ring * sides + ((k + 1) % sides);
        indices.push(...(flip ? [center, b, a] : [center, a, b]));
      }
    }
  }
  return { id, color, ...(o.finish ? { finish: o.finish } : {}), form: { kind: 'mesh', positions, indices } };
}

/**
 * Feuille (ou lame, nappe etroite) : ruban double face le long d'un chemin, plus large au milieu, nervure centrale
 * relevee de `fold` (part de la largeur). `up` oriente le plat de la feuille (sa normale approximative).
 */
export function leaf(id: string, points: Vec3[], width: number, color: string,
  o: Opts & { up?: Vec3; fold?: number; smooth?: boolean; widest?: number; perSegment?: number } = {}): Solid {
  const path = o.smooth === false || points.length < 3 ? densify(points, o.perSegment ?? 8) : smoothPath(points, o.perSegment ?? 6);
  const T = tangents(path, false), up = o.up ?? [0, 1, 0], fold = o.fold ?? 0.12, widest = o.widest ?? 0.5;
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + len(sub(path[i], path[i - 1])));
  const total = lengths[lengths.length - 1] || 1;
  const positions: number[] = [], indices: number[] = [];
  path.forEach((p, i) => {
    const t = lengths[i] / total;
    // Profil : nul aux deux bouts, maximal a `widest` de la longueur.
    const u = t <= widest ? t / widest / 2 : 0.5 + (t - widest) / (1 - widest) / 2;
    const w = (width / 2) * Math.pow(Math.sin(Math.PI * u), 0.8);
    let S = cross(T[i], up);
    if (len(S) < 1e-6) S = cross(T[i], [1, 0, 0]);
    S = norm(S);
    const Nrm = norm(cross(S, T[i]));
    positions.push(...add(p, scale(S, -w)), ...add(p, scale(Nrm, fold * w)), ...add(p, scale(S, w)));
  });
  for (let i = 0; i < path.length - 1; i++) {
    const a = i * 3, b = (i + 1) * 3;
    indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  return { id, color, ...(o.finish ? { finish: o.finish } : {}), form: { kind: 'mesh', positions, indices, doubleSided: true } };
}

/** Points intermediaires sur une ligne brisee (pour une feuille droite). */
function densify(points: Vec3[], perSegment: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < perSegment; k++) out.push(add(points[i], scale(sub(points[i + 1], points[i]), k / perSegment)));
  out.push([...points[points.length - 1]] as Vec3);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Transformations, mise a l'enveloppe, pieces

/** Tourne (autour de `pivot`) puis deplace un groupe de formes. */
export function transform(solids: Solid[], t: { rot?: Vec3; pivot?: Vec3; translate?: Vec3 }): Solid[] {
  const R = matrixFromEuler(t.rot ?? [0, 0, 0]), pivot = t.pivot ?? [0, 0, 0], move = t.translate ?? [0, 0, 0];
  const point = (p: Vec3) => add(add(pivot, apply(R, sub(p, pivot))), move);
  return solids.map(s => {
    if (isShaped(s)) return { ...s, center: point(s.center), form: { ...s.form, rot: eulerFromMatrix(mul(R, matrixFromEuler(s.form.rot ?? [0, 0, 0]))) } };
    const positions: number[] = [];
    for (let i = 0; i < s.form.positions.length; i += 3) positions.push(...point(s.form.positions.slice(i, i + 3) as Vec3));
    return { ...s, form: { ...s.form, positions } };
  });
}

/** Copie miroir gauche-droite (x -> 2 * axe - x) ; les formes tournees gardent leur aspect par symetrie. */
export function mirrorX(solids: Solid[], axis: number, suffix = '-r'): Solid[] {
  return solids.map(s => {
    const id = s.id + suffix;
    if (isShaped(s)) {
      const r = s.form.rot ?? [0, 0, 0];
      return { ...s, id, center: [2 * axis - s.center[0], s.center[1], s.center[2]],
        form: { ...s.form, ...(s.form.rot ? { rot: [r[0], -r[1], -r[2]] as Vec3 } : {}),
          ...(s.form.outline ? { outline: s.form.outline.map(([x, y]) => [-x, y] as [number, number]).reverse() } : {}),
          ...(s.form.holes ? { holes: s.form.holes.map(h => h.map(([x, y]) => [-x, y] as [number, number]).reverse()) } : {}) } };
    }
    const positions = s.form.positions.map((v, i) => (i % 3 === 0 ? 2 * axis - v : v));
    const indices: number[] = [];
    for (let i = 0; i < s.form.indices.length; i += 3) indices.push(s.form.indices[i], s.form.indices[i + 2], s.form.indices[i + 1]);
    return { ...s, id, form: { ...s.form, positions, indices } };
  });
}

/**
 * Met les formes a l'echelle (par axe) pour que leur boite englobante remplisse exactement [0, W] x [0, H] x [0, D].
 * Une forme tournee garde sa rotation ; ses cotes suivent l'echelle de leur direction.
 */
export function fitToEnvelope(solids: Solid[], [W, H, D]: Vec3): Solid[] {
  let out = solids;
  for (let pass = 0; pass < 8; pass++) {
    const { min, max } = aabb(out), target = [W, H, D];
    const f = [0, 1, 2].map(k => (max[k] - min[k] > 1e-9 ? target[k] / (max[k] - min[k]) : 1)) as Vec3;
    if (f.every(v => Math.abs(v - 1) < 1e-9) && min.every(v => Math.abs(v) < 1e-9)) break;
    const map = (p: Vec3): Vec3 => [(p[0] - min[0]) * f[0], (p[1] - min[1]) * f[1], (p[2] - min[2]) * f[2]];
    out = out.map(s => {
      if (!isShaped(s)) {
        const positions = s.form.positions.map((v, i) => (v - min[i % 3]) * f[i % 3]);
        return { ...s, form: { ...s.form, positions } };
      }
      const m = matrixFromEuler(s.form.rot ?? [0, 0, 0]);
      const size = [0, 1, 2].map(j => s.form.size[j] * Math.hypot(f[0] * m[j], f[1] * m[3 + j], f[2] * m[6 + j])) as Vec3;
      return { ...s, center: map(s.center), form: { ...s.form, size } };
    });
  }
  return out;
}

/** Pieces d'objet releve (ni debitees ni achetees) : une par forme, boite = boite englobante de la forme. */
export function toPieces(solids: Solid[], moduleId: string): Piece[] {
  return solids.map(s => {
    const { min, max } = solidBox(s);
    const box = { x: min[0], y: min[1], z: min[2], dx: max[0] - min[0], dy: max[1] - min[1], dz: max[2] - min[2] };
    const axes = (['x', 'y', 'z'] as const).map((a, i) => [a, [box.dx, box.dy, box.dz][i]] as const).sort((p, q) => p[1] - q[1]);
    const form: PieceForm = isShaped(s) ? s.form : { ...s.form, positions: s.form.positions.map((v, i) => v - min[i % 3]) };
    return { id: `${moduleId}:${s.id}`, name: 'Objet releve', moduleId, material: 'surveyed', grain: 'free' as const,
      thicknessAxis: axes[0][0], supply: 'reclaimed' as const, color: s.color.toLowerCase(), box, form,
      ...(s.finish ? { finish: s.finish } : {}) };
  });
}
