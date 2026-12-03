import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Groupe compact pour l'export : une seule maille par materiau (pieces fusionnees dans le repere du groupe), sans
 * coordonnees de texture (les meubles atelier n'ont que des couleurs), sommets identiques partages, indices sur 16 bits
 * quand c'est possible. Un objet detaille de plusieurs centaines de pieces pesait plusieurs fois plus lourd, et le
 * projet ne garde que ~12 Mo de modeles (10 versions sauvegardees, 128 Mo au total).
 */
export function compactGroup(group: THREE.Group): THREE.Group {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    let geometry = mesh.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    geometry = mergeVertices(geometry, 1e-4);
    const list = byMaterial.get(mesh.material) ?? [];
    list.push(geometry);
    byMaterial.set(mesh.material, list);
  });
  const out = new THREE.Group();
  out.name = group.name;
  for (const [material, geometries] of byMaterial) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (!merged) continue;
    const index = merged.getIndex();
    if (index && merged.getAttribute('position').count <= 65535 && !(index.array instanceof Uint16Array)) {
      merged.setIndex(new THREE.BufferAttribute(Uint16Array.from(index.array as ArrayLike<number>), 1));
    }
    out.add(new THREE.Mesh(merged, material));
  }
  return out;
}

/** Export binaire (.glb) du groupe, compacte, pour le pipeline de modeles personnalises d'openPlan3D. */
export async function exportGlb(group: THREE.Group): Promise<Uint8Array<ArrayBuffer>> {
  const result = await new GLTFExporter().parseAsync(compactGroup(group), { binary: true });
  if (!(result instanceof ArrayBuffer)) throw new Error('Export GLB : resultat inattendu (JSON au lieu de binaire).');
  return new Uint8Array(result);
}
