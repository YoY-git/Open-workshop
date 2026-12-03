import { describe, expect, it } from 'vitest';
import { draftKey, editableTemplate, knownTemplateId } from '$lib/components/atelier/draft';

describe('panneau Atelier : blocs envoyes par Claude', () => {
  it('editableTemplate returns null for an unknown template id', () => {
    expect(editableTemplate({ version: 1, template: { id: 'nope', params: {} } })).toBeNull();
  });

  it('editableTemplate returns null for a malformed block (template as a string, no block)', () => {
    expect(editableTemplate({ version: 1, template: 'bookcase' })).toBeNull();
    expect(editableTemplate(undefined)).toBeNull();
    expect(editableTemplate({ version: 1, modules: [] })).toBeNull();
  });

  it('editableTemplate resolves params of a valid block, defaults filled in', () => {
    const t = editableTemplate({ version: 1, template: { id: 'bookcase', params: { width: 1200 } } });
    expect(t?.templateId).toBe('bookcase');
    expect(t?.values.width).toBe(1200);
    expect(t?.values.height).toBe(2000);
  });

  it('editableTemplate keeps out-of-range params so the user sees the error', () => {
    const t = editableTemplate({ version: 1, template: { id: 'bookcase', params: { columns: 99 } } });
    expect(t?.values.columns).toBe(99);
  });

  it('knownTemplateId falls back to bookcase for an unknown id', () => {
    expect(knownTemplateId('nope')).toBe('bookcase');
    expect(knownTemplateId('bookcase')).toBe('bookcase');
  });
});

describe('formulaire recharge quand Claude modifie le meuble', () => {
  it('draftKey changes when Claude edits the block', () => {
    const a = draftKey('f-1', { version: 1, template: { id: 'bookcase', params: { width: 800 } } });
    const b = draftKey('f-1', { version: 1, template: { id: 'bookcase', params: { width: 1200 } } });
    expect(a).not.toBe(b);
  });
  it('draftKey ignores key order and modelHash', () => {
    const a = draftKey('f-1', { version: 1, template: { id: 'bookcase', params: { width: 800, depth: 300 } } });
    const b = draftKey('f-1', { version: 1, modelHash: 'x', template: { params: { depth: 300, width: 800 }, id: 'bookcase' } });
    expect(a).toBe(b);
  });
});


import { hitPoint, innerRect, photoStep, TYPE_LABELS, unsampled, readDepth, readMeasure, surveyFingerprint } from '$lib/components/atelier/surveyUi';
import { SURVEY_ELEMENT_TYPES, type SurveyPhoto } from '$lib/atelier/survey/model';

describe('boite Releve photo', () => {
  const photo = (n: number, extra: Partial<SurveyPhoto> = {}): SurveyPhoto => ({ file: 'a.jpg', view: 'wall', wallId: 'w1', startOnLeft: true,
    reference: Array.from({ length: n }, (_, i) => ({ img: { x: i / 4, y: 0.5 }, corner: (['BG', 'BD', 'HD', 'HG'] as const)[i] })), elements: [], ...extra });
  it('tells which step a photo is at', () => {
    expect(photoStep(photo(0))).toBe('reference');
    expect(photoStep(photo(4))).toBe('elements');
    expect(photoStep(photo(4, { validated: true }))).toBe('ready');
  });
  it('hits a point within the tolerance only', () => {
    expect(hitPoint([{ x: 0.5, y: 0.5 }], { x: 0.505, y: 0.5 }, 0.01)).toBe(0);
    expect(hitPoint([{ x: 0.5, y: 0.5 }], { x: 0.52, y: 0.5 }, 0.01)).toBe(-1);
  });
  it('samples the central half of a rectangle', () => {
    expect(innerRect({ x: 0, y: 0 }, { x: 1, y: 1 }, 100, 100)).toEqual({ x0: 25, y0: 25, x1: 75, y1: 75 });
  });
  it('labels every element type', () => {
    for (const t of SURVEY_ELEMENT_TYPES) expect(TYPE_LABELS[t]).toBeTruthy();
  });
});


describe('boite Releve photo : couleurs a echantillonner', () => {
  it('lists colour zones and objects without a colour', () => {
    const els = [
      { id: 'c1', type: 'wall-color', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], label: 'C' },
      { id: 'r1', type: 'radiator', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], label: 'R', color: '#ffffff' },
      { id: 'o1', type: 'object', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], label: 'O' },
      { id: 'p1', type: 'outlet', points: [{ x: 0, y: 0 }], label: 'P' },
    ] as any;
    expect(unsampled({ file: 'a.jpg', view: 'wall', reference: [], elements: els }).map(e => e.id)).toEqual(['c1', 'o1']);
  });
});


describe('boite Releve photo : saisies bornees', () => {
  it('reads a depth within 1..150 cm, empty for the default', () => {
    expect(readDepth('')).toBeUndefined();
    expect(readDepth('abc')).toBeUndefined();
    expect(readDepth('0')).toBe(1);
    expect(readDepth('12.5')).toBe(12.5);
    expect(readDepth('400')).toBe(150);
  });
  it('ignores an empty or negative measure', () => {
    expect(readMeasure('')).toBeUndefined();
    expect(readMeasure('-3')).toBeUndefined();
    expect(readMeasure('0')).toBe(0);
    expect(readMeasure('83.5')).toBe(83.5);
  });
});

describe('boite Releve photo : modifications non enregistrees', () => {
  const base = () => ({
    version: 1, id: 's', name: 'S', floorId: 'f', measures: [],
    photos: [{ file: 'a.jpg', view: 'wall', reference: [], image: { name: 'a', data: 'data:...' },
      elements: [{ id: 'c1', type: 'wall-color', points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }], label: 'C' }] }],
  }) as any;
  it('ignores the photo data and the colours sampled automatically', () => {
    const a = base(), b = base();
    b.photos[0].image.data = 'other'; b.photos[0].elements[0].color = '#ffffff';
    expect(surveyFingerprint(a)).toBe(surveyFingerprint(b));
  });
  it('changes when a point moves or a photo is validated', () => {
    const a = base(), moved = base(), valid = base();
    moved.photos[0].elements[0].points[0].x = 0.15; valid.photos[0].validated = true;
    expect(surveyFingerprint(moved)).not.toBe(surveyFingerprint(a));
    expect(surveyFingerprint(valid)).not.toBe(surveyFingerprint(a));
  });
});
