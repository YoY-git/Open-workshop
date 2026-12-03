// Releve photo : outils d'image (affinage d'un coin clique, couleur moyenne d'une zone). Coordonnees en pixels.
import type { Pt } from './homography';

export interface Gray { width: number; height: number; data: ArrayLike<number> }
type Rgba = { width: number; height: number; data: ArrayLike<number> };

export function toGray(img: Rgba): Gray {
  const data = new Float32Array(img.width * img.height);
  for (let i = 0; i < data.length; i++) data[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2];
  return { width: img.width, height: img.height, data };
}

/** Coin le plus net (Shi-Tomasi : plus petite valeur propre du tenseur de structure, Sobel 3 x 3, fenetre 5 x 5)
 *  dans le disque de rayon `radius` autour de `p` ; null si l'image n'y a pas de coin (reponse < 1 % de 255^2). */
export function refineCorner(img: Gray, p: Pt, radius = 12): Pt | null {
  const { width: w, height: h, data } = img;
  const at = (x: number, y: number) => data[y * w + x];
  const x0 = Math.max(3, Math.floor(p.x - radius)), x1 = Math.min(w - 4, Math.ceil(p.x + radius));
  const y0 = Math.max(3, Math.floor(p.y - radius)), y1 = Math.min(h - 4, Math.ceil(p.y + radius));
  if (x0 > x1 || y0 > y1) return null;
  // Gradients sur la zone elargie de la fenetre.
  const gw = x1 - x0 + 5, gh = y1 - y0 + 5, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = x0 - 2 + i, y = y0 - 2 + j;
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
    gx[j * gw + i] = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
    gy[j * gw + i] = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
  }
  let best: Pt | null = null, bestR = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (Math.hypot(x - p.x, y - p.y) > radius) continue;
    let a = 0, b = 0, c = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const k = (y - y0 + 2 + dj) * gw + (x - x0 + 2 + di), u = gx[k], v = gy[k];
      a += u * u; b += u * v; c += v * v;
    }
    const r = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + b * b);
    if (r > bestR) { bestR = r; best = { x, y }; }
  }
  return bestR < 0.01 * 255 * 255 ? null : best;
}

export type WallCorner = 'BG' | 'BD' | 'HD' | 'HG';

interface EdgeLine { cx: number; cy: number; dx: number; dy: number; ts: number[] }

/** Coin d'un mur par intersection de ses aretes : droites ajustees (Hough puis moindres carres) sur les bords nets
 *  autour de `p` (lissage gaussien, Sobel, maxima locaux sous-pixel), puis jonctions ou deux droites se terminent
 *  toutes les deux (une arete qui traverse, comme le prolongement d'une lame de parquet, ne fait pas un coin). Le bord
 *  horizontal du mur doit partir vers la face (a droite pour un coin gauche) ; parmi les jonctions voisines du clic,
 *  la plus basse pour un coin bas (le sol, pas le haut de la plinthe), la plus haute pour un coin haut. null si
 *  aucune jonction nette, ou si celle-ci est a plus de `radius` du clic : le point se place alors a la main. */
export function refineWallCorner(img: Gray, p: Pt, corner: WallCorner, radius = 38): Pt | null {
  const { width: w, height: h, data } = img;
  const S = radius + 22, M = 5;
  const ax0 = Math.max(0, Math.floor(p.x - S - M)), ax1 = Math.min(w - 1, Math.ceil(p.x + S + M));
  const ay0 = Math.max(0, Math.floor(p.y - S - M)), ay1 = Math.min(h - 1, Math.ceil(p.y + S + M));
  const aw = ax1 - ax0 + 1, ah = ay1 - ay0 + 1;
  if (aw < 24 || ah < 24) return null;

  // Lissage gaussien (sigma 1,5), separable, bords recopies : les aretes faibles ressortent du bruit.
  const k = Array.from({ length: 9 }, (_, i) => Math.exp(-((i - 4) ** 2) / 4.5)), ks = k.reduce((a, b) => a + b);
  const tmp = new Float32Array(aw * ah), sm = new Float32Array(aw * ah);
  for (let j = 0; j < ah; j++) for (let i = 0; i < aw; i++) {
    let s = 0;
    for (let t = -4; t <= 4; t++) s += k[t + 4] * data[(ay0 + j) * w + ax0 + Math.min(aw - 1, Math.max(0, i + t))];
    tmp[j * aw + i] = s / ks;
  }
  for (let j = 0; j < ah; j++) for (let i = 0; i < aw; i++) {
    let s = 0;
    for (let t = -4; t <= 4; t++) s += k[t + 4] * tmp[Math.min(ah - 1, Math.max(0, j + t)) * aw + i];
    sm[j * aw + i] = s / ks;
  }

  // Gradients de Sobel ; seuil a 3 fois le module median (le bruit, les aretes etant minoritaires).
  const gx = new Float32Array(aw * ah), gy = new Float32Array(aw * ah), mag = new Float32Array(aw * ah);
  const at = (i: number, j: number) => sm[j * aw + i];
  for (let j = 1; j < ah - 1; j++) for (let i = 1; i < aw - 1; i++) {
    const u = at(i + 1, j - 1) + 2 * at(i + 1, j) + at(i + 1, j + 1) - at(i - 1, j - 1) - 2 * at(i - 1, j) - at(i - 1, j + 1);
    const v = at(i - 1, j + 1) + 2 * at(i, j + 1) + at(i + 1, j + 1) - at(i - 1, j - 1) - 2 * at(i, j - 1) - at(i + 1, j - 1);
    gx[j * aw + i] = u; gy[j * aw + i] = v; mag[j * aw + i] = Math.hypot(u, v);
  }
  const sorted = Float32Array.from(mag).sort();
  const thr = Math.max(4, 2 * sorted[sorted.length >> 1]);

  // Maxima locaux du module le long du gradient, position sous-pixel (parabole).
  const pts: { x: number; y: number; nx: number; ny: number }[] = [];
  for (let j = 2; j < ah - 2; j++) for (let i = 2; i < aw - 2; i++) {
    const m = mag[j * aw + i];
    if (m < thr) continue;
    const nx = gx[j * aw + i] / m, ny = gy[j * aw + i] / m, sx = Math.round(nx), sy = Math.round(ny);
    const a = mag[(j - sy) * aw + i - sx], b = mag[(j + sy) * aw + i + sx];
    if (m < a || m <= b) continue;
    const den = a - 2 * m + b, off = den < 0 ? Math.max(-0.5, Math.min(0.5, (a - b) / (2 * den))) : 0;
    pts.push({ x: ax0 + i + off * sx, y: ay0 + j + off * sy, nx, ny });
  }

  // Droites : pic de Hough (angle de la normale au degre, distance au pixel), ajustement, retrait, et ainsi de suite.
  const MIN = 14, NR = 2 * Math.ceil(1.5 * (S + M)) + 1, R0 = (NR - 1) / 2;
  const cs = Array.from({ length: 180 }, (_, a) => Math.cos((a * Math.PI) / 180));
  const sn = Array.from({ length: 180 }, (_, a) => Math.sin((a * Math.PI) / 180));
  const alive = pts.map(() => true), lines: EdgeLine[] = [];
  const fit = (idx: number[]) => {
    let cx = 0, cy = 0;
    for (const i of idx) { cx += pts[i].x; cy += pts[i].y; }
    cx /= idx.length; cy /= idx.length;
    let sxx = 0, sxy = 0, syy = 0;
    for (const i of idx) { const u = pts[i].x - cx, v = pts[i].y - cy; sxx += u * u; sxy += u * v; syy += v * v; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return { cx, cy, dx: Math.cos(th), dy: Math.sin(th) };
  };
  const inliers = (L: { cx: number; cy: number; dx: number; dy: number }, tol: number) => {
    const out: number[] = [];
    pts.forEach((q, i) => {
      if (!alive[i]) return;
      const d = Math.abs((q.x - L.cx) * L.dy - (q.y - L.cy) * L.dx);
      if (d <= tol && Math.abs(q.nx * L.dy - q.ny * L.dx) >= 0.978) out.push(i);   // normale a moins de 12 degres
    });
    return out;
  };
  for (let iter = 0; iter < 12; iter++) {
    const acc = new Uint16Array(180 * NR);
    pts.forEach((q, i) => {
      if (!alive[i]) return;
      const a0 = Math.round((Math.atan2(q.ny, q.nx) * 180) / Math.PI);
      for (let da = -3; da <= 3; da++) {
        const a = (((a0 + da) % 180) + 180) % 180;
        acc[a * NR + Math.round((q.x - p.x) * cs[a] + (q.y - p.y) * sn[a]) + R0]++;
      }
    });
    let best = 0, bi = 0;
    for (let c = 0; c < acc.length; c++) if (acc[c] > best) { best = acc[c]; bi = c; }
    if (best < MIN) break;
    const a = Math.floor(bi / NR), rho = (bi % NR) - R0;
    const hough = { cx: p.x + rho * cs[a], cy: p.y + rho * sn[a], dx: -sn[a], dy: cs[a] };
    const first = inliers(hough, 2);
    if (first.length < 2) { alive.fill(false); break; }
    let L = fit(first), idx = inliers(L, 1.2);
    if (idx.length >= 2) { L = fit(idx); idx = inliers(L, 1.2); }
    for (const i of first) alive[i] = false;
    for (const i of idx) alive[i] = false;
    if (idx.length < MIN) continue;
    const rms = Math.sqrt(idx.reduce((s, i) => s + ((pts[i].x - L.cx) * L.dy - (pts[i].y - L.cy) * L.dx) ** 2, 0) / idx.length);
    if (rms > 0.7) continue;
    lines.push({ ...L, ts: idx.map(i => (pts[i].x - L.cx) * L.dx + (pts[i].y - L.cy) * L.dy) });
  }

  // Jonctions : deux droites a plus de 20 degres qui s'arretent toutes les deux au point d'intersection. Une arete s'y
  // arrete si elle part du point (appui de 3 a 9 px, le flou brouille les 3 premiers) et se prolonge d'un cote
  // (appui sur 60 % de 3 a 21 px), sans rien de l'autre (au plus un pas de 2 px de 3 a 9 px, 30 % de 3 a 21 px).
  const bins = (L: EdgeLine, tq: number, s: number, end: number) => {
    const set = new Set<number>();
    for (const t of L.ts) { const u = s * (t - tq); if (u >= 3 && u < end) set.add(Math.floor((u - 3) / 2)); }
    return set.size;
  };
  const ends = (L: EdgeLine, tq: number, s: number) =>
    bins(L, tq, s, 9) >= 2 && bins(L, tq, s, 21) >= 6 && bins(L, tq, -s, 9) <= 1 && bins(L, tq, -s, 21) <= 2;
  const fx = corner.endsWith('G') ? 1 : -1, bottom = corner.startsWith('B');
  const found: Pt[] = [];
  for (const A of lines) {
    if (Math.abs(A.dy) > Math.sin((35 * Math.PI) / 180)) continue;            // bord haut ou bas du mur
    for (const B of lines) {
      const cr = A.dx * B.dy - A.dy * B.dx;
      if (A === B || Math.abs(cr) < Math.sin((20 * Math.PI) / 180)) continue;
      const tA = ((B.cx - A.cx) * B.dy - (B.cy - A.cy) * B.dx) / cr;
      const q = { x: A.cx + tA * A.dx, y: A.cy + tA * A.dy };
      if (Math.hypot(q.x - p.x, q.y - p.y) > radius + 16) continue;              // un peu au-dela, voir plus bas
      const tB = (q.x - B.cx) * B.dx + (q.y - B.cy) * B.dy;
      if (ends(A, tA, Math.sign(A.dx) * fx) && (ends(B, tB, 1) || ends(B, tB, -1))) found.push(q);
    }
  }
  if (!found.length) return null;
  const outer = found.reduce((o, q) => (bottom ? q.y > o.y : q.y < o.y) ? q : o);
  // Coin vrai hors d'atteinte : null plutot que la jonction suivante (le haut de la plinthe pour un coin bas).
  if (Math.hypot(outer.x - p.x, outer.y - p.y) > radius) return null;
  const close = found.filter(q => Math.hypot(q.x - outer.x, q.y - outer.y) <= 2);
  return { x: close.reduce((s, q) => s + q.x, 0) / close.length, y: close.reduce((s, q) => s + q.y, 0) / close.length };
}

/** Coin d'un mur sur une photo de toute taille : la zone du clic est ramenee vers 2000 px de grand cote (moyenne par
 *  blocs de f x f pixels), echelle a laquelle `refineWallCorner` a ete eprouve sur le banc de la piece de synthese ;
 *  le coin est rendu en pixels de la photo. */
export function findWallCorner(img: Gray, p: Pt, corner: WallCorner): Pt | null {
  const f = Math.max(1, Math.round(Math.max(img.width, img.height) / 2000));
  if (f === 1) return refineWallCorner(img, p, corner);
  const half = 70, off = (f - 1) / 2;                       // demi-zone en pixels reduits (rayon 38 + marges)
  const cx = Math.round((p.x - off) / f), cy = Math.round((p.y - off) / f);
  const bx0 = Math.max(0, cx - half), by0 = Math.max(0, cy - half);
  const bx1 = Math.min(Math.floor(img.width / f) - 1, cx + half), by1 = Math.min(Math.floor(img.height / f) - 1, cy + half);
  if (bx1 - bx0 < 24 || by1 - by0 < 24) return null;
  const sw = bx1 - bx0 + 1, sh = by1 - by0 + 1, small = new Float32Array(sw * sh);
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    let s = 0;
    for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) s += img.data[((by0 + j) * f + v) * img.width + (bx0 + i) * f + u];
    small[j * sw + i] = s / (f * f);
  }
  const q = refineWallCorner({ width: sw, height: sh, data: small }, { x: (p.x - off) / f - bx0, y: (p.y - off) / f - by0 }, corner);
  return q && { x: (q.x + bx0) * f + off, y: (q.y + by0) * f + off };
}

/** Couleur moyenne (#rrggbb) des pixels du rectangle, bornes comprises et ramenees dans l'image. */
export function averageColor(img: Rgba, r: { x0: number; y0: number; x1: number; y1: number }): string {
  const xa = Math.max(0, Math.floor(Math.min(r.x0, r.x1))), xb = Math.min(img.width - 1, Math.ceil(Math.max(r.x0, r.x1)));
  const ya = Math.max(0, Math.floor(Math.min(r.y0, r.y1))), yb = Math.min(img.height - 1, Math.ceil(Math.max(r.y0, r.y1)));
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    const i = (y * img.width + x) * 4;
    sum[0] += img.data[i]; sum[1] += img.data[i + 1]; sum[2] += img.data[i + 2]; n++;
  }
  if (!n) return '#000000';
  return '#' + sum.map(s => Math.round(s / n).toString(16).padStart(2, '0')).join('');
}
