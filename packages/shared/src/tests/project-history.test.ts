import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  createMapObjectData,
  createNewMapProject,
  serializeMapProject,
  deserializeMapProject,
  validateProjectStructure,
  migrateProject,
  CURRENT_FORMAT_VERSION,
  MapObjectData,
  Vector3Data
} from '@sanmap/shared';
import { HistoryManager } from '@renderer/history/HistoryManager';
import { CreateObjectCommand, TransformObjectCommand } from '@renderer/history/Command';

describe('Project File System, Validation & Migrations', () => {
  it('should validate current project structure', () => {
    const proj = createNewMapProject('Test Project');
    const result = validateProjectStructure(proj);
    expect(result.isValid).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  it('should serialize and deserialize .sanmap project file', () => {
    const proj = createNewMapProject('Serialization Map');
    proj.objects.push(createMapObjectData('plane', 18631));

    const json = serializeMapProject(proj);
    expect(json).toContain('18631');

    const restored = deserializeMapProject(json);
    expect(restored.formatVersion).toBe(CURRENT_FORMAT_VERSION);
    expect(restored.name).toBe('Serialization Map');
    expect(restored.objects.length).toBe(2);
  });

  it('should migrate legacy/unversioned project structure to the current version', () => {
    const legacyProjectV0 = {
      meta: { appName: 'Old Studio v0.9', created: '2025-01-01T00:00:00Z' },
      objects: {
        old_id_1: {
          id: 'old_id_1',
          name: 'Old House',
          modelId: 1400,
          position: { x: 10, y: 20, z: 30 },
          rotation: { rx: 0, ry: 90, rz: 180 }
        }
      }
    };

    const migrated = migrateProject(legacyProjectV0);
    expect(migrated.formatVersion).toBe(CURRENT_FORMAT_VERSION);
    expect(migrated.name).toBe('Old Studio v0.9');
    expect(Array.isArray(migrated.objects)).toBe(true);
    expect(migrated.objects[0].uuid).toBe('old_id_1');
    expect(migrated.objects[0].position).toEqual({ x: 10, y: 20, z: 30 });
    expect(migrated.objects[0].rotation).toEqual({ x: 0, y: 90, z: 180 });
  });

  it('migrates v2 compound rotations to SA-MP YXZ without moving the object visually', () => {
    const legacyRotation = { x: 0, y: 90.000999, z: 90.000999 };
    const legacyProject = {
      formatVersion: 2,
      name: 'Compound rotation',
      objects: [
        {
          uuid: 'object-8661',
          name: 'Hotel ground',
          modelId: 8661,
          primitiveType: 'gta_model',
          groupId: 'group-1',
          position: { x: 1383.466796, y: -1714.214355, z: 1229.225952 },
          rotation: legacyRotation,
          scale: { x: 1, y: 1, z: 1 }
        }
      ],
      groups: [
        {
          uuid: 'group-1',
          name: 'Interior',
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          visible: true,
          locked: false
        }
      ]
    };

    const migrated = migrateProject(legacyProject);
    const rotation = migrated.objects[0].rotation;
    const legacyQuaternion = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(legacyRotation.x),
        THREE.MathUtils.degToRad(legacyRotation.z),
        THREE.MathUtils.degToRad(-legacyRotation.y),
        'ZYX'
      )
    );
    const migratedQuaternion = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(rotation.x),
        THREE.MathUtils.degToRad(rotation.z),
        THREE.MathUtils.degToRad(-rotation.y),
        'YXZ'
      )
    );

    expect(rotation).toEqual({ x: 90, y: 0, z: 90 });
    expect(legacyQuaternion.angleTo(migratedQuaternion)).toBeCloseTo(0);
    expect(migrated.objects[0].groupId).toBe('group-1');
    expect(migrated.groups?.[0].uuid).toBe('group-1');
  });

  it('preserves standard GTA world removals in project files', () => {
    const project = createNewMapProject('World removals');
    project.removedBuildings.push({
      uuid: 'removed-test',
      modelId: 1290,
      position: { x: 100, y: -200, z: 12.5 },
      radius: 0.25
    });

    const restored = deserializeMapProject(serializeMapProject(project));

    expect(restored.removedBuildings).toEqual(project.removedBuildings);
  });
});

describe('Undo / Redo & Command Pattern Engine', () => {
  it('should execute, undo and redo create object command', () => {
    const history = new HistoryManager();
    const store: Record<string, MapObjectData> = {};

    const obj = createMapObjectData('cube', 1337);
    const addFn = (o: MapObjectData) => (store[o.uuid] = o);
    const removeFn = (uuid: string) => delete store[uuid];

    const cmd = new CreateObjectCommand(obj, addFn, removeFn);
    history.execute(cmd);

    expect(store[obj.uuid]).toBeDefined();
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);

    // Test Undo
    history.undo();
    expect(store[obj.uuid]).toBeUndefined();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(true);

    // Test Redo
    history.redo();
    expect(store[obj.uuid]).toBeDefined();
  });

  it('should clear redo history when a new command is pushed', () => {
    const history = new HistoryManager();
    const store: Record<string, MapObjectData> = {};
    const addFn = (o: MapObjectData) => (store[o.uuid] = o);
    const removeFn = (uuid: string) => delete store[uuid];

    const obj1 = createMapObjectData('cube', 1337);
    const obj2 = createMapObjectData('plane', 18631);

    history.execute(new CreateObjectCommand(obj1, addFn, removeFn));
    history.undo(); // Redo stack now has 1 command (obj1)
    expect(history.canRedo).toBe(true);

    // Push new command
    history.execute(new CreateObjectCommand(obj2, addFn, removeFn));
    expect(history.canRedo).toBe(false); // Redo stack must be cleared!
    expect(history.future.length).toBe(0);
  });

  it('should coalesce continuous TransformObjectCommands into a single history entry', () => {
    const history = new HistoryManager();
    let pos = { x: 0, y: 0, z: 0 };
    const applyTransformFn = (_uuid: string, newPos: Vector3Data) => (pos = newPos);

    history.startBatch(); // Start drag transaction

    // Drag step 1
    const cmd1 = new TransformObjectCommand(
      'uuid_1',
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 1, z: 1 },
      { x: 1, y: 1, z: 1 },
      applyTransformFn
    );
    history.execute(cmd1);

    // Drag step 2 (intermediate drag step)
    const cmd2 = new TransformObjectCommand(
      'uuid_1',
      { x: 1, y: 0, z: 0 },
      { x: 5, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 1, z: 1 },
      { x: 1, y: 1, z: 1 },
      applyTransformFn
    );
    history.execute(cmd2);

    history.endBatch(); // End drag transaction

    // History should have ONLY 1 coalesced command entry, not 2!
    expect(history.past.length).toBe(1);
    expect(pos).toEqual({ x: 5, y: 0, z: 0 });

    // Undoing should restore the original position before drag started (0, 0, 0)
    history.undo();
    expect(pos).toEqual({ x: 0, y: 0, z: 0 });
  });
});
