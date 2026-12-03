import { describe, expect, it } from 'vitest';
import { readProject } from '$lib/utils/projectValidation';
import { applyAgentOps } from '$lib/utils/agentOps';
import { projectPackageBytes, readProjectPackage } from '$lib/services/projectPackage';
import { roomProject } from '../fixtures/project';

const block = (width: number) => ({ version: 1, template: { id: 'bookcase', params: { width } } });

const fixture = () => {
  const p: any = roomProject();
  p.floors[0].furniture = [{ id: 'f-biblio', catalogId: 'atelier', position: { x: 100, y: 100 }, rotation: 0,
    scale: { x: 1, y: 1, z: 1 }, atelier: block(800) }];
  return p;
};
const item = (project: any, id = 'f-biblio') => project.floors[0].furniture.find((f: any) => f.id === id);

describe('bloc atelier sur un meuble', () => {
  it('readProject keeps furniture.atelier', () => {
    expect(item(readProject(fixture())).atelier).toEqual(block(800));
  });

  it('agent update sets and keeps atelier', () => {
    const { project } = applyAgentOps(fixture(), [{ op: 'update', id: 'f-biblio', set: { atelier: block(900) } }]);
    expect(item(project).atelier.template.params.width).toBe(900);
  });

  it('agent add accepts atelier item', () => {
    const p = fixture();
    const { project } = applyAgentOps(p, [{ op: 'add', floorId: p.floors[0].id, collection: 'furniture',
      item: { id: 'f-2', catalogId: 'atelier', position: { x: 10, y: 10 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, atelier: block(600) } }]);
    expect(item(project, 'f-2').atelier).toEqual(block(600));
  });

  it('project package keeps atelier', () => {
    const reopened = readProjectPackage(projectPackageBytes(readProject(fixture()))).project;
    expect(item(reopened).atelier).toEqual(block(800));
  });
});
