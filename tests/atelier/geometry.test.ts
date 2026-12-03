import './filereader';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildFurniture } from '$lib/atelier/build';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { exportGlb } from '$lib/atelier/glb';
import { DEFAULT_PROFILE, type AtelierBlock } from '$lib/atelier/types';

const block: AtelierBlock = { version: 1, template: { id: 'bookcase', params: {} } };
const build = buildFurniture(block, DEFAULT_PROFILE);

const meanDistance = (group: THREE.Group) => {
  const center = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
  const meshes = group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
  return meshes.reduce((s, m) => s + new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).distanceTo(center), 0) / meshes.length;
};

describe('geometrie du meuble', () => {
  it('group bounding box equals build size in metres', () => {
    const box = new THREE.Box3().setFromObject(buildFurnitureGroup(build));
    const size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(0.8, 6);
    expect(size.y).toBeCloseTo(2.0, 6);
    expect(size.z).toBeCloseTo(0.303, 6);
    // Origine au centre bas : x et z centres, le meuble pose sur y = 0.
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.min.x + box.max.x).toBeCloseTo(0, 6);
    expect(box.min.z + box.max.z).toBeCloseTo(0, 6);
  });

  it('one mesh per piece', () => {
    const group = buildFurnitureGroup(build);
    const names = group.children.filter(c => c instanceof THREE.Mesh).map(c => c.name);
    expect(names.sort()).toEqual(build.pieces.map(p => p.id).sort());
    const back = group.getObjectByName('back:back') as THREE.Mesh;
    expect((back.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('8a6a4a');
  });

  it('explode moves pieces away from center', () => {
    expect(meanDistance(buildFurnitureGroup(build, { explode: 1 }))).toBeGreaterThan(meanDistance(buildFurnitureGroup(build)));
    // Le cote gauche s'eloigne vers la gauche de 150 mm.
    const left = (explode: number) => new THREE.Box3().setFromObject(buildFurnitureGroup(build, { explode }).getObjectByName('carcass:side-left')!).min.x;
    expect(left(0) - left(1)).toBeCloseTo(0.15, 6);
  });

  it('exportGlb starts with glTF magic', async () => {
    const bytes = await exportGlb(buildFurnitureGroup(build));
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('glTF');
    expect(bytes.length).toBeGreaterThan(20);
  });
});
