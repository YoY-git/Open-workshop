import * as THREE from 'three';

/** Vue "maison de poupee" de la vue 3D orbitale : les murs situes entre la camera et la piece
 * sont estompes, ceux du fond restent opaques. Le plan est en cm, x vers la droite, y vers le bas
 * (y du plan = z de la scene). */

export interface PlanPoint { x: number; y: number }
/** Un mur du plan : son axe (deux points, ou une polyligne pour un mur courbe) et son epaisseur. */
export interface DollhouseWall { id: string; axis: PlanPoint[]; thickness: number }
/** Le milieu d'un mur et la normale unitaire qui pointe vers son exterieur ; `null` si aucun cote
 * ne se distingue (mur seul, sans piece). */
export interface WallSide { id: string; mid: PlanPoint; outward: PlanPoint | null }

export const DOLLHOUSE_OPACITY = 0.15;
/** Ecart maximal, au-dela de la demi-epaisseur, entre l'axe d'un mur et ce qui est pose dedans
 * (vantail entrouvert, poignee). */
const PART_MARGIN = 30;
/** Distance, au-dela de la demi-epaisseur, des points qui sondent les pieces de chaque cote. */
const PROBE_OFFSET = 15;
const PROBE_FRACTIONS = [1 / 6, 1 / 2, 5 / 6];

const sub = (a: PlanPoint, b: PlanPoint): PlanPoint => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: PlanPoint, b: PlanPoint) => a.x * b.x + a.y * b.y;
const along = (p: PlanPoint, d: PlanPoint, k: number): PlanPoint => ({ x: p.x + d.x * k, y: p.y + d.y * k });

function polylineLength(axis: PlanPoint[]) {
  let length = 0;
  for (let i = 1; i < axis.length; i++) length += Math.hypot(axis[i].x - axis[i - 1].x, axis[i].y - axis[i - 1].y);
  return length;
}

/** Le point de la polyligne situe a `fraction` de sa longueur. */
function pointAt(axis: PlanPoint[], fraction: number): PlanPoint {
  let rest = polylineLength(axis) * fraction;
  for (let i = 1; i < axis.length; i++) {
    const a = axis[i - 1], b = axis[i], step = Math.hypot(b.x - a.x, b.y - a.y);
    if (rest <= step && step > 0) return along(a, sub(b, a), rest / step);
    rest -= step;
  }
  return axis[axis.length - 1];
}

function insidePolygon(p: PlanPoint, polygon: PlanPoint[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distanceToPolyline(p: PlanPoint, axis: PlanPoint[]) {
  let best = Infinity;
  for (let i = 1; i < axis.length; i++) {
    const a = axis[i - 1], ab = sub(axis[i], a), lengthSq = dot(ab, ab);
    const k = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / lengthSq));
    const q = along(a, ab, k);
    best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
  }
  return best;
}

/** Le cote exterieur de chaque mur. L'interieur est le cote ou des points sondes le long du mur
 * tombent le plus souvent dans une piece (`rooms` : polygones des pieces) ; a egalite (aucune
 * piece, ou une de chaque cote), c'est le cote du centre de l'etage. Calcul fait une fois par
 * reconstruction de la scene. */
export function wallOutsides(walls: DollhouseWall[], rooms: PlanPoint[][]): WallSide[] {
  const points = walls.flatMap(wall => wall.axis);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const center = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const inRoom = (p: PlanPoint) => rooms.some(room => insidePolygon(p, room));

  return walls.map(wall => {
    const mid = pointAt(wall.axis, 0.5);
    const chord = sub(wall.axis[wall.axis.length - 1], wall.axis[0]), length = Math.hypot(chord.x, chord.y);
    if (length === 0) return { id: wall.id, mid, outward: null };
    // `+ 0` evite les -0, qui different de 0 pour les comparaisons strictes.
    const normal = { x: chord.y / length + 0, y: -chord.x / length + 0 };
    const offset = wall.thickness / 2 + PROBE_OFFSET;
    let balance = 0; // > 0 : plus de pieces du cote de `normal`
    for (const fraction of PROBE_FRACTIONS) {
      const p = pointAt(wall.axis, fraction);
      if (inRoom(along(p, normal, offset))) balance++;
      if (inRoom(along(p, normal, -offset))) balance--;
    }
    if (balance === 0) balance = dot(sub(center, mid), normal);
    if (Math.abs(balance) < 1e-6) return { id: wall.id, mid, outward: null };
    const sign = balance > 0 ? -1 : 1;
    return { id: wall.id, mid, outward: { x: sign * normal.x + 0, y: sign * normal.y + 0 } };
  });
}

/** Les murs dont la camera (position projetee sur le plan) voit la face exterieure, tries par id.
 * Aucun quand la camera est au-dessus d'une des pieces `rooms` (dedans, ou vue de dessus). */
export function wallsToFade(sides: WallSide[], camera: PlanPoint, rooms: PlanPoint[][] = []): string[] {
  if (rooms.some(room => insidePolygon(camera, room))) return [];
  return sides
    .filter(side => side.outward && dot(side.outward, sub(camera, side.mid)) > 0)
    .map(side => side.id)
    .sort();
}

/** Les maillages de chaque mur sous `root` : ses corps (`userData.wallId`) et ce qui est pose
 * dedans parmi les maillages marques `userData.xray` (plinthes, portes, fenetres), rattaches au
 * mur dont l'axe est le plus proche du centre de leur boite. Les surfaces horizontales (plafonds),
 * les etages empiles et les meubles (non marques) ne sont rattaches a aucun mur. */
export function wallParts(root: THREE.Object3D, walls: DollhouseWall[]): Map<string, THREE.Mesh[]> {
  const parts = new Map<string, THREE.Mesh[]>();
  const add = (id: string, mesh: THREE.Mesh) => {
    const list = parts.get(id);
    if (list) list.push(mesh); else parts.set(id, [mesh]);
  };
  const box = new THREE.Box3(), center = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object.userData.xray !== true || object.userData.stackedFloor) return;
    if (typeof object.userData.wallId === 'string') { add(object.userData.wallId, object); return; }
    box.setFromObject(object);
    if (box.isEmpty() || box.max.y - box.min.y < 0.5) return;
    box.getCenter(center);
    const p = { x: center.x, y: center.z };
    let best: DollhouseWall | null = null, bestDistance = Infinity;
    for (const wall of walls) {
      const distance = distanceToPolyline(p, wall.axis);
      if (distance < bestDistance) { best = wall; bestDistance = distance; }
    }
    if (best && bestDistance <= best.thickness / 2 + PART_MARGIN) add(best.id, object);
  });
  return parts;
}

/** Estompe des maillages le temps d'un rendu, par copie de leurs materiaux : un materiau partage
 * avec un mur du fond n'est jamais modifie. Les copies sont gardees d'un rendu a l'autre, remises
 * a jour quand l'original change, et liberees des qu'un rendu ne s'en sert plus. */
export function createDollhouseFader(opacity = DOLLHOUSE_OPACITY) {
  const copies = new Map<THREE.Material, { copy: THREE.Material; version: number }>();

  function dim(copy: THREE.Material, original: THREE.Material) {
    copy.transparent = true;
    copy.opacity = Math.min(original.opacity, opacity);
    copy.depthWrite = false;
    copy.needsUpdate = true;
  }

  function faded(original: THREE.Material, used: Set<THREE.Material>) {
    used.add(original);
    let entry = copies.get(original);
    if (!entry) {
      entry = { copy: original.clone(), version: original.version };
      dim(entry.copy, original);
      copies.set(original, entry);
    } else if (entry.version !== original.version) {
      entry.copy.copy(original);
      entry.version = original.version;
      dim(entry.copy, original);
    }
    return entry.copy;
  }

  return {
    /** Estompe `meshes` et renvoie la fonction qui leur rend leurs materiaux. */
    fade(meshes: THREE.Mesh[]): () => void {
      const saved = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
      const used = new Set<THREE.Material>();
      for (const mesh of meshes) {
        if (saved.has(mesh)) continue;
        saved.set(mesh, mesh.material);
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(material => faded(material, used))
          : faded(mesh.material, used);
      }
      for (const [original, entry] of copies) {
        if (!used.has(original)) { entry.copy.dispose(); copies.delete(original); }
      }
      return () => { for (const [mesh, material] of saved) mesh.material = material; };
    },
    /** Libere toutes les copies (scene reconstruite, option coupee, vue detruite). */
    dispose() {
      for (const entry of copies.values()) entry.copy.dispose();
      copies.clear();
    }
  };
}
