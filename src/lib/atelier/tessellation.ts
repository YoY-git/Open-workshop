/** Finesse des formes courbes des modeles (sans Three.js : le kit de modeles s'en sert aussi). */

/**
 * Ecart maximal (mm) entre une courbe et ses facettes, pour les formes dont le modele ne fixe pas le nombre de
 * segments : une bille de 2 cm n'a pas besoin des 24 x 16 facettes d'un globe de 30 cm. Invisible a distance de piece,
 * et le poids du GLB (sauvegarde automatique, versions) suit le nombre de sommets.
 */
export const CHORD_TOLERANCE = 0.6;

/** Nombre de segments d'un cercle de rayon `radius` (mm) qui tient la tolerance, entre `min` et `max`. */
export function circleSegments(radius: number, max: number, min = 6): number {
  if (!(radius > CHORD_TOLERANCE)) return min;
  const n = Math.ceil(Math.PI / Math.acos(1 - CHORD_TOLERANCE / radius));
  return Math.max(min, Math.min(max, n));
}

/** Segments d'un quart de cercle (arete arrondie de RoundedBoxGeometry), de 1 a 3. */
export function filletSegments(radius: number): number {
  for (let s = 1; s < 3; s++) if (radius * (1 - Math.cos(Math.PI / (4 * s))) <= CHORD_TOLERANCE) return s;
  return 3;
}
