import { describe, expect, it } from 'vitest';
import {
  aabb, ball, block, eulerFromMatrix, fitToEnvelope, leaf, matrixFromEuler, post, prism, rbox, smoothPath, toPieces, transform, tube, turned,
} from '$lib/atelier/models/kit';

const close = (a: number[], b: number[], digits = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

describe('kit de modelage : rotations', () => {
  it('matrice et angles XYZ font l\'aller-retour', () => {
    const rot: [number, number, number] = [20, -35, 70];
    close(eulerFromMatrix(matrixFromEuler(rot)), rot);
  });

  it('une boite tournee de 90 autour de y echange largeur et profondeur', () => {
    const s = block('b', [0, 0, 0], [100, 50, 20], '#000000');
    const turnedBox = transform([s], { rot: [0, 90, 0], pivot: [50, 25, 10] })[0];
    const box = aabb([turnedBox]);
    close([box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]], [20, 50, 100]);
  });

  it('un poteau relie ses deux extremites', () => {
    const p = post('p', [0, 0, 0], [0, 300, 400], 20, '#000000');
    const box = aabb([p]);
    // Axe de 500 mm de (0,0,0) a (0,300,400) : la boite englobe les deux bouts.
    expect(box.min[1]).toBeLessThanOrEqual(0.001);
    expect(box.max[1]).toBeGreaterThanOrEqual(299.999);
    expect(box.max[2]).toBeGreaterThanOrEqual(399.999);
    expect(box.max[0] - box.min[0]).toBeCloseTo(20, 6);
  });
});

describe('kit de modelage : formes', () => {
  it('un tour prend la taille de son profil', () => {
    const t = turned('vase', [100, 0, 100], [[0, 0], [40, 0], [60, 80], [20, 150], [0, 150]], '#ffffff');
    const box = aabb([t]);
    close([...box.min, ...box.max], [40, 0, 40, 160, 150, 160]);
  });

  it('une extrusion prend la taille de son contour et de son epaisseur', () => {
    const p = prism('plaque', [[-50, -20], [50, -20], [0, 30]], 10, [0, 100, 0], '#ffffff');
    const box = aabb([p]);
    close([box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]], [100, 50, 10]);
  });

  it('un chemin lisse passe par ses points de controle', () => {
    const pts = smoothPath([[0, 0, 0], [100, 50, 0], [200, 0, 0]], 6);
    expect(pts[0]).toEqual([0, 0, 0]);
    expect(pts[pts.length - 1]).toEqual([200, 0, 0]);
    expect(pts.some(p => Math.abs(p[0] - 100) < 1e-9 && Math.abs(p[1] - 50) < 1e-9)).toBe(true);
  });

  it('un tube est un maillage ferme autour de son chemin', () => {
    const t = tube('anse', [[0, 0, 0], [0, 100, 0]], 10, '#000000', { smooth: false });
    expect(t.form.kind).toBe('mesh');
    const box = aabb([t]);
    close([box.max[0] - box.min[0], box.max[1] - box.min[1]], [20, 100], 3);
  });

  it('une feuille est une lame double face, plus large au milieu qu\'aux bouts', () => {
    const l = leaf('f', [[0, 0, 0], [0, 0, 200]], 60, '#2f6b2a', { up: [0, 1, 0] });
    expect(l.form.kind === 'mesh' && l.form.doubleSided).toBe(true);
    const box = aabb([l]);
    expect(box.max[0] - box.min[0]).toBeGreaterThan(50);
    expect(box.max[0] - box.min[0]).toBeLessThanOrEqual(60.001);
    expect(box.max[2] - box.min[2]).toBeCloseTo(200, 6);
  });
});

describe('kit de modelage : mise a l\'enveloppe et pieces', () => {
  const solids = () => [
    block('pied', [0, 0, 0], [40, 400, 40], '#000000'),
    rbox('assise', [-20, 400, -10], [300, 40, 260], 8, '#111111'),
    ball('pommeau', [140, 470, 120], [40, 40, 40], '#ffffff'),
    post('barre', [0, 100, 20], [260, 100, 20], 20, '#000000', { rot: [0, 0, 0] }),
  ];

  it('remplit exactement l\'enveloppe demandee', () => {
    const fitted = fitToEnvelope(solids(), [350, 500, 300]);
    const box = aabb(fitted);
    close([...box.min, ...box.max], [0, 0, 0, 350, 500, 300], 4);
  });

  it('donne une piece par forme, ni debitee ni achetee, dans l\'enveloppe', () => {
    const pieces = toPieces(fitToEnvelope(solids(), [350, 500, 300]), 'm');
    expect(pieces.map(p => p.id)).toEqual(['m:pied', 'm:assise', 'm:pommeau', 'm:barre']);
    for (const p of pieces) {
      expect(p.supply).toBe('reclaimed');
      expect(p.material).toBe('surveyed');
      expect(p.box.x).toBeGreaterThanOrEqual(-1e-6);
      expect(p.box.x + p.box.dx).toBeLessThanOrEqual(350 + 1e-6);
      expect(p.form).toBeDefined();
    }
    const seat = pieces.find(p => p.id === 'm:assise')!;
    expect(seat.form).toMatchObject({ kind: 'rounded', radius: 8 });
  });

  it('un maillage garde ses sommets relatifs au coin de sa boite', () => {
    const [piece] = toPieces([tube('t', [[100, 100, 100], [100, 300, 100]], 10, '#000000', { smooth: false })], 'm');
    expect(piece.form?.kind).toBe('mesh');
    if (piece.form?.kind !== 'mesh') return;
    const xs = piece.form.positions.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(0, 6);
    expect(Math.max(...xs)).toBeCloseTo(piece.box.dx, 6);
  });
});
