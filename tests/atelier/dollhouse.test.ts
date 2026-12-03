import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createDollhouseFader,
  DOLLHOUSE_OPACITY,
  wallOutsides,
  wallParts,
  wallsToFade,
  type DollhouseWall,
  type PlanPoint
} from '$lib/atelier/viewer/dollhouse';

// Un plan d'appartement reel : salon / cuisine au sud de la facade, balcon au nord (y vers le bas).
const wall = (id: string, start: PlanPoint, end: PlanPoint, thickness = 10): DollhouseWall => ({ id, axis: [start, end], thickness });
const walls: DollhouseWall[] = [
  wall('w-facade', { x: -5, y: -15 }, { x: 537, y: -15 }, 30),
  wall('w-cuisine', { x: 537, y: -15 }, { x: 537, y: 387 }),
  wall('w-canape', { x: 537, y: 387 }, { x: -5, y: 387 }),
  wall('w-ouest', { x: -5, y: 387 }, { x: -5, y: -15 }),
  wall('w-facade-est', { x: 537, y: -15 }, { x: 746, y: -15 }, 30),
  wall('w-bal-o', { x: 321, y: -15 }, { x: 321, y: -161 }),
  wall('w-bal-n', { x: 321, y: -161 }, { x: 736, y: -161 }),
  wall('w-bal-e', { x: 736, y: -161 }, { x: 736, y: -15 })
];
const salon: PlanPoint[] = [{ x: -5, y: -15 }, { x: 537, y: -15 }, { x: 537, y: 387 }, { x: -5, y: 387 }];
const balcon: PlanPoint[] = [{ x: 321, y: -15 }, { x: 736, y: -15 }, { x: 736, y: -161 }, { x: 321, y: -161 }];
const sides = wallOutsides(walls, [salon, balcon]);
const outward = (id: string) => sides.find(side => side.id === id)?.outward;

describe('wallOutsides : cote exterieur de chaque mur', () => {
  it('oriente les murs du salon vers l exterieur du salon', () => {
    expect(outward('w-canape')).toEqual({ x: 0, y: 1 });
    expect(outward('w-ouest')).toEqual({ x: -1, y: 0 });
    expect(outward('w-cuisine')).toEqual({ x: 1, y: 0 });
  });

  it('donne a la facade le salon comme interieur, la piece qui la borde le plus', () => {
    // Le balcon ne borde que le bout est de la facade : le salon l'emporte.
    expect(outward('w-facade')).toEqual({ x: 0, y: -1 });
  });

  it('oriente les murs du balcon vers l exterieur du balcon', () => {
    expect(outward('w-bal-n')).toEqual({ x: 0, y: -1 });
    expect(outward('w-bal-o')).toEqual({ x: -1, y: 0 });
    expect(outward('w-bal-e')).toEqual({ x: 1, y: 0 });
    expect(outward('w-facade-est')).toEqual({ x: 0, y: 1 });
  });

  it('sans piece, prend le centre de l etage comme interieur', () => {
    const [a, b] = wallOutsides([wall('a', { x: 0, y: 0 }, { x: 400, y: 0 }), wall('b', { x: 0, y: 300 }, { x: 400, y: 300 })], []);
    expect(a.outward).toEqual({ x: 0, y: -1 });
    expect(b.outward).toEqual({ x: 0, y: 1 });
  });

  it('ne donne pas de cote exterieur a un mur seul, sans piece ni centre ailleurs', () => {
    const [only] = wallOutsides([wall('seul', { x: 0, y: 0 }, { x: 400, y: 0 })], []);
    expect(only.outward).toBeNull();
    expect(wallsToFade([only], { x: 200, y: -500 })).toEqual([]);
  });

  it('suit la corde d un mur courbe donne par sa polyligne', () => {
    const arc: DollhouseWall = { id: 'arc', thickness: 10, axis: [{ x: 0, y: 0 }, { x: 200, y: -40 }, { x: 400, y: 0 }] };
    const room: PlanPoint[] = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
    const [side] = wallOutsides([arc], [room]);
    expect(side.outward).toEqual({ x: 0, y: -1 });
  });
});

describe('wallsToFade : murs entre la camera et la piece', () => {
  it('estompe la facade et le garde-corps nord vus depuis le nord', () => {
    expect(wallsToFade(sides, { x: 500, y: -900 })).toEqual(['w-bal-n', 'w-facade']);
  });

  it('estompe le mur du canape vu depuis le sud, et garde la facade opaque', () => {
    const faded = wallsToFade(sides, { x: 266, y: 1200 });
    expect(faded).toContain('w-canape');
    expect(faded).not.toContain('w-facade');
    expect(faded).not.toContain('w-bal-n');
  });

  it('estompe les deux murs d un angle vu en diagonale', () => {
    expect(wallsToFade(sides, { x: -600, y: 1000 })).toEqual(['w-bal-o', 'w-canape', 'w-facade-est', 'w-ouest']);
  });

  it('n estompe rien quand la camera est au-dessus d une piece, vue de dessus comprise', () => {
    expect(wallsToFade(sides, { x: 266, y: 200 }, [salon, balcon])).toEqual([]);
  });
});

describe('wallParts : ce qui est pose dans chaque mur', () => {
  const material = () => new THREE.MeshStandardMaterial();
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  function scene() {
    const root = new THREE.Group();
    const body = new THREE.Mesh(box(542, 303, 30), material());
    body.position.set(266, 0, -15);
    body.userData = { wallId: 'w-facade', xray: true };
    const baseboard = new THREE.Mesh(box(200, 10, 32), material());
    baseboard.position.set(100, 5, 387);
    baseboard.userData.xray = true;
    // Porte entrouverte : vantail en groupe, decale de 20 cm dans la piece.
    const leaf = new THREE.Group();
    leaf.position.set(400, 105, 367);
    const leafPart = new THREE.Mesh(box(80, 200, 4), material());
    leafPart.userData.xray = true;
    leaf.add(leafPart);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(40, 300), material());
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.position.set(10, 303, 200); // plafond d'une piece etroite, pres de w-ouest
    ceiling.userData.xray = true;
    const sofa = new THREE.Mesh(box(200, 80, 90), material());
    sofa.position.set(266, 40, 340); // meuble contre le mur : jamais estompe
    root.add(body, baseboard, leaf, ceiling, sofa);
    root.updateMatrixWorld(true);
    return { root, body, baseboard, leafPart, ceiling, sofa };
  }

  it('range corps de mur, plinthes et vantaux sous leur mur', () => {
    const { root, body, baseboard, leafPart } = scene();
    const parts = wallParts(root, walls);
    expect(parts.get('w-facade')).toEqual([body]);
    expect(parts.get('w-canape')).toEqual([baseboard, leafPart]);
  });

  it('laisse les plafonds et les meubles hors des murs', () => {
    const { root, ceiling, sofa } = scene();
    const all = [...wallParts(root, walls).values()].flat();
    expect(all).not.toContain(ceiling);
    expect(all).not.toContain(sofa);
  });
});

describe('createDollhouseFader : estomper puis restaurer', () => {
  it('estompe un materiau partage sur le mur vise seulement', () => {
    const shared = new THREE.MeshStandardMaterial();
    const front = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
    const fader = createDollhouseFader();
    const restore = fader.fade([front]);
    const faded = front.material as THREE.MeshStandardMaterial;
    expect(faded).not.toBe(shared);
    expect(faded.transparent).toBe(true);
    expect(faded.opacity).toBe(DOLLHOUSE_OPACITY);
    expect(faded.depthWrite).toBe(false);
    expect(back.material).toBe(shared);
    expect(shared.transparent).toBe(false);
    restore();
    expect(front.material).toBe(shared);
  });

  it('restaure un tableau de materiaux a l identique', () => {
    const outer = new THREE.MeshStandardMaterial(), inner = new THREE.MeshStandardMaterial();
    const materials = [outer, outer, inner, inner, inner, outer];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), materials);
    const fader = createDollhouseFader();
    const restore = fader.fade([mesh]);
    const faded = mesh.material as THREE.Material[];
    expect(faded[0]).toBe(faded[1]);
    expect(faded[0]).not.toBe(outer);
    restore();
    expect(mesh.material).toBe(materials);
  });

  it('garde une opacite deja plus basse, comme celle d un vitrage', () => {
    const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.05 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glass);
    createDollhouseFader().fade([mesh]);
    expect((mesh.material as THREE.Material).opacity).toBe(0.05);
  });

  it('reutilise ses copies d une image a l autre et jette celles devenues inutiles', () => {
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    const fader = createDollhouseFader();
    fader.fade([a, b])();
    let restore = fader.fade([a, b]);
    const copyOfA = a.material as THREE.Material, copyOfB = b.material as THREE.Material;
    restore();
    let disposed = false;
    copyOfB.addEventListener('dispose', () => { disposed = true; });
    restore = fader.fade([a]);
    expect(a.material).toBe(copyOfA);
    expect(disposed).toBe(true);
    restore();
  });

  it('suit un changement du materiau d origine', () => {
    const original = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), original);
    const fader = createDollhouseFader();
    fader.fade([mesh])();
    original.color.set(0xff0000);
    original.needsUpdate = true;
    fader.fade([mesh]);
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xff0000);
  });

  it('libere toutes ses copies', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    const fader = createDollhouseFader();
    const restore = fader.fade([mesh]);
    let disposed = false;
    (mesh.material as THREE.Material).addEventListener('dispose', () => { disposed = true; });
    restore();
    fader.dispose();
    expect(disposed).toBe(true);
  });
});
