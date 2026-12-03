import './filereader';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildFurniture } from '$lib/atelier/build';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { compactGroup, exportGlb, isFlatShaded } from '$lib/atelier/glb';
import { atelierHash, MODEL_FORMAT } from '$lib/atelier/hash';
import { CHORD_TOLERANCE, circleSegments, filletSegments } from '$lib/atelier/tessellation';
import { DEFAULT_PROFILE, type AtelierBlock, type FurnitureBuild, type ParamValue } from '$lib/atelier/types';

const model = (shape: string, width: number, height: number, depth: number, extra: Record<string, ParamValue> = {}) =>
  buildFurniture({ version: 1, template: { id: 'survey-object', params: { shape, width, height, depth, ...extra } } }, DEFAULT_PROFILE);

/** Contenu JSON d'un GLB (en-tete de 12 octets, puis le premier bloc : JSON). */
function glbJson(bytes: Uint8Array): Record<string, any> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.slice(20, 20 + view.getUint32(12, true))));
}

describe('finesse des formes courbes', () => {
  it('garde l ecart corde / cercle sous la tolerance, entre les bornes', () => {
    for (const radius of [0.3, 1, 2, 5, 10, 25, 60, 150, 500]) {
      const n = circleSegments(radius, 32);
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(32);
      if (n < 32 && n > 6) expect(radius * (1 - Math.cos(Math.PI / n))).toBeLessThanOrEqual(CHORD_TOLERANCE + 1e-9);
    }
    expect(circleSegments(10, 24)).toBeLessThan(24);
    expect(circleSegments(150, 24)).toBe(24);
  });

  it('arrondit une arete fine avec moins de segments', () => {
    expect(filletSegments(2)).toBe(1);
    expect(filletSegments(5)).toBe(2);
    expect(filletSegments(40)).toBe(3);
  });

  it('respecte le nombre de segments impose par un modele', () => {
    const build: FurnitureBuild = { ...model('box', 100, 100, 100), pieces: [] };
    const rod = (segments?: number) => ({ id: 'rod', material: 'pine-18', thicknessAxis: 'x' as const, color: '#888888',
      box: { x: 0, y: 0, z: 0, dx: 6, dy: 100, dz: 6 }, form: { kind: 'cylinder' as const, size: [6, 100, 6] as [number, number, number], ...(segments ? { segments } : {}) } });
    const vertices = (segments?: number) => {
      const group = buildFurnitureGroup({ ...build, pieces: [rod(segments) as FurnitureBuild['pieces'][number]] });
      return ((group.children[0] as THREE.Mesh).geometry.getAttribute('position')).count;
    };
    expect(vertices()).toBeLessThan(vertices(24));
    expect(vertices(24)).toBe(new THREE.CylinderGeometry(1, 1, 1, 24).getAttribute('position').count);
  });
});

describe('GLB compact', () => {
  it('reconnait les pieces a faces planes', () => {
    expect(isFlatShaded(new THREE.BoxGeometry(1, 2, 3))).toBe(true);
    expect(isFlatShaded(new THREE.SphereGeometry(1, 16, 12))).toBe(false);
    expect(isFlatShaded(new THREE.CylinderGeometry(1, 1, 2, 16))).toBe(false);
    // Carreau de 73 x 298 mm aux aretes arrondies de 2 mm : presque tout plat.
    expect(isFlatShaded(new RoundedBoxGeometry(73, 298, 6, 1, 2))).toBe(true);
  });

  it('retire les normales des pieces planes et garde celles des pieces courbes', () => {
    const material = new THREE.MeshStandardMaterial();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material), new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), material));
    const meshes = compactGroup(group).children as THREE.Mesh[];
    expect(meshes).toHaveLength(2);
    const box = meshes.find(m => !m.geometry.getAttribute('normal'))!;
    expect(box).toBeDefined();
    expect(box.geometry.getAttribute('position').count).toBe(8);
    expect(meshes.some(m => m.geometry.getAttribute('normal'))).toBe(true);
  });

  it('exporte une boite sans normales et un objet courbe avec', async () => {
    const box = glbJson(await exportGlb(buildFurnitureGroup(model('box', 400, 400, 400))));
    expect(box.meshes.flatMap((m: any) => m.primitives).every((p: any) => p.attributes.NORMAL === undefined)).toBe(true);
    const vase = glbJson(await exportGlb(buildFurnitureGroup(model('ribbed-vase', 150, 250, 150))));
    expect(vase.meshes.flatMap((m: any) => m.primitives).some((p: any) => p.attributes.NORMAL !== undefined)).toBe(true);
  });

  it('garde la credence et la guitare legeres', async () => {
    // Format 1 : ~300 Ko et ~335 Ko ; le projet embarque chaque modele et le reecrit a chaque sauvegarde.
    expect((await exportGlb(buildFurnitureGroup(model('tile-panel', 1000, 600, 10)))).length).toBeLessThan(150_000);
    expect((await exportGlb(buildFurnitureGroup(model('guitar', 400, 1050, 350)))).length).toBeLessThan(200_000);
  });
});

const EXPECTED_FORMAT_2 = '1b0379da5d86b6';

describe('version de la fabrique des modeles', () => {
  it('entre dans l empreinte : un changement de format regenere les modeles une fois', () => {
    expect(MODEL_FORMAT).toBeGreaterThanOrEqual(2);
    const block: AtelierBlock = { version: 1, template: { id: 'bookcase', params: { width: 900 } } };
    // Empreinte figee du format 2 : si elle change sans que MODEL_FORMAT change, les modeles de tous les projets
    // seraient regeneres a leur ouverture.
    expect(atelierHash(block)).toBe(EXPECTED_FORMAT_2);
    expect(atelierHash(block)).toBe(atelierHash({ ...block, name: 'x', modelHash: 'y' }));
  });
});
