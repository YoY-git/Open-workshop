import { describe, expect, it } from 'vitest';
import { jointHardware, joineryAllowed, JOINERY_INFO, type Joint } from '$lib/atelier/joinery';
import { DEFAULT_PROFILE } from '$lib/atelier/types';

const joint = (depth: number): Joint => ({ moduleId: 'm', depth, thickness: 18, label: 'dessus / montant' });
const qty = (lines: ReturnType<typeof jointHardware>, ref: string) => lines.filter(l => l.ref === ref).reduce((s, l) => s + l.qty, 0);

describe('quincaillerie des liaisons', () => {
  it('screws depth 300 -> 2', () => expect(qty(jointHardware('screws', joint(300)), 'screw-chipboard-4x40')).toBe(2));
  it('screws depth 400 -> 3', () => expect(qty(jointHardware('screws', joint(400)), 'screw-chipboard-4x40')).toBe(3));
  it('screws depth 70 -> 2', () => expect(qty(jointHardware('screws', joint(70)), 'screw-chipboard-4x40')).toBe(2));
  it('confirmat uses confirmat screws', () => expect(qty(jointHardware('confirmat', joint(300)), 'confirmat-7x50')).toBe(2));
  it('pocket uses pocket screws', () => expect(qty(jointHardware('pocket', joint(450)), 'pocket-screw-32')).toBe(3));
  it('dowels adds glue', () => {
    const lines = jointHardware('dowels', joint(300));
    expect(qty(lines, 'dowel-8x40')).toBe(2);
    expect(qty(lines, 'wood-glue')).toBe(1);
  });
  it('pocket not allowed with drill only', () => expect(joineryAllowed('pocket', DEFAULT_PROFILE)).toBe(false));
  it('confirmat allowed with drill only', () => expect(joineryAllowed('confirmat', DEFAULT_PROFILE)).toBe(true));
  it('dowels allowed with a dowel jig', () => expect(joineryAllowed('dowels', { ...DEFAULT_PROFILE, tools: ['drill', 'dowel-jig'] })).toBe(true));
  it('every mode documents its tools', () => {
    for (const mode of ['screws', 'confirmat', 'dowels', 'pocket'] as const) expect(JOINERY_INFO[mode].tools).toContain('drill');
  });
});

describe('outils manquants', () => {
  it('lists the tools a mode needs and the profile lacks', async () => {
    const { missingTools, TOOL_LABELS } = await import('$lib/atelier/joinery');
    expect(missingTools('pocket', DEFAULT_PROFILE)).toEqual(['pocket-jig']);
    expect(missingTools('screws', DEFAULT_PROFILE)).toEqual([]);
    expect(TOOL_LABELS['pocket-jig']).toMatch(/poche/);
  });
});

describe('liaisons exterieures', () => {
  it('outdoor joint uses stainless screws', () => {
    const j: Joint = { moduleId: 'm', depth: 300, thickness: 18, label: 'x', outdoor: true };
    expect(jointHardware('screws', j)[0].ref).toBe('screw-a2-4x40-pz-15-91182223');
    expect(jointHardware('screws', { ...j, outdoor: false })[0].ref).toBe('screw-chipboard-4x40');
  });
});
