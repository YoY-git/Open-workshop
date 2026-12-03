import './filereader';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { exportGlb } from '$lib/atelier/glb';
import { ball, block, cyl, fitToEnvelope, leaf, post, prism, rbox, toPieces, transform, tube, turned } from '$lib/atelier/models/kit';
import type { FurnitureBuild } from '$lib/atelier/types';

const solids = () => transform([
  block('b', [0, 0, 0], [100, 40, 60], '#111111'),
  rbox('r', [0, 40, 0], [100, 30, 60], 10, '#222222', { finish: 'satin' }),
  ball('s', [50, 120, 30], [60, 40, 60], '#333333', { cap: 0.5 }),
  cyl('c', [20, 200, 30], [30, 80, 30], '#444444', { top: 0.5, finish: 'metal' }),
  post('p', [0, 0, 0], [100, 250, 60], 12, '#555555'),
  turned('t', [80, 160, 30], [[0, 0], [20, 0], [25, 40], [8, 70], [0, 70]], '#666666', { ribs: [12, 0.08], finish: 'glass' }),
  prism('x', [[-30, -20], [30, -20], [40, 10], [0, 30], [-40, 10]], 8, [50, 60, 70], '#777777', { rot: [0, 30, 10], holes: [[[-5, -5], [5, -5], [5, 5], [-5, 5]]], bevel: 2 }),
  tube('u', [[0, 300, 0], [50, 330, 20], [100, 300, 40]], 5, '#888888'),
  leaf('f', [[100, 200, 0], [140, 230, 40], [160, 210, 90]], 40, '#2f6b2a'),
], { rot: [0, 0, 8], pivot: [50, 0, 30] });

const build = (): FurnitureBuild => {
  const pieces = toPieces(fitToEnvelope(solids(), [300, 400, 200]), 'm');
  return { size: { width: 300, height: 400, depth: 200 }, pieces, hardware: [], steps: [], warnings: [] };
};

describe('geometrie des objets releves detailles', () => {
  it('chaque forme remplit exactement la boite de sa piece', () => {
    const b = build();
    const group = buildFurnitureGroup(b);
    group.updateMatrixWorld(true);
    for (const piece of b.pieces) {
      const mesh = group.getObjectByName(piece.id) as THREE.Mesh;
      const box = new THREE.Box3().setFromObject(mesh);
      // Repere du groupe : origine au centre bas (x et z centres), en metres.
      expect(box.min.x).toBeCloseTo((piece.box.x - 150) / 1000, 5);
      expect(box.max.x).toBeCloseTo((piece.box.x + piece.box.dx - 150) / 1000, 5);
      expect(box.min.y).toBeCloseTo(piece.box.y / 1000, 5);
      expect(box.max.y).toBeCloseTo((piece.box.y + piece.box.dy) / 1000, 5);
      expect(box.min.z).toBeCloseTo((piece.box.z - 100) / 1000, 5);
      expect(box.max.z).toBeCloseTo((piece.box.z + piece.box.dz - 100) / 1000, 5);
    }
    const all = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    expect(all.x).toBeCloseTo(0.3, 5);
    expect(all.y).toBeCloseTo(0.4, 5);
    expect(all.z).toBeCloseTo(0.2, 5);
  });

  it('donne a chaque aspect sa matiere : verre translucide, metal, feuille double face', () => {
    const group = buildFurnitureGroup(build());
    const mat = (id: string) => (group.getObjectByName(`m:${id}`) as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(mat('t').transparent).toBe(true);
    expect(mat('t').opacity).toBeLessThan(1);
    expect(mat('c').metalness).toBeGreaterThan(0.3);
    expect(mat('f').side).toBe(THREE.DoubleSide);
    expect(mat('b').color.getHexString()).toBe('111111');
  });

  it('s\'exporte en GLB', async () => {
    const bytes = await exportGlb(buildFurnitureGroup(build()));
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('glTF');
  });
});
