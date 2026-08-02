import { describe, it, expect } from 'vitest';
import {
  createMapObjectData,
  duplicateMapObjectData,
  updateMapObjectTransform,
  serializeMapProject,
  deserializeMapProject,
  MapProject,
  defaultSettings,
  CURRENT_FORMAT_VERSION
} from '@sanmap/shared';

describe('3D Editor Domain & Serialization Features', () => {
  it('should create primitive objects with default properties', () => {
    const cube = createMapObjectData('cube', 1337);
    expect(cube.primitiveType).toBe('cube');
    expect(cube.modelId).toBe(1337);
    expect(cube.visible).toBe(true);
    expect(cube.locked).toBe(false);
    expect(cube.scale).toEqual({ x: 1, y: 1, z: 1 });

    const cylinder = createMapObjectData('cylinder', 1225, { position: { x: 5, y: 5, z: 2 } });
    expect(cylinder.primitiveType).toBe('cylinder');
    expect(cylinder.position).toEqual({ x: 5, y: 5, z: 2 });
  });

  it('should update object transform correctly', () => {
    const original = createMapObjectData('cube', 1337);
    const updated = updateMapObjectTransform(
      original,
      { x: 10, y: 20 },
      { z: 90 },
      { x: 2, y: 2, z: 2 }
    );

    expect(updated.position).toEqual({ x: 10, y: 20, z: 0.5 });
    expect(updated.rotation).toEqual({ x: 0, y: 0, z: 90 });
    expect(updated.scale).toEqual({ x: 2, y: 2, z: 2 });
  });

  it('should duplicate an object at the same position', () => {
    const original = createMapObjectData('cube', 1337, { position: { x: 12, y: -34, z: 5 } });
    const duplicate = duplicateMapObjectData(original);

    expect(duplicate.uuid).not.toBe(original.uuid);
    expect(duplicate.position).toEqual(original.position);
    expect(duplicate.position).not.toBe(original.position);
    expect(duplicate.name).toContain('(Copy)');
  });

  it('should duplicate an object with a GTA-space position offset', () => {
    const original = createMapObjectData('cube', 1337, { position: { x: 12, y: -34, z: 5 } });
    const duplicate = duplicateMapObjectData(original, { x: -2.5, y: 10, z: 1.25 });

    expect(duplicate.position).toEqual({ x: 9.5, y: -24, z: 6.25 });
    expect(original.position).toEqual({ x: 12, y: -34, z: 5 });
  });

  it('should keep a single Copy suffix after repeated duplication', () => {
    const original = createMapObjectData('cube', 1337, { name: 'Wall' });
    const firstCopy = duplicateMapObjectData(original);
    const secondCopy = duplicateMapObjectData(firstCopy);

    expect(firstCopy.name).toBe('Wall (Copy)');
    expect(secondCopy.name).toBe('Wall (Copy)');
  });

  it('should serialize and deserialize project JSON safely', () => {
    const obj1 = createMapObjectData('cube', 1337);
    const obj2 = createMapObjectData('plane', 18631);

    const project: MapProject = {
      formatVersion: CURRENT_FORMAT_VERSION,
      name: 'SanMap Studio',
      created: '2026-07-20T13:00:00Z',
      updated: '2026-07-20T13:00:00Z',
      settings: defaultSettings,
      objects: [obj1, obj2],
      removedBuildings: []
    };

    const json = serializeMapProject(project);
    expect(typeof json).toBe('string');
    expect(json).toContain('1337');
    expect(json).toContain('18631');

    const restored = deserializeMapProject(json);
    expect(restored.name).toBe('SanMap Studio');
    expect(restored.objects.length).toBe(2);
    expect(restored.objects[0].primitiveType).toBe('cube');
    expect(restored.objects[1].primitiveType).toBe('plane');
  });
});
