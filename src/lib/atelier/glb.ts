import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Part maximale de surface lissee (aretes arrondies) d'une piece rendue quand meme en facettes. */
const SMOOTH_AREA_SHARE = 0.12;
/** Ecart toleré entre la normale d'un sommet et celle de sa face (cosinus) : au-dela, la face est lissee. */
const FLAT_COS = 0.9995;

/**
 * Vrai si la piece se rend sans normales (ombrage par facettes, que GLTFLoader active quand l'attribut manque) :
 * presque toute sa surface est faite de faces planes dont les normales de sommets sont celles de la face. Une boite,
 * un cadre, un carreau aux aretes a peine arrondies le sont ; un cylindre, une sphere, une feuille lissee non.
 */
export function isFlatShaded(geometry: THREE.BufferGeometry): boolean {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  if (!normal) return true;
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), v = new THREE.Vector3();
  let total = 0, smooth = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const ia = index ? index.getX(i) : i, ib = index ? index.getX(i + 1) : i + 1, ic = index ? index.getX(i + 2) : i + 2;
    a.fromBufferAttribute(position, ia); b.fromBufferAttribute(position, ib); c.fromBufferAttribute(position, ic);
    n.subVectors(c, b).cross(v.subVectors(a, b));
    const area = n.length() / 2;
    if (area <= 0) continue;
    n.normalize();
    total += area;
    for (const k of [ia, ib, ic]) {
      if (v.fromBufferAttribute(normal, k).normalize().dot(n) < FLAT_COS) { smooth += area; break; }
    }
  }
  return total === 0 || smooth <= SMOOTH_AREA_SHARE * total;
}

/**
 * Groupe compact pour l'export : une seule maille par materiau et par ombrage (pieces fusionnees dans le repere du
 * groupe), sans coordonnees de texture (les meubles atelier n'ont que des couleurs), sommets identiques partages, indices
 * sur 16 bits quand c'est possible. Les pieces planes perdent leurs normales : leurs sommets se partagent alors entre
 * faces (8 au lieu de 24 pour une boite) et le GLB fond d'autant ; elles se rendent en facettes, identiques a l'oeil.
 * Un objet detaille de plusieurs centaines de pieces pesait plusieurs fois plus lourd, et chaque projet embarque tous
 * ses modeles (sauvegarde automatique et versions). Changer ce compactage : incrementer `MODEL_FORMAT` (hash.ts).
 */
export function compactGroup(group: THREE.Group): THREE.Group {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map<THREE.Material, { flat: THREE.BufferGeometry[]; smooth: THREE.BufferGeometry[] }>();
  group.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    let geometry = mesh.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    const flat = isFlatShaded(geometry);
    if (flat) geometry.deleteAttribute('normal');
    else if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    geometry = mergeVertices(geometry, 1e-4);
    const bucket = buckets.get(mesh.material) ?? { flat: [], smooth: [] };
    (flat ? bucket.flat : bucket.smooth).push(geometry);
    buckets.set(mesh.material, bucket);
  });
  const out = new THREE.Group();
  out.name = group.name;
  for (const [material, bucket] of buckets) {
    for (const geometries of [bucket.flat, bucket.smooth]) {
      if (!geometries.length) continue;
      const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
      if (!merged) continue;
      const index = merged.getIndex();
      if (index && merged.getAttribute('position').count <= 65535 && !(index.array instanceof Uint16Array)) {
        merged.setIndex(new THREE.BufferAttribute(Uint16Array.from(index.array as ArrayLike<number>), 1));
      }
      out.add(new THREE.Mesh(merged, material));
    }
  }
  return out;
}

/** Export binaire (.glb) du groupe, compacte, pour le pipeline de modeles personnalises d'openPlan3D. */
export async function exportGlb(group: THREE.Group): Promise<Uint8Array<ArrayBuffer>> {
  const result = await new GLTFExporter().parseAsync(compactGroup(group), { binary: true });
  if (!(result instanceof ArrayBuffer)) throw new Error('Export GLB : resultat inattendu (JSON au lieu de binaire).');
  return new Uint8Array(result);
}
