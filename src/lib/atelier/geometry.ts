import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getMaterial } from './catalog';
import { circleSegments, filletSegments } from './tessellation';
import type { Finish, FurnitureBuild, Piece, PieceForm } from './types';

/** Decalage maximal d'une piece en vue eclatee (mm). */
export const EXPLODE_DISTANCE = 150;

const MM = 1 / 1000;

/** Aspects des objets releves detailles (sans carte d'environnement : un metal reste clair, peu metallique). */
const FINISHES: Record<Finish, { roughness: number; metalness: number; opacity?: number }> = {
  matte: { roughness: 0.85, metalness: 0 },
  satin: { roughness: 0.5, metalness: 0 },
  gloss: { roughness: 0.22, metalness: 0 },
  metal: { roughness: 0.3, metalness: 0.55 },
  glass: { roughness: 0.08, metalness: 0, opacity: 0.55 },
  tinted: { roughness: 0.12, metalness: 0, opacity: 0.82 },
};

/** Recentre une geometrie et l'etire pour que sa boite englobante soit exactement `size` (mm). */
function fitGeometry(geometry: THREE.BufferGeometry, [sx, sy, sz]: [number, number, number]): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox!, c = b.getCenter(new THREE.Vector3()), e = b.getSize(new THREE.Vector3());
  geometry.translate(-c.x, -c.y, -c.z);
  geometry.scale(e.x > 1e-9 ? sx / e.x : 1, e.y > 1e-9 ? sy / e.y : 1, e.z > 1e-9 ? sz / e.z : 1);
  return geometry;
}

/** Geometrie (mm, centree sur la boite de la piece) d'une forme d'objet releve. */
function formGeometry(form: PieceForm, piece: Piece): THREE.BufferGeometry {
  if (form.kind === 'mesh') {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(form.positions, 3));
    g.setIndex(form.indices);
    g.translate(-piece.box.dx / 2, -piece.box.dy / 2, -piece.box.dz / 2);
    g.computeVertexNormals();
    return g;
  }
  const [sx, sy, sz] = form.size;
  switch (form.kind) {
    case 'box': return new THREE.BoxGeometry(sx, sy, sz);
    case 'rounded': {
      const r = Math.max(0.01, Math.min(form.radius ?? 5, Math.min(sx, sy, sz) / 2 - 0.01));
      return fitGeometry(new RoundedBoxGeometry(sx, sy, sz, filletSegments(r), r), form.size);
    }
    case 'cylinder': {
      const top = form.top ?? 1, bottom = form.bottom ?? 1, m = Math.max(top, bottom);
      const radial = form.segments ?? circleSegments(Math.max(sx, sz) / 2, 24);
      return fitGeometry(new THREE.CylinderGeometry((0.5 * top) / m, (0.5 * bottom) / m, 1, radial), form.size);
    }
    case 'sphere': {
      const cap = Math.min(1, Math.max(0.05, form.cap ?? 1));
      const around = form.segments ?? circleSegments(Math.max(sx, sy, sz) / 2, 24);
      const rings = form.segments ? 16 : Math.max(4, Math.ceil((around * 2 / 3) * cap));
      return fitGeometry(new THREE.SphereGeometry(0.5, around, rings, 0, Math.PI * 2, 0, Math.PI * cap), form.size);
    }
    case 'lathe': {
      // Une piece cannelee garde ses 32 segments : ses cannelures en dependent.
      const around = form.segments ?? (form.ribs ? 32 : circleSegments(Math.max(sx, sz) / 2, 32));
      const g = new THREE.LatheGeometry((form.profile ?? [[0, 0], [1, 0], [1, 1], [0, 1]]).map(([r, y]) => new THREE.Vector2(r, y)), around);
      if (form.ribs) {
        const [count, depth] = form.ribs, pos = g.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), z = pos.getZ(i), k = 1 + depth * Math.cos(count * Math.atan2(x, z));
          pos.setXYZ(i, x * k, pos.getY(i), z * k);
        }
        g.computeVertexNormals();
      }
      return fitGeometry(g, form.size);
    }
    case 'extrude': {
      const shape = new THREE.Shape((form.outline ?? []).map(([x, y]) => new THREE.Vector2(x, y)));
      for (const hole of form.holes ?? []) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
      const bevel = form.bevel ?? 0;
      const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.1, sz - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel,
        bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
      return fitGeometry(g, form.size);
    }
  }
}

/**
 * Groupe Three.js du meuble : une maille par piece (boite, ou forme d'objet releve), en metres, origine au centre bas
 * (x et z centres) comme le placement openPlan3D par centre d'emprise. Repere : x largeur, y hauteur, z de l'arriere
 * (-) vers l'avant (+). `explode` (0..1) eloigne chaque piece du centre du meuble le long de son epaisseur.
 */
export function buildFurnitureGroup(build: FurnitureBuild, opts: { explode?: number } = {}): THREE.Group {
  const explode = Math.min(1, Math.max(0, opts.explode ?? 0));
  const { width, height, depth } = build.size;
  const center = { x: width / 2, y: height / 2, z: depth / 2 };
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const group = new THREE.Group();
  group.name = 'atelier-furniture';
  for (const piece of build.pieces) {
    const { box, form } = piece;
    const doubleSided = form?.kind === 'mesh' && !!form.doubleSided;
    const key = `${piece.material}|${piece.color ?? ''}|${piece.finish ?? ''}|${doubleSided ? 2 : 1}`;
    let material = materials.get(key);
    if (!material) {
      const finish = piece.finish ? FINISHES[piece.finish] : undefined;
      material = new THREE.MeshStandardMaterial({ color: piece.color ?? getMaterial(piece.material).color,
        roughness: finish?.roughness ?? (form ? FINISHES.matte.roughness : 0.7), metalness: finish?.metalness ?? 0 });
      if (finish?.opacity !== undefined) Object.assign(material, { transparent: true, opacity: finish.opacity, depthWrite: false });
      if (doubleSided) material.side = THREE.DoubleSide;
      material.name = piece.material;
      materials.set(key, material);
    }
    const geometry = form ? formGeometry(form, piece).scale(MM, MM, MM) : new THREE.BoxGeometry(box.dx * MM, box.dy * MM, box.dz * MM);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = piece.id;
    if (form && form.kind !== 'mesh' && form.rot) mesh.rotation.set(form.rot[0] * Math.PI / 180, form.rot[1] * Math.PI / 180, form.rot[2] * Math.PI / 180);
    const pos = { x: box.x + box.dx / 2, y: box.y + box.dy / 2, z: box.z + box.dz / 2 };
    const axis = piece.thicknessAxis;
    const side = Math.sign(pos[axis] - center[axis]);
    pos[axis] += side * explode * EXPLODE_DISTANCE;
    mesh.position.set((pos.x - center.x) * MM, pos.y * MM, (pos.z - center.z) * MM);
    group.add(mesh);
  }
  return group;
}
