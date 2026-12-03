import { block, prism, rbox, turned, type Solid } from './kit';
import { roundedRect, turnedLeg, type ModelDef, type P2 } from './common';

/** Plateau a coins arrondis en plan (extrusion verticale), dessus a la hauteur `top`. */
function roundedTop(id: string, W: number, D: number, top: number, thick: number, corner: number, color: string, bevel = 4): Solid {
  return prism(id, roundedRect(W, D, corner, 5), thick, [W / 2, top - thick / 2, D / 2], color, { rot: [90, 0, 0], bevel });
}

/** Table basse en bois massif : plateau epais aux coins arrondis, ceinture, pieds tournes. */
export const coffeeTable: ModelDef = {
  label: 'Table basse (plateau epais, pieds tournes)',
  build(W, H, D, c) {
    const thick = Math.min(45, H * 0.1), apron = Math.min(90, H * 0.2), legD = Math.min(90, W * 0.08), inset = Math.max(35, legD * 0.7);
    const s: Solid[] = [roundedTop('plateau', W, D, H, thick, Math.min(70, D * 0.1), c.main, 6)];
    const y0 = H - thick - apron;
    s.push(block('ceinture-av', [inset, y0, D - inset - 20], [W - 2 * inset, apron, 20], c.main));
    s.push(block('ceinture-ar', [inset, y0, inset], [W - 2 * inset, apron, 20], c.main));
    s.push(block('ceinture-g', [inset, y0, inset], [20, apron, D - 2 * inset], c.main));
    s.push(block('ceinture-d', [W - inset - 20, y0, inset], [20, apron, D - 2 * inset], c.main));
    for (const [id, x, z] of [['pied-ag', inset, inset], ['pied-ad', W - inset, inset], ['pied-vg', inset, D - inset], ['pied-vd', W - inset, D - inset]] as const) {
      s.push(turnedLeg(id, [x, 0, z], H - thick, legD, c.main));
    }
    return s;
  },
};

/** Table ronde (gueridon) en bois fonce : plateau rond moulure, ceinture ronde, quatre pieds tournes. */
export const roundTable: ModelDef = {
  label: 'Table ronde (gueridon, pieds tournes)',
  build(W, H, D, c) {
    const thick = 28, R = W / 2, s: Solid[] = [];
    s.push(turned('plateau', [W / 2, H - thick, D / 2], [[0, 0], [R - 12, 0], [R - 3, 6], [R, thick * 0.55], [R - 4, thick], [0, thick]], c.main,
      { squash: D / W, segments: 48, finish: 'satin' }));
    s.push(turned('ceinture', [W / 2, H - thick - 90, D / 2], [[0, 0], [R * 0.78, 0], [R * 0.78, 90], [0, 90]], c.main, { squash: D / W, segments: 40 }));
    for (const [k, a] of [45, 135, 225, 315].entries()) {
      const r = (a * Math.PI) / 180;
      s.push(turnedLeg(`pied-${k}`, [W / 2 + R * 0.66 * Math.cos(r), 0, D / 2 + R * 0.66 * Math.sin(r) * (D / W)], H - thick, 60, c.main));
    }
    return s;
  },
};

/**
 * Table nappee : nappe qui tombe en plis sur les quatre cotes (contour ondule extrude vers le bas) et pieds qui
 * depassent dessous.
 */
export const drapedTable: ModelDef = {
  label: 'Table nappee (nappe a plis)',
  build(W, H, D, c) {
    const drop = H * 0.62, cloth = 6, inset = Math.min(60, W * 0.08), s: Solid[] = [];
    s.push(rbox('nappe-dessus', [0, H - 14, 0], [W, 14, D], 6, c.main));
    // Jupe : contour exterieur ondule (plis), contour interieur decale de l'epaisseur du tissu.
    const loop = (offset: number): P2[] => {
      const pts: P2[] = [], per = 14, sides: [P2, P2][] = [[[-W / 2, -D / 2], [W / 2, -D / 2]], [[W / 2, -D / 2], [W / 2, D / 2]],
        [[W / 2, D / 2], [-W / 2, D / 2]], [[-W / 2, D / 2], [-W / 2, -D / 2]]];
      for (const [a, b] of sides) {
        const nx = (b[1] - a[1]), nz = -(b[0] - a[0]), l = Math.hypot(nx, nz);
        for (let k = 0; k < per; k++) {
          const t = k / per, wave = 10 * Math.sin(t * Math.PI * 5) * Math.sin(t * Math.PI) - offset;
          pts.push([a[0] + (b[0] - a[0]) * t + (nx / l) * wave, a[1] + (b[1] - a[1]) * t + (nz / l) * wave]);
        }
      }
      return pts;
    };
    const outer = loop(0), inner = loop(cloth).reverse();
    s.push(prism('nappe-jupe', outer, drop, [W / 2, H - drop / 2 - 4, D / 2], c.main, { holes: [inner], rot: [90, 0, 0] }));
    for (const [id, x, z] of [['pied-ag', inset, inset], ['pied-ad', W - inset, inset], ['pied-vg', inset, D - inset], ['pied-vd', W - inset, D - inset]] as const) {
      s.push(turnedLeg(id, [x, 0, z], H - 14, 50, c.accent));
    }
    return s;
  },
};

/** Console etroite en bois noir : plateau mince, ceinture, quatre pieds tournes, entretoises basses. */
export const consoleTable: ModelDef = {
  label: 'Console (bois tourne)',
  build(W, H, D, c) {
    const thick = 22, apron = Math.min(70, H * 0.1), leg = Math.min(45, D * 0.16), inset = leg * 0.8 + 10, s: Solid[] = [];
    s.push(rbox('plateau', [0, H - thick, 0], [W, thick, D], 4, c.main, { finish: 'satin' }));
    s.push(block('ceinture-av', [inset, H - thick - apron, D - inset - 15], [W - 2 * inset, apron, 15], c.main));
    s.push(block('ceinture-ar', [inset, H - thick - apron, inset - 5], [W - 2 * inset, apron, 15], c.main));
    for (const [id, x, z] of [['pied-ag', inset, inset], ['pied-ad', W - inset, inset], ['pied-vg', inset, D - inset], ['pied-vd', W - inset, D - inset]] as const) {
      s.push(turnedLeg(id, [x, 0, z], H - thick, leg, c.main));
    }
    for (const [id, x] of [['entretoise-g', inset], ['entretoise-d', W - inset]] as const) s.push(block(id, [x - 9, 110, inset], [18, 22, D - 2 * inset], c.main));
    s.push(block('entretoise-milieu', [inset, 110, D / 2 - 9], [W - 2 * inset, 22, 18], c.main));
    return s;
  },
};

/** Sellette (petite desserte haute) : plateau carre, pieds tournes, tablette basse. */
export const plantStand: ModelDef = {
  label: 'Sellette (pieds tournes, tablette basse)',
  build(W, H, D, c) {
    const thick = 22, leg = Math.min(40, W * 0.14), inset = leg / 2 + 12, s: Solid[] = [];
    s.push(rbox('plateau', [0, H - thick, 0], [W, thick, D], 4, c.main, { finish: 'satin' }));
    s.push(block('ceinture', [inset - 10, H - thick - 55, inset - 10], [W - 2 * inset + 20, 55, D - 2 * inset + 20], c.main));
    for (const [id, x, z] of [['pied-ag', inset, inset], ['pied-ad', W - inset, inset], ['pied-vg', inset, D - inset], ['pied-vd', W - inset, D - inset]] as const) {
      s.push(turnedLeg(id, [x, 0, z], H - thick, leg, c.main));
    }
    s.push(block('tablette-basse', [inset - 8, H * 0.18, inset - 8], [W - 2 * inset + 16, 16, D - 2 * inset + 16], c.main));
    return s;
  },
};
