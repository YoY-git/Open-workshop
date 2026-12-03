import type { CutLine, SheetLayout } from './cutting';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Lettre de repere par ligne de debit (A, B, ... Z, AA, AB...), partagee par les pieces identiques. */
export function pieceMarks(lines: CutLine[]): Record<string, string> {
  const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
  const marks: Record<string, string> = {};
  lines.forEach((line, i) => { for (const id of line.pieceIds) marks[id] = letter(i); });
  return marks;
}

/**
 * Plan de coupe d'un panneau a l'echelle (1 unite = 1 mm) : contour, une piece par rectangle avec repere et cotes
 * (longueur x largeur), limites des bandes refendues en pointilles.
 */
export function cutSheetSvg(layout: SheetLayout, marks: Record<string, string> = {}): string {
  const { length: L, width: W } = layout.stock;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${W}" class="atelier-cut-sheet" preserveAspectRatio="xMidYMid meet">`,
    `<rect class="sheet" x="0" y="0" width="${L}" height="${W}" fill="#f4f1ea" stroke="#555" stroke-width="4"/>`,
  ];
  for (const p of layout.placements) {
    const size = Math.max(14, Math.min(70, p.width * 0.32, p.length * 0.1));
    const cx = p.x + p.length / 2, cy = p.y + p.width / 2;
    out.push(`<rect class="piece" x="${p.x}" y="${p.y}" width="${p.length}" height="${p.width}" fill="#ffffff" stroke="#1f2937" stroke-width="3"/>`);
    const mark = marks[p.pieceId];
    const dims = `${p.length} x ${p.width}${p.rotated ? ' (tournee)' : ''}`;
    if (mark) {
      out.push(`<text x="${cx}" y="${cy - size * 0.15}" font-size="${size}" font-weight="700" text-anchor="middle" font-family="sans-serif">${esc(mark)}</text>`);
      out.push(`<text x="${cx}" y="${cy + size * 0.95}" font-size="${size * 0.7}" text-anchor="middle" font-family="sans-serif">${esc(dims)}</text>`);
    } else {
      out.push(`<text x="${cx}" y="${cy + size * 0.35}" font-size="${size * 0.8}" text-anchor="middle" font-family="sans-serif">${esc(dims)}</text>`);
    }
  }
  // Debut de chaque bande = ordonnee de ses pieces ; la ligne passe au milieu du trait de scie.
  const starts = [...new Set(layout.placements.map(p => p.y))].sort((a, b) => a - b);
  layout.strips.slice(0, -1).forEach((h, k) => {
    const y = ((starts[k] ?? 0) + h + (starts[k + 1] ?? (starts[k] ?? 0) + h)) / 2;
    out.push(`<line class="strip" x1="0" y1="${y}" x2="${L}" y2="${y}" stroke="#d97706" stroke-width="3" stroke-dasharray="24 14"/>`);
  });
  out.push('</svg>');
  return out.join('');
}
