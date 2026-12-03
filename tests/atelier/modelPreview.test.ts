import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildFurniture } from '$lib/atelier/build';
import { buildFurnitureGroup } from '$lib/atelier/geometry';
import { MODELS } from '$lib/atelier/models';
import { DEFAULT_PROFILE, type ParamValue } from '$lib/atelier/types';

/**
 * Apercu des modeles detailles hors navigateur (outil, pas un test) : ne tourne que si ATELIER_PREVIEW est defini.
 *   ATELIER_PREVIEW="digital-piano:1360x800x420,cushion" ATELIER_PREVIEW_OUT=<dossier> npx vitest run tests/atelier/modelPreview.test.ts
 * Cotes en mm (largeur x hauteur x profondeur), optionnelles ; couleurs : ":#rrggbb" puis ":#rrggbb" (main, accent).
 * Ecrit <dossier>/<shape>.json (triangles monde + couleur), puis :
 *   uv run --with pillow --with numpy python -I tooling/atelier-model-preview.py <dossier>
 * dessine <shape>.png (trois quarts avant, face, cote, dessus).
 */
const spec = process.env.ATELIER_PREVIEW;
const out = resolve(process.env.ATELIER_PREVIEW_OUT ?? 'tmp-preview');

describe.skipIf(!spec)('apercu des modeles', () => {
  it('ecrit les triangles de chaque modele demande', () => {
    mkdirSync(out, { recursive: true });
    for (const item of spec!.split(',').map(s => s.trim()).filter(Boolean)) {
      const [shape, size, color, accent] = item.split(':');
      expect(MODELS[shape], `forme inconnue : ${shape}`).toBeDefined();
      const [width, height, depth] = (size || '400x400x400').split('x').map(Number);
      const params: Record<string, ParamValue> = { shape, width, height, depth };
      if (color) params.color = color;
      if (accent) params.accent = accent;
      const build = buildFurniture({ version: 1, template: { id: 'survey-object', params } }, DEFAULT_PROFILE);
      const group = buildFurnitureGroup(build);
      group.updateMatrixWorld(true);
      const tris: number[][] = [];
      const v = new THREE.Vector3();
      group.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
        const rgb = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [0.7, 0.7, 0.7];
        const opacity = mat.transparent ? mat.opacity : 1;
        const g = mesh.geometry as THREE.BufferGeometry, pos = g.getAttribute('position');
        const idx = g.getIndex();
        const count = idx ? idx.count : pos.count;
        for (let i = 0; i + 2 < count; i += 3) {
          const t: number[] = [];
          for (let k = 0; k < 3; k++) {
            v.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
            t.push(v.x, v.y, v.z);
          }
          tris.push([...t, ...rgb, opacity]);
        }
      });
      writeFileSync(resolve(out, `${shape}.json`), JSON.stringify({ shape, size: [width, height, depth], tris }));
    }
  });
});
